import { describe, expect, it } from "vitest";
import {
  verifyDomain,
  isSafeVerificationDomain,
  extractPublicSignals,
  dossierCompleteness,
  buildConfidenceMap,
  exportDossierWithConfidence,
} from "@bgo/commercial";

/** ABS05-T03 — Onda 25: enriquecimento e verificação de dados. */

describe("ABS05-T03 — verificação de domínio (modo seguro)", () => {
  it("domínios fora da lista segura NÃO geram requisição (skipped_unsafe)", async () => {
    let called = 0;
    const fetcher = async () => {
      called += 1;
      return new Response("", { status: 200 });
    };
    const res = await verifyDomain("empresa-real.com.br", { fetcher });
    expect(res.status).toBe("skipped_unsafe");
    expect(called).toBe(0);
    expect(res.reason).toContain("modo seguro");
  });

  it("domínios sintéticos são permitidos; robots Disallow bloqueia", async () => {
    const fetcher = async (url: string) => {
      if (url.endsWith("/robots.txt")) {
        return new Response("User-agent: *\nDisallow: /\n", { status: 200 });
      }
      return new Response("<html></html>", { status: 200 });
    };
    expect(isSafeVerificationDomain("site.example.com")).toBe(true);
    expect(isSafeVerificationDomain("empresa-real.com.br")).toBe(false);
    const res = await verifyDomain("site.example.com", { fetcher });
    expect(res.status).toBe("blocked_robots");
    expect(res.robotsAllowed).toBe(false);
  });

  it("site ativo retorna httpStatus + sinais públicos (mailto/redes)", async () => {
    const html =
      '<html><body><a href="mailto:contato@site.example.com">x</a>' +
      '<a href="https://www.linkedin.com/company/site-exemplo">in</a></body></html>';
    const fetcher = async (url: string) => {
      if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
      return new Response(html, { status: 200 });
    };
    const res = await verifyDomain("site.example.com", { fetcher });
    expect(res.status).toBe("active");
    expect(res.httpStatus).toBe(200);
    expect(res.signals?.genericEmails).toEqual(["contato@site.example.com"]);
    expect(res.signals?.socialLinks.length).toBe(1);
  });

  it("timeout é reportado como timeout, sem fingir verificação", async () => {
    const fetcher = async () => {
      const err = new Error("aborted");
      err.name = "AbortError";
      throw err;
    };
    const res = await verifyDomain("lento.example.com", { fetcher, timeoutMs: 10 });
    expect(res.status).toBe("timeout");
  });

  it("sinais públicos: extrai mailto e redes sociais do HTML", () => {
    const s = extractPublicSignals(
      '<a href="mailto:vendas@x.example.com">v</a><a href="https://instagram.com/x">ig</a>',
    );
    expect(s.genericEmails).toEqual(["vendas@x.example.com"]);
    expect(s.socialLinks.length).toBe(1);
    expect(s.siteActive).toBe(true);
  });
});

describe("ABS05-T03 — score de completude + confiança por campo", () => {
  it("score soma pesos; faltantes são explícitos", () => {
    const r = dossierCompleteness({ cnpj: "11222333000181", razaoSocial: "Alfa", uf: "SP" });
    expect(r.score).toBe(15 + 15 + 5);
    expect(r.missing.map((m) => m.field)).toContain("website");
    expect(r.missing.map((m) => m.field)).toContain("email");
    expect(r.present).toEqual(expect.arrayContaining(["cnpj", "razaoSocial", "uf"]));
    const full = dossierCompleteness({
      cnpj: "x", razaoSocial: "x", cnae: "x", municipio: "x", uf: "x", situacao: "x",
      website: "x", email: "x", phone: "x", icpScore: 80,
    });
    expect(full.score).toBe(100);
    expect(full.missing).toEqual([]);
  });

  it("confiança por campo: verified | inferred | missing, sem misturar", () => {
    const map = buildConfidenceMap({
      verifiedFields: ["cnpj", "razaoSocial"],
      inferredFields: ["icpScore"],
      allFields: ["cnpj", "razaoSocial", "icpScore", "website"],
    });
    expect(map).toEqual({ cnpj: "verified", razaoSocial: "verified", icpScore: "inferred", website: "missing" });
  });

  it("exportação carrega o mapa de confiança junto ao dossiê", () => {
    const out = exportDossierWithConfidence({
      dossier: { cnpj: "11222333000181", razaoSocial: "Alfa" },
      confidence: { cnpj: "verified", razaoSocial: "verified", website: "missing" },
      verification: { domain: "site.example.com", status: "active", httpStatus: 200, checkedAt: "2026-12-06T00:00:00.000Z", reason: "HTTP 200" },
    });
    expect(out._confidence).toEqual({ cnpj: "verified", razaoSocial: "verified", website: "missing" });
    expect((out._domainVerification as { status: string }).status).toBe("active");
    expect(out.cnpj).toBe("11222333000181");
  });
});
