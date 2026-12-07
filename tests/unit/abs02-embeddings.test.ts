import { describe, expect, it } from "vitest";
import {
  embedText,
  cosineSimilarity,
  semanticIcpScore,
  findCompanyDuplicates,
  dossierOfferSimilarity,
  embeddingCacheKey,
  MemoryEmbeddingCache,
  embedCached,
  probeOllama,
  EMBEDDING_DIM,
  EMBEDDING_MODEL,
  OLLAMA_EMBEDDING_MODEL,
} from "@bgo/ai";

const ALFA = {
  cnpj: "11222333000181",
  razaoSocial: "ALFA SISTEMAS B2B LTDA",
  nomeFantasia: "Alfa Cloud",
  cnae: "6201-5/01",
  porte: "MEDIO",
  municipio: "Sao Paulo",
  uf: "SP",
};
const ALFA_DUP = {
  cnpj: "11444777000161",
  razaoSocial: "ALFA SISTEMAS B2B LTDA",
  nomeFantasia: "Alfa Cloud",
  cnae: "6201-5/01",
  porte: "MEDIO",
  municipio: "Sao Paulo",
  uf: "SP",
};
const BETA = {
  cnpj: "22333444000155",
  razaoSocial: "BETA ANALYTICS S.A.",
  nomeFantasia: "Beta Data",
  cnae: "6202-3/00",
  porte: "EPP",
  municipio: "Curitiba",
  uf: "PR",
};

describe("ABS02-T03 — embeddings locais determinísticos", () => {
  it("mesmo texto → mesmo vetor (dim 256, L2-normalizado)", () => {
    const a = embedText("logística transporte armazenagem");
    const b = embedText("logística transporte armazenagem");
    expect(a).toHaveLength(EMBEDDING_DIM);
    expect(a).toEqual(b);
    const norm = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1, 6);
  });

  it("textos idênticos têm similaridade 1; distintos, menor", () => {
    expect(cosineSimilarity(embedText("software gestao comercial"), embedText("software gestao comercial"))).toBeCloseTo(1, 6);
    const diff = cosineSimilarity(embedText("software gestao comercial"), embedText("padaria bolo farinha"));
    expect(diff).toBeLessThan(0.5);
  });

  it("ICP semântico: empresa de logística pontua mais que padaria p/ keywords de logística", () => {
    const kw = ["logistica", "transporte", "armazenagem", "frota"];
    const logScore = semanticIcpScore(
      { razaoSocial: "TRANSPORTADORA LOGISTICA SUL LTDA", cnae: "4930-2/02", municipio: "Porto Alegre", uf: "RS" },
      kw,
    );
    const padScore = semanticIcpScore(
      { razaoSocial: "PADARIA PAO DOURADO LTDA", cnae: "1091-1/02", municipio: "Porto Alegre", uf: "RS" },
      kw,
    );
    expect(logScore).toBeGreaterThan(padScore);
    expect(logScore).toBeGreaterThan(0);
  });

  it("dedup fuzzy: mesma razão social + fantasia com CNPJ diferente é fuzzy; CNPJ igual é exato", () => {
    const pairs = findCompanyDuplicates([ALFA, ALFA_DUP, BETA]);
    const fuzzy = pairs.find((p) => p.kind === "fuzzy");
    expect(fuzzy).toBeDefined();
    expect(fuzzy!.score).toBeGreaterThanOrEqual(0.55);
    const exact = findCompanyDuplicates([ALFA, { ...ALFA, nomeFantasia: "Outro Nome" }]);
    expect(exact.some((p) => p.kind === "exact-cnpj" && p.score === 1)).toBe(true);
    expect(findCompanyDuplicates([ALFA, BETA])).toHaveLength(0);
  });

  it("similaridade dossiê↔oferta: dossiê de logística casa com oferta de logística", () => {
    const dossier = "Empresa de logística e transporte com frota própria, busca gestão comercial unificada";
    const offerLog = "Birthub 360° — operação comercial unificada para logística e transporte";
    const offerPad = "Birthub 360° — operação comercial unificada para padarias artesanais";
    expect(dossierOfferSimilarity(dossier, offerLog)).toBeGreaterThan(dossierOfferSimilarity(dossier, offerPad));
  });
});

describe("ABS02-T03 — cache de embeddings", () => {
  it("embedCached: miss computa, hit reutiliza; export/import preserva", async () => {
    const cache = new MemoryEmbeddingCache();
    const first = await embedCached(cache, "software gestao comercial");
    expect(first.cached).toBe(false);
    const second = await embedCached(cache, "software gestao comercial");
    expect(second.cached).toBe(true);
    expect(second.vector).toEqual(first.vector);
    expect(await cache.size()).toBe(1);

    const json = await cache.exportJson();
    const cache2 = new MemoryEmbeddingCache();
    expect(await cache2.importJson(json)).toBe(1);
    const third = await embedCached(cache2, "software gestao comercial");
    expect(third.cached).toBe(true);
    expect(third.vector).toEqual(first.vector);
  });

  it("chave de cache é estável e inclui o modelo", () => {
    expect(embeddingCacheKey("abc")).toBe(embeddingCacheKey("abc"));
    expect(embeddingCacheKey("abc")).toContain(EMBEDDING_MODEL);
    expect(embeddingCacheKey("abc")).not.toBe(embeddingCacheKey("abd"));
  });
});

describe("ABS02-T03 — Ollama ausente: caminho opt-in BLOQUEADO", () => {
  it("probeOllama confirma indisponibilidade com motivo (sem instalar nada)", async () => {
    const probe = await probeOllama();
    expect(probe.available).toBe(false);
    expect(probe.blockedReason).toMatch(/Ollama indisponível/);
    expect(OLLAMA_EMBEDDING_MODEL).toBe("nomic-embed-text");
  });
});
