import { describe, expect, it, beforeEach } from "vitest";
import { buildApp } from "../../apps/api/src/app";
import {
  Store,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryCostStore,
  CostLedger,
  MemoryCadenceStore,
  MemoryTimelineStore,
  MemoryConsentStore,
  MemoryRetentionStore,
  MemoryPurgeStore,
  MemoryWorkspaceConfigStore,
  importCompaniesCsv,
} from "@bgo/commercial";
import { MemoryEmbeddingCache } from "@bgo/ai";

/**
 * ABS04-T01/T02/T03/T04 — rotas da API (Ondas 21/22) via inject, sem Redis.
 * Seed sintético: 4 empresas (2 csv aprovadas, 1 portal rejeitada, 1 manual
 * pendente) → 2 oportunidades → timeline contato/resposta → uso de IA
 * (simulado + real) no ledger. O funil/cohort/exportação devem reconciliar
 * com esses seeds, e o auditor deve ser 403 em TODA mutação.
 */

const headersOwner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
const headersAdmin = { "x-bgo-user": "user:admin_1", "x-bgo-role": "admin" };
const headersOp = { "x-bgo-user": "user:operator_1", "x-bgo-role": "operator" };
const headersReviewer = { "x-bgo-user": "user:reviewer_1", "x-bgo-role": "reviewer" };
const headersAuditor = { "x-bgo-user": "user:auditor_1", "x-bgo-role": "auditor" };

const CSV_CSV = `cnpj,razao_social,cnae,porte,situacao,municipio,uf
11222333000181,Empresa Alfa LTDA,62.01-5-01,DEMAIS,ATIVA,Sao Paulo,SP
99887766000105,Empresa Beta SA,70.20-4-00,EPP,ATIVA,Campinas,SP`;
const CSV_PORTAL = `cnpj,razao_social,cnae,porte,situacao,municipio,uf
12345678000195,Empresa Gama ME,47.11-3-01,ME,ATIVA,Ribeirao Preto,SP`;
const CSV_MANUAL = `cnpj,razao_social,cnae,porte,situacao,municipio,uf
55566677000183,Empresa Delta LTDA,62.02-3-00,DEMAIS,ATIVA,Santos,SP`;

interface Setup {
  app: ReturnType<typeof buildApp>;
  store: Store;
  companies: MemoryCompanyStore;
  opportunities: MemoryOpportunityStore;
  timelineStore: MemoryTimelineStore;
  ledger: CostLedger;
}

async function setup(): Promise<Setup> {
  const store = new Store();
  const companies = new MemoryCompanyStore();
  const opportunities = new MemoryOpportunityStore(companies, store.workspace.id);
  const costStore = new MemoryCostStore();
  const ledger = new CostLedger(costStore, {});
  const timelineStore = new MemoryTimelineStore();
  const app = buildApp({
    store,
    devAuth: true,
    companies,
    opportunities,
    costStore,
    cadenceStore: new MemoryCadenceStore(),
    timelineStore,
    consentStore: new MemoryConsentStore(),
    retentionStore: new MemoryRetentionStore(),
    purgeStore: new MemoryPurgeStore(),
    workspaceConfigStore: new MemoryWorkspaceConfigStore(),
    embeddingCache: new MemoryEmbeddingCache(),
  });

  // Seed: 4 empresas em 3 fontes.
  for (const [csv, fonte] of [
    [CSV_CSV, "csv-upload"],
    [CSV_PORTAL, "portal"],
    [CSV_MANUAL, "manual"],
  ] as const) {
    const parsed = importCompaniesCsv(csv, { fonte });
    expect(parsed.imported).toBeGreaterThan(0);
    const batch = await companies.createImportBatch({
      fonte,
      correlationId: `corr-${fonte}`,
      totalRows: parsed.imported,
      imported: parsed.imported,
      duplicates: 0,
      rejected: 0,
      importedBy: "user:operator_1",
    });
    await companies.upsertCompanies(batch.id, parsed.dossiers);
  }
  const all = (await companies.listCompanies({ pageSize: 200 })).items;
  expect(all).toHaveLength(4);
  const byCnpj = new Map(all.map((c) => [c.cnpj, c]));
  await companies.reviewCompany(byCnpj.get("11222333000181")!.id, "approved", "user:approver_1");
  await companies.reviewCompany(byCnpj.get("99887766000105")!.id, "approved", "user:approver_1");
  await companies.reviewCompany(byCnpj.get("12345678000195")!.id, "rejected", "user:approver_1");
  // 55566677000183 fica pending.

  const opp1 = await opportunities.promoteCompany({
    companyId: byCnpj.get("11222333000181")!.id,
    approvedBy: "user:approver_1",
    justification: "seed ABS04",
    correlationId: "corr-opp1",
  });
  const opp2 = await opportunities.promoteCompany({
    companyId: byCnpj.get("99887766000105")!.id,
    approvedBy: "user:approver_1",
    justification: "seed ABS04",
    correlationId: "corr-opp2",
  });
  await opportunities.transitionOpportunity(opp1.opportunity.id, "researching", "user:operator_1", {
    correlationId: "corr-stage1",
  });
  await timelineStore.append({
    workspaceId: store.workspace.id,
    opportunityId: opp1.opportunity.id,
    kind: "contacted",
    actor: "beacon",
    correlationId: "c-t1",
  });
  await timelineStore.append({
    workspaceId: store.workspace.id,
    opportunityId: opp1.opportunity.id,
    kind: "responded",
    actor: "lead",
    correlationId: "c-t2",
  });
  await timelineStore.append({
    workspaceId: store.workspace.id,
    opportunityId: opp2.opportunity.id,
    kind: "contacted",
    actor: "beacon",
    correlationId: "c-t3",
  });
  // Evento só de lead (sem oportunidade): conta no funil, sem origem.
  const lead = await store.createLead(
    { source: "manual", name: "Lead Solo Sintético", email: "solo@exemplo.local", synthetic: true } as never,
    "user:operator_1",
  );
  await timelineStore.append({
    workspaceId: store.workspace.id,
    leadId: lead.id,
    kind: "contacted",
    actor: "beacon",
    correlationId: "c-t4",
  });

  // Uso de IA: 1 simulado (aegis/mock) + 2 reais (relay/groq, aegis/groq).
  await ledger.record({
    agentId: "aegis", provider: "mock", model: "mock-1", simulated: true,
    tokensIn: 100, tokensOut: 50, costUnits: 10, durationMs: 120, status: "success",
  });
  await ledger.record({
    agentId: "relay", provider: "groq", model: "llama-test", simulated: false,
    tokensIn: 500, tokensOut: 100, costUnits: 42, durationMs: 900, status: "success",
  });
  await ledger.record({
    agentId: "aegis", provider: "groq", model: "llama-test", simulated: false,
    tokensIn: 50, tokensOut: 10, costUnits: 5, durationMs: 200, status: "success",
  });
  return { app, store, companies, opportunities, timelineStore, ledger };
}

describe("ABS04 — analytics na API (Onda 21)", () => {
  let ctx: Setup;
  beforeEach(async () => {
    ctx = await setup();
  });

  it("funil reconcilia com os seeds; por origem/agente/provider separados sim/real", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/analytics/funnel", headers: headersOp });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      funnel: {
        stages: Record<string, number>;
        byOrigin: Record<string, Record<string, number>>;
        byAgent: Record<string, Record<string, number>>;
        byProvider: Record<string, Record<string, number>>;
        usageTotals: Record<string, number>;
        unattributed: Record<string, number>;
      };
      reconciliation: { ok: boolean; mismatches: string[] };
    };
    expect(body.funnel.stages).toEqual({
      imported: 4, reviewed: 3, approved: 2, promoted: 2, contacted: 3, responded: 1,
    });
    expect(body.reconciliation.ok).toBe(true);
    expect(body.reconciliation.mismatches).toEqual([]);
    expect(body.funnel.byOrigin.csv).toMatchObject({ imported: 2, approved: 2, promoted: 2, contacted: 2 });
    expect(body.funnel.byOrigin.portal).toMatchObject({ imported: 1, reviewed: 1, approved: 0 });
    expect(body.funnel.byOrigin.manual).toMatchObject({ imported: 1, reviewed: 0 });
    expect(body.funnel.unattributed.contacted).toBe(1);
    expect(body.funnel.byAgent.aegis).toMatchObject({ calls: 2, simulatedCalls: 1, realCalls: 1 });
    expect(body.funnel.byProvider.groq).toMatchObject({ calls: 2, realCalls: 2, costUnitsReal: 47 });
    expect(body.funnel.byProvider.mock).toMatchObject({ calls: 1, simulatedCalls: 1, costUnitsSimulated: 10 });
    expect(body.funnel.usageTotals).toMatchObject({ calls: 3, simulatedCalls: 1, realCalls: 2 });
  });

  it("cohort semanal + tempo por estágio a partir do histórico real", async () => {
    const cohort = await ctx.app.inject({ method: "GET", url: "/api/analytics/cohort", headers: headersOp });
    expect(cohort.statusCode).toBe(200);
    const cohorts = (cohort.json() as { cohorts: { promoted: number; contacted: number; responded: number }[] }).cohorts;
    expect(cohorts).toHaveLength(1);
    expect(cohorts[0]).toMatchObject({ promoted: 2, contacted: 2, responded: 1 });

    const times = await ctx.app.inject({ method: "GET", url: "/api/analytics/stage-times", headers: headersOp });
    expect(times.statusCode).toBe(200);
    const stageTimes = (times.json() as { stageTimes: { stage: string; n: number; avgMs: number | null; openIntervals: number }[] }).stageTimes;
    const approved = stageTimes.find((t) => t.stage === "approved_target")!;
    expect(approved.n).toBe(1);
    expect(approved.avgMs).not.toBeNull();
    expect((approved.avgMs ?? -1) >= 0).toBe(true);
  });

  it("exportação CSV reconciliada; formato inválido é 400", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/analytics/export?format=csv", headers: headersOp });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    const csv = res.body as string;
    expect(csv).toContain("# ATENCAO: valores com simulado=sim sao SIMULADOS");
    expect(csv).toContain("funil;importadas;4;");
    expect(csv).toContain("funil;promovidas;2;");
    expect(csv).toContain("funil;respondidas;1;");
    expect(csv).toContain("origem;csv;2;2;2;2;2;1");
    expect(csv).toContain("agente;aegis;2;1;1;");
    expect(csv).toContain("cohort;");
    const bad = await ctx.app.inject({ method: "GET", url: "/api/analytics/export?format=pdf", headers: headersOp });
    expect(bad.statusCode).toBe(400);
  });

  it("GET /api/cadences lista as cadências do workspace (rota única, sem 404 por oportunidade)", async () => {
    const empty = await ctx.app.inject({ method: "GET", url: "/api/cadences", headers: headersOp });
    expect(empty.statusCode).toBe(200);
    expect((empty.json() as { cadences: unknown[] }).cadences).toEqual([]);
    const opps = await ctx.app.inject({ method: "GET", url: "/api/opportunities?pageSize=200", headers: headersOp });
    const oppId = ((opps.json() as { items: { id: string }[] }).items[0]?.id ?? "");
    const enroll = await ctx.app.inject({
      method: "POST", url: `/api/opportunities/${oppId}/cadence`, headers: headersOp, payload: {},
    });
    expect(enroll.statusCode).toBe(201);
    const list = await ctx.app.inject({ method: "GET", url: "/api/cadences", headers: headersOp });
    const cadences = (list.json() as { cadences: { opportunityId: string; state: string }[] }).cadences;
    expect(cadences).toHaveLength(1);
    expect(cadences[0]).toMatchObject({ opportunityId: oppId, state: "pending" });
  });

  it("analytics exige autenticação (sem devAuth → 401)", async () => {
    const closed = buildApp({ store: new Store(), devAuth: false });
    const res = await closed.inject({ method: "GET", url: "/api/analytics/funnel" });
    expect(res.statusCode).toBe(401);
    await closed.close();
  });
});

describe("ABS04 — config por workspace na API (Onda 22)", () => {
  let ctx: Setup;
  beforeEach(async () => {
    ctx = await setup();
  });

  it("GET default; PUT só owner/admin; validação; aliases", async () => {
    const get = await ctx.app.inject({ method: "GET", url: "/api/workspace/config", headers: headersOp });
    expect(get.statusCode).toBe(200);
    expect((get.json() as { config: { allowedProviders: string[] } }).config.allowedProviders).toEqual([]);

    const deniedOp = await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersOp,
      payload: { allowedProviders: ["groq"] },
    });
    expect(deniedOp.statusCode).toBe(403);
    const deniedReviewer = await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersReviewer,
      payload: { allowedProviders: ["groq"] },
    });
    expect(deniedReviewer.statusCode).toBe(403);

    const bad = await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersOwner,
      payload: { allowedProviders: ["openai"] },
    });
    expect(bad.statusCode).toBe(400);

    const ok = await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersOwner,
      payload: { allowedProviders: ["groq", "gemini"], budgets: { dailyUnits: 100, monthlyUnits: 1000 } },
    });
    expect(ok.statusCode).toBe(200);
    expect((ok.json() as { config: { allowedProviders: string[] } }).config.allowedProviders).toEqual(["groq", "gemini"]);

    // Alias admin (= owner) pode alterar; GET reflete.
    const viaAdmin = await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersAdmin,
      payload: { budgets: { dailyUnits: 50, monthlyUnits: 500 } },
    });
    expect(viaAdmin.statusCode).toBe(200);
    const after = await ctx.app.inject({ method: "GET", url: "/api/workspace/config", headers: headersOp });
    expect((after.json() as { config: { allowedProviders: string[]; budgets: { dailyUnits: number } } }).config).toMatchObject({
      allowedProviders: ["groq", "gemini"],
      budgets: { dailyUnits: 50, monthlyUnits: 500 },
    });
  });
});

describe("ABS04 — auditor read-only em TODA mutação (Onda 22)", () => {
  let ctx: Setup;
  beforeEach(async () => {
    ctx = await setup();
  });

  const mutations: { method: "POST" | "PUT" | "PATCH" | "DELETE"; url: string; payload?: Record<string, unknown> }[] = [
    { method: "POST", url: "/api/capture", payload: { name: "X", email: "x@exemplo.local" } },
    { method: "POST", url: "/api/leads", payload: { name: "X", email: "x@exemplo.local" } },
    { method: "POST", url: "/api/leads/x/transition", payload: { to: "qualified" } },
    { method: "POST", url: "/api/leads/x/score", payload: {} },
    { method: "POST", url: "/api/leads/x/onboard-opportunity", payload: {} },
    { method: "POST", url: "/api/missions/enqueue", payload: { goal: "teste" } },
    { method: "POST", url: "/api/approvals/request", payload: { type: "demo", summary: "t" } },
    { method: "POST", url: "/api/icp/profiles", payload: { name: "p" } },
    { method: "POST", url: "/api/icp/profiles/x/version", payload: {} },
    { method: "POST", url: "/api/icp/profiles/x/submit-approval", payload: {} },
    { method: "POST", url: "/api/icp/compare", payload: {} },
    { method: "POST", url: "/api/offer-catalog", payload: { title: "t" } },
    { method: "POST", url: "/api/offer-catalog/x/review", payload: { decision: "approved" } },
    { method: "POST", url: "/api/offer-catalog/x/submit-approval", payload: {} },
    { method: "POST", url: "/api/offer-catalog/validate", payload: {} },
    { method: "POST", url: "/api/scout/import", payload: { csv: "cnpj\n1" } },
    { method: "POST", url: "/api/scout/companies/x/review", payload: { decision: "approved" } },
    { method: "POST", url: "/api/scout/companies/x/opportunity", payload: {} },
    { method: "POST", url: "/api/opportunities", payload: {} },
    { method: "POST", url: "/api/opportunities/x/transition", payload: { to: "researching" } },
    { method: "POST", url: "/api/opportunities/x/priority", payload: { priority: "high" } },
    { method: "POST", url: "/api/opportunities/x/mission", payload: {} },
    { method: "POST", url: "/api/opportunities/x/dossier/review", payload: {} },
    { method: "POST", url: "/api/opportunities/x/cadence", payload: {} },
    { method: "POST", url: "/api/opportunities/x/cadence/draft", payload: {} },
    { method: "POST", url: "/api/opportunities/x/cadence/approve", payload: {} },
    { method: "POST", url: "/api/opportunities/x/cadence/schedule", payload: {} },
    { method: "POST", url: "/api/opportunities/x/cadence/cancel-schedule", payload: {} },
    { method: "POST", url: "/api/leads/x/opt-out", payload: {} },
    { method: "PATCH", url: "/api/privacy/leads/x", payload: { name: "Y" } },
    { method: "DELETE", url: "/api/privacy/leads/x" },
    { method: "POST", url: "/api/privacy/leads/x/consent", payload: { channel: "email", granted: true } },
    { method: "PUT", url: "/api/privacy/retention", payload: {} },
    { method: "POST", url: "/api/privacy/purge", payload: {} },
    { method: "POST", url: "/api/admin/backup", payload: {} },
    { method: "POST", url: "/api/admin/restore", payload: {} },
    { method: "POST", url: "/api/costs/tariffs", payload: {} },
    { method: "POST", url: "/api/policy/evaluate", payload: {} },
    { method: "POST", url: "/api/demo/run", payload: {} },
    { method: "POST", url: "/api/ai/providers/priority", payload: {} },
    { method: "POST", url: "/api/ai/providers/x/test", payload: {} },
    { method: "POST", url: "/api/ai/meridian-diagnose", payload: {} },
    { method: "POST", url: "/api/ai/agent-task", payload: { agentId: "aegis", input: "teste" } },
    { method: "POST", url: "/api/communication/sandbox/dispatch", payload: {} },
    { method: "PUT", url: "/api/workspace/config", payload: { allowedProviders: ["groq"] } },
  ];

  it.each(mutations)("$method $url → 403 para auditor", async (m) => {
    const res = await ctx.app.inject({
      method: m.method, url: m.url, headers: headersAuditor,
      ...(m.payload !== undefined ? { payload: m.payload } : {}),
    });
    expect(res.statusCode).toBe(403);
  });

  it("login continua permitido ao auditor (guarda não bloqueia auth); leitura permitida", async () => {
    const login = await ctx.app.inject({
      method: "POST", url: "/api/auth/login", headers: headersAuditor,
      payload: { email: "auditor@bgo.local", password: "errada" },
    });
    expect(login.statusCode).not.toBe(403);
    const read = await ctx.app.inject({ method: "GET", url: "/api/analytics/funnel", headers: headersAuditor });
    expect(read.statusCode).toBe(200);
    const leads = await ctx.app.inject({ method: "GET", url: "/api/leads", headers: headersAuditor });
    expect(leads.statusCode).toBe(200);
  });

  it("toda mutação é auditada por usuário (allowed e denied)", async () => {
    await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersOwner,
      payload: { allowedProviders: ["groq"] },
    });
    await ctx.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersAuditor,
      payload: { allowedProviders: ["groq"] },
    });
    const audit = await ctx.store.listAudit({ limit: 200 });
    const allowed = audit.find((a) => a.action === "http.put /api/workspace/config" && a.outcome === "allowed");
    const denied = audit.find((a) => a.action === "http.put /api/workspace/config" && a.outcome === "denied");
    expect(allowed?.actor).toBe("user:owner_1");
    expect(denied?.actor).toBe("user:auditor_1");
  });
});
