import { describe, expect, it } from "vitest";
import {
  CNPJ_SOURCE_REGISTRY,
  CNPJ_CONNECTOR_MODE,
  cnpjRowMatchesFilter,
  parseCnpjEstablishmentLine,
  dedupCnpjBatch,
  filterAndDedupCnpjRows,
} from "@bgo/commercial";

/**
 * ABS05-T01 — Onda 23: spike de viabilidade da base CNPJ aberta.
 * Nenhum dado real da base é usado aqui: as linhas são sintéticas, com
 * CNPJs válidos pelos dígitos verificadores (11222333000181 etc., já
 * usados como seed sintético no projeto).
 */

const ROWS = [
  { cnpj: "11222333000181", razaoSocial: "Alfa", cnae: "62.01-5-01", situacao: "ATIVA", municipio: "São Paulo", uf: "SP" },
  { cnpj: "99887766000105", razaoSocial: "Beta", cnae: "70.20-4-00", situacao: "ATIVA", municipio: "Campinas", uf: "SP" },
  { cnpj: "12345678000195", razaoSocial: "Gama", cnae: "47.11-3-01", situacao: "BAIXADA", municipio: "Ribeirão Preto", uf: "SP" },
  { cnpj: "55566677000183", razaoSocial: "Delta", cnae: "62.02-3-00", situacao: "ATIVA", municipio: "Belo Horizonte", uf: "MG" },
];

describe("ABS05-T01 — fonte CNPJ aberta (Onda 23)", () => {
  it("conector nasce PLANEJADO, com registro de fonte completo", () => {
    expect(CNPJ_CONNECTOR_MODE).toBe("PLANEJADO");
    expect(CNPJ_SOURCE_REGISTRY.mode).toBe("PLANEJADO");
    expect(CNPJ_SOURCE_REGISTRY.catalogUrl).toContain("dados.gov.br");
    expect(CNPJ_SOURCE_REGISTRY.filesBaseUrl).toContain("arquivos.receitafederal.gov.br");
    expect(CNPJ_SOURCE_REGISTRY.license).toContain("8.777/2016");
    expect(CNPJ_SOURCE_REGISTRY.cutoffMonth).toBe("2026-11");
    expect(CNPJ_SOURCE_REGISTRY.lastExtractionAtPortal).toBe("2026-11-16");
    expect(CNPJ_SOURCE_REGISTRY.purpose.length).toBeGreaterThan(20);
    expect(CNPJ_SOURCE_REGISTRY.documentedSize.zipFiles).toBe(37);
    expect(CNPJ_SOURCE_REGISTRY.documentedSize.establishmentsApprox).toBeGreaterThan(70_000_000);
    // Prova de que nada foi baixado nesta onda.
    expect(CNPJ_SOURCE_REGISTRY.reachabilityProbe.downloadedBytes).toBe(0);
    expect(CNPJ_SOURCE_REGISTRY.reachabilityProbe.baseDirHead).toContain("404");
  });

  it("filtros server-side: CNAE + UF + município, só ATIVA por padrão", () => {
    expect(ROWS.filter((r) => cnpjRowMatchesFilter(r, { cnaePrefix: "62.01", uf: "SP" })).map((r) => r.cnpj)).toEqual([
      "11222333000181",
    ]);
    // Baixada nunca entra no funil com o padrão onlyActive.
    expect(ROWS.filter((r) => cnpjRowMatchesFilter(r, { uf: "SP" })).map((r) => r.cnpj)).toEqual([
      "11222333000181",
      "99887766000105",
    ]);
    // Município sem acento casa com "São Paulo".
    expect(ROWS.filter((r) => cnpjRowMatchesFilter(r, { municipio: "Sao Paulo" })).map((r) => r.cnpj)).toEqual([
      "11222333000181",
    ]);
    // onlyActive=false permite a baixada (filtro explícito, fora do funil).
    expect(ROWS.filter((r) => cnpjRowMatchesFilter(r, { uf: "SP", onlyActive: false })).length).toBe(3);
  });

  it("dedup contra CSV existente: CNPJ já importado não volta", () => {
    const existing = new Set(["11222333000181"]);
    const { fresh, duplicates } = dedupCnpjBatch(ROWS, existing);
    expect(fresh.map((r) => r.cnpj)).not.toContain("11222333000181");
    expect(duplicates.map((r) => r.cnpj)).toEqual(["11222333000181"]);
    // Duplicata dentro do próprio lote também é cortada.
    const { fresh: f2, duplicates: d2 } = dedupCnpjBatch([ROWS[0]!, ROWS[0]!], new Set());
    expect(f2.length).toBe(1);
    expect(d2.length).toBe(1);
  });

  it("filter + dedup em streaming: conta scanned/matched/duplicates", () => {
    const { matched, scanned, duplicates } = filterAndDedupCnpjRows(ROWS, { cnaePrefix: "62", uf: "SP" }, new Set(["11222333000181"]));
    expect(scanned).toBe(4);
    expect(matched).toEqual([]); // Alfa casa no filtro mas já existe (dedup); Beta não casa no CNAE; Delta é MG
    expect(duplicates).toBe(1);
    const r2 = filterAndDedupCnpjRows(ROWS, { uf: "SP" }, new Set());
    expect(r2.matched.map((r) => r.cnpj)).toEqual(["11222333000181", "99887766000105"]);
    expect(r2.duplicates).toBe(0);
  });

  it("parse de linha de estabelecimentos: CNPJ inválido é rejeitado, não inventado", () => {
    // Layout `;`: cols 0-2 = CNPJ básico/ordem/DV, 5 = situação, 11 = CNAE, 19 = UF, 20 = município.
    const cols = new Array<string>(21).fill("");
    cols[0] = "11222333";
    cols[1] = "0001";
    cols[2] = "81";
    cols[5] = "02";
    cols[11] = "6201501";
    cols[19] = "SP";
    cols[20] = "SAO PAULO";
    const parsed = parseCnpjEstablishmentLine(cols.join(";"));
    expect(parsed?.cnpj).toBe("11222333000181");
    expect(parsed?.uf).toBe("SP");
    expect(parseCnpjEstablishmentLine("00000000000000;;;;;;;;;;;;;;;;;;;;")).toBeNull();
    expect(parseCnpjEstablishmentLine("")).toBeNull();
  });
});
