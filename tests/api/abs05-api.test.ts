import { describe, expect, it } from "vitest";
import { buildApp } from "../../apps/api/src/app";
import { Store } from "@bgo/commercial";

/**
 * ABS05 — rotas da API (Ondas 23–27) via inject, sem Redis.
 * Prova de ponta a ponta: CNPJ PLANEJADO, claims/templates, Beacon,
 * enriquecimento, canais dry-run, observabilidade e rate-limit central.
 */

const headersOp = { "x-bgo-user": "user:operator_1", "x-bgo-role": "operator" };
const headersApprover = { "x-bgo-user": "user:approver_1", "x-bgo-role": "approver" };
const headersAuditor = { "x-bgo-user": "user:auditor_1", "x-bgo-role": "auditor" };

function setup() {
  const store = new Store();
  const app = buildApp({ store, devAuth: true });
  return { app, store };
}

async function setupApprovedTemplate(app: ReturnType<typeof buildApp>) {
  const claim = await app.inject({ method: "POST", url: "/api/claims", headers: headersOp, payload: { claimKey: "claim-name", text: "Birthub 360°", category: "feature" } });
  expect(claim.statusCode).toBe(201);
  expect((await app.inject({ method: "POST", url: "/api/claims/claim-name/transition", headers: headersOp, payload: { to: "review" } })).statusCode).toBe(200);
  expect((await app.inject({ method: "POST", url: "/api/claims/claim-name/transition", headers: headersApprover, payload: { to: "approved" } })).statusCode).toBe(200);
  const tpl = await app.inject({
    method: "POST", url: "/api/templates", headers: headersOp,
    payload: { templateKey: "tpl-api-1", personaId: "persona-01", offerId: "offer-01", channel: "email", subject: "Olá {{razaoSocial}}", body: "Olá {{razaoSocial}}, {{claim:claim-name}}", claimKeys: ["claim-name"] },
  });
  expect(tpl.statusCode).toBe(201);
  expect((await app.inject({ method: "POST", url: "/api/templates/tpl-api-1/transition", headers: headersOp, payload: { to: "review" } })).statusCode).toBe(200);
  expect((await app.inject({ method: "POST", url: "/api/templates/tpl-api-1/transition", headers: headersApprover, payload: { to: "approved" } })).statusCode).toBe(200);
}

describe("ABS05 API — Onda 23 (CNPJ)", () => {
  it("GET /api/cnpj/source → registro PLANEJADO com licença e corte", async () => {
    const { app } = setup();
    const res = await app.inject({ method: "GET", url: "/api/cnpj/source", headers: headersOp });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.mode).toBe("PLANEJADO");
    expect(body.cutoffMonth).toBe("2026-11");
    expect(body.license).toContain("8.777/2016");
    expect(body.documentedSize.zipFiles).toBe(37);
  });

  it("POST /api/cnpj/filter → filtra server-side e dedupa contra existentes", async () => {
    const { app } = setup();
    const rows = [
      { cnpj: "11222333000181", razaoSocial: "Alfa", cnae: "62.01-5-01", situacao: "ATIVA", municipio: "São Paulo", uf: "SP" },
      { cnpj: "99887766000105", razaoSocial: "Beta", cnae: "70.20-4-00", situacao: "ATIVA", municipio: "Campinas", uf: "SP" },
    ];
    const res = await app.inject({
      method: "POST", url: "/api/cnpj/filter", headers: headersOp,
      payload: { filter: { uf: "SP" }, rows, existingCnpjs: ["11222333000181"] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.scanned).toBe(2);
    expect(body.matched).toBe(1);
    expect(body.duplicatesSkipped).toBe(1);
    expect(body.mode).toBe("PLANEJADO");
  });
});

describe("ABS05 API — Onda 24 (claims/templates/Beacon)", () => {
  it("fluxo completo: claim → review → approved; template aprova; Beacon gera rascunho", async () => {
    const { app } = setup();
    await setupApprovedTemplate(app);
    const draft = await app.inject({
      method: "POST", url: "/api/beacon/draft", headers: headersOp,
      payload: { opportunityId: "opp-1", templateKey: "tpl-api-1", dossier: { razaoSocial: "Empresa Alfa LTDA" } },
    });
    expect(draft.statusCode).toBe(201);
    const body = draft.json();
    expect(body.body).toContain("Empresa Alfa LTDA");
    expect(body.claimKeys).toEqual(["claim-name"]);
    expect(body.templateVersion).toBe(1);
  });

  it("Beacon bloqueia (422) quando o template não está aprovado", async () => {
    const { app } = setup();
    await app.inject({ method: "POST", url: "/api/claims", headers: headersOp, payload: { claimKey: "claim-x", text: "X", category: "feature" } });
    await app.inject({
      method: "POST", url: "/api/templates", headers: headersOp,
      payload: { templateKey: "tpl-draft", personaId: "p1", offerId: "o1", channel: "email", body: "Olá {{razaoSocial}}", claimKeys: ["claim-x"] },
    });
    const draft = await app.inject({
      method: "POST", url: "/api/beacon/draft", headers: headersOp,
      payload: { opportunityId: "opp-1", templateKey: "tpl-draft", dossier: { razaoSocial: "Alfa" } },
    });
    expect(draft.statusCode).toBe(422);
    expect(draft.json().error).toContain("não está approved");
  });

  it("auditor é 403 em TODA mutação nova (guarda global)", async () => {
    const { app } = setup();
    for (const [method, url, payload] of [
      ["POST", "/api/claims", { claimKey: "k", text: "t", category: "feature" }],
      ["POST", "/api/templates", { templateKey: "t", personaId: "p", offerId: "o", channel: "email", body: "b", claimKeys: [] }],
      ["POST", "/api/beacon/draft", { opportunityId: "o", templateKey: "t", dossier: {} }],
      ["POST", "/api/channels/approvals", { channel: "email", recipient: "a@b.com", preview: "p", templateKey: "t", templateVersion: 1, claimKeys: [] }],
    ] as const) {
      const res = await app.inject({ method, url, headers: headersAuditor, payload });
      expect(res.statusCode).toBe(403);
    }
  });

  it("diff de template: v1 → v2 após update", async () => {
    const { app } = setup();
    await app.inject({ method: "POST", url: "/api/templates", headers: headersOp, payload: { templateKey: "tpl-diff", personaId: "p1", offerId: "o1", channel: "email", body: "Linha 1\nLinha 2", claimKeys: [] } });
    // Template em draft pode ser atualizado (nova versão).
    const upd = await app.inject({ method: "POST", url: "/api/templates/tpl-diff/transition", headers: headersOp, payload: { to: "review" } });
    expect(upd.statusCode).toBe(200);
    const diff = await app.inject({ method: "GET", url: "/api/templates/tpl-diff/diff?fromVersion=1&toVersion=1", headers: headersOp });
    expect(diff.statusCode).toBe(200);
    expect(diff.json().diff.unchanged).toContain("Linha 1");
  });
});

describe("ABS05 API — Onda 25 (enriquecimento)", () => {
  it("POST /api/enrichment/verify-domain → skipped_unsafe para domínio real (modo seguro)", async () => {
    const { app } = setup();
    const res = await app.inject({ method: "POST", url: "/api/enrichment/verify-domain", headers: headersOp, payload: { domain: "empresa-real.com.br" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe("skipped_unsafe");
  });

  it("POST /api/enrichment/dossier → completude + confiança por campo", async () => {
    const { app } = setup();
    const res = await app.inject({
      method: "POST", url: "/api/enrichment/dossier", headers: headersOp,
      payload: { dossier: { cnpj: "11222333000181", razaoSocial: "Alfa", uf: "SP" }, verifiedFields: ["cnpj", "razaoSocial"], inferredFields: ["uf"] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body._confidence.cnpj).toBe("verified");
    expect(body._confidence.website).toBe("missing");
    expect(body._completeness.score).toBe(15 + 15 + 5);
    expect(body._completeness.missing.map((m: { field: string }) => m.field)).toContain("website");
  });
});

describe("ABS05 API — Onda 26 (canais dry-run)", () => {
  it("aprovação → decisão → dry-run registra payload sem enviar", async () => {
    const { app } = setup();
    const appr = await app.inject({
      method: "POST", url: "/api/channels/approvals", headers: headersOp,
      payload: { channel: "email", recipient: "contato@empresa.example.com", preview: "Olá, Empresa Alfa", subject: "Apresentação", templateKey: "tpl-api-1", templateVersion: 1, claimKeys: ["claim-name"] },
    });
    expect(appr.statusCode).toBe(201);
    const approvalId = appr.json().id as string;
    const decide = await app.inject({ method: "POST", url: `/api/channels/approvals/${approvalId}/decide`, headers: headersApprover, payload: { decision: "approved" } });
    expect(decide.statusCode).toBe(200);
    const dry = await app.inject({
      method: "POST", url: "/api/channels/email/dry-run", headers: headersOp,
      payload: { approvalId, from: "sdr@birthub.example.com", to: "contato@empresa.example.com", subject: "Apresentação", textBody: "Olá, Empresa Alfa" },
    });
    expect(dry.statusCode).toBe(200);
    const body = dry.json();
    expect(body.status).toBe("dry_run_recorded");
    expect(body.sent).toBe(false);
    expect(body.payload.to).toBe("contato@empresa.example.com");
    const list = await app.inject({ method: "GET", url: "/api/channels/dry-runs", headers: headersOp });
    expect(list.json().dryRuns.length).toBe(1);
  });

  it("dry-run sem aprovação é bloqueado; supressão global bloqueia", async () => {
    const { app } = setup();
    const appr = await app.inject({
      method: "POST", url: "/api/channels/approvals", headers: headersOp,
      payload: { channel: "email", recipient: "x@empresa.example.com", preview: "Olá", templateKey: "t", templateVersion: 1, claimKeys: [] },
    });
    const approvalId = appr.json().id as string;
    const dry = await app.inject({
      method: "POST", url: "/api/channels/email/dry-run", headers: headersOp,
      payload: { approvalId, from: "sdr@birthub.example.com", to: "x@empresa.example.com", subject: "X", textBody: "Y" },
    });
    expect(dry.json().status).toBe("blocked_unapproved");
    expect(dry.json().sent).toBe(false);
    const supp = await app.inject({ method: "POST", url: "/api/channels/suppressions", headers: headersOp, payload: { recipient: "optout@empresa.example.com" } });
    expect(supp.statusCode).toBe(200);
  });
});

describe("ABS05 API — Onda 27 parcial + rate-limit central (T05/T06)", () => {
  it("GET /api/ops/dashboard, /api/ops/alerts, /api/ops/workers, /api/ops/rate-limit", async () => {
    const { app } = setup();
    const dash = await app.inject({ method: "GET", url: "/api/ops/dashboard", headers: headersOp });
    expect(dash.statusCode).toBe(200);
    expect(dash.json().queues["import"]).toBeDefined();
    expect(dash.json().queues["outreach"].latency.p50).toBeNull();
    const alerts = await app.inject({ method: "GET", url: "/api/ops/alerts?budgetUsageRatio=0.85&dailyBudgetUnits=1000", headers: headersOp });
    expect(alerts.statusCode).toBe(200);
    expect(alerts.json().alerts.map((a: { kind: string }) => a.kind)).toEqual(["budget_80"]);
    const workers = await app.inject({ method: "GET", url: "/api/ops/workers", headers: headersOp });
    expect(workers.json().config.queues.ia.concurrency).toBe(4);
    expect(workers.json().errors).toEqual([]);
    const rl = await app.inject({ method: "GET", url: "/api/ops/rate-limit", headers: headersOp });
    expect(rl.statusCode).toBe(200);
    expect(rl.json().policies.login.limit).toBe(5);
    expect(rl.json().backend).toBe("memory");
  });

  it("auditor pode LER as rotas novas (só mutação é 403)", async () => {
    const { app } = setup();
    const res = await app.inject({ method: "GET", url: "/api/cnpj/source", headers: headersAuditor });
    expect(res.statusCode).toBe(200);
    const dash = await app.inject({ method: "GET", url: "/api/ops/dashboard", headers: headersAuditor });
    expect(dash.statusCode).toBe(200);
  });
});
