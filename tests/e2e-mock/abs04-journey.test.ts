import { describe, expect, it } from "vitest";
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
  type Workspace,
} from "@bgo/commercial";
import { MemoryEmbeddingCache } from "@bgo/ai";

/**
 * ABS04-T06 — E2E jornada Ondas 21+22 (vitest, sem Redis):
 * dados em dois workspaces → funil/cohort por workspace sem vazamento →
 * auditor read-only bloqueado em mutação → exportação reconciliada →
 * config por workspace independente.
 *
 * O segundo workspace usa um Store com workspaceId próprio (a classe Store
 * fixa "ws_birthub_growth"; a subclasse só troca a identidade no teste).
 */

const headersOwner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
const headersAuditor = { "x-bgo-user": "user:auditor_1", "x-bgo-role": "auditor" };

class SecondWorkspaceStore extends Store {
  constructor() {
    super();
    const ws: Workspace = {
      id: "ws_segundo",
      slug: "segundo-workspace",
      name: "Segundo Workspace",
      ownerId: "user_owner",
      status: "active",
      createdAt: new Date().toISOString(),
    };
    (this as { workspace: Workspace }).workspace = ws;
  }
}

interface World {
  app: ReturnType<typeof buildApp>;
  store: Store;
}

async function buildWorld(store: Store, csv: string, fonte: string, cnpjToApprove: string): Promise<World> {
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
  const parsed = importCompaniesCsv(csv, { fonte });
  const batch = await companies.createImportBatch({
    fonte,
    correlationId: "corr-e2e",
    totalRows: parsed.imported,
    imported: parsed.imported,
    duplicates: 0,
    rejected: 0,
    importedBy: "user:operator_1",
  });
  await companies.upsertCompanies(batch.id, parsed.dossiers);
  const all = (await companies.listCompanies({ pageSize: 200 })).items;
  const target = all.find((c) => c.cnpj === cnpjToApprove)!;
  await companies.reviewCompany(target.id, "approved", "user:approver_1");
  const { opportunity } = await opportunities.promoteCompany({
    companyId: target.id,
    approvedBy: "user:approver_1",
    justification: "seed E2E ABS04",
    correlationId: "corr-e2e-opp",
  });
  await timelineStore.append({
    workspaceId: store.workspace.id,
    opportunityId: opportunity.id,
    kind: "contacted",
    actor: "beacon",
    correlationId: "c-e2e-1",
  });
  await timelineStore.append({
    workspaceId: store.workspace.id,
    opportunityId: opportunity.id,
    kind: "responded",
    actor: "lead",
    correlationId: "c-e2e-2",
  });
  await ledger.record({
    agentId: "aegis", provider: "mock", model: "mock-1", simulated: true,
    tokensIn: 10, tokensOut: 5, costUnits: 1, durationMs: 50, status: "success",
  });
  return { app, store };
}

const CSV_A = `cnpj,razao_social,cnae,porte,situacao,municipio,uf
11222333000181,Empresa Alfa LTDA,62.01-5-01,DEMAIS,ATIVA,Sao Paulo,SP
99887766000105,Empresa Beta SA,70.20-4-00,EPP,ATIVA,Campinas,SP`;
const CSV_B = `cnpj,razao_social,cnae,porte,situacao,municipio,uf
12345678000195,Empresa Gama ME,47.11-3-01,ME,ATIVA,Ribeirao Preto,SP`;

describe("ABS04 — E2E jornada Ondas 21+22", () => {
  it("dois workspaces → funil/cohort sem vazamento → auditor bloqueado → export reconciliado", async () => {
    const a = await buildWorld(new Store(), CSV_A, "csv-upload", "11222333000181");
    const b = await buildWorld(new SecondWorkspaceStore(), CSV_B, "portal", "12345678000195");

    // 1. Funil por workspace, sem vazamento.
    const funnelA = await a.app.inject({ method: "GET", url: "/api/analytics/funnel", headers: headersOwner });
    expect(funnelA.statusCode).toBe(200);
    const bodyA = funnelA.json() as { funnel: { stages: Record<string, number> }; reconciliation: { ok: boolean } };
    expect(bodyA.funnel.stages).toMatchObject({ imported: 2, approved: 1, promoted: 1, contacted: 1, responded: 1 });
    expect(bodyA.reconciliation.ok).toBe(true);

    const funnelB = await b.app.inject({ method: "GET", url: "/api/analytics/funnel", headers: headersOwner });
    const bodyB = funnelB.json() as { funnel: { stages: Record<string, number> }; reconciliation: { ok: boolean } };
    expect(bodyB.funnel.stages).toMatchObject({ imported: 1, approved: 1, promoted: 1, contacted: 1, responded: 1 });
    expect(bodyB.reconciliation.ok).toBe(true);

    // 2. Cohort por workspace.
    const cohortA = await a.app.inject({ method: "GET", url: "/api/analytics/cohort", headers: headersOwner });
    const cohortsA = (cohortA.json() as { cohorts: { promoted: number }[] }).cohorts;
    expect(cohortsA).toHaveLength(1);
    expect(cohortsA[0]?.promoted).toBe(1);

    // 3. Auditor read-only bloqueado em mutação nos dois workspaces; leitura OK.
    for (const world of [a, b]) {
      const denied = await world.app.inject({
        method: "POST", url: "/api/leads", headers: headersAuditor, payload: { name: "X" },
      });
      expect(denied.statusCode).toBe(403);
      const read = await world.app.inject({ method: "GET", url: "/api/analytics/funnel", headers: headersAuditor });
      expect(read.statusCode).toBe(200);
    }

    // 4. Exportação reconciliada de A contém SÓ os números de A.
    const exp = await a.app.inject({ method: "GET", url: "/api/analytics/export?format=csv", headers: headersOwner });
    expect(exp.statusCode).toBe(200);
    const csv = exp.body as string;
    expect(csv).toContain("funil;importadas;2;");
    expect(csv).toContain("funil;promovidas;1;");
    expect(csv).not.toContain("funil;importadas;3;");

    // 5. Config por workspace independente.
    const putA = await a.app.inject({
      method: "PUT", url: "/api/workspace/config", headers: headersOwner,
      payload: { allowedProviders: ["groq"] },
    });
    expect(putA.statusCode).toBe(200);
    const getB = await b.app.inject({ method: "GET", url: "/api/workspace/config", headers: headersOwner });
    expect((getB.json() as { config: { allowedProviders: string[] } }).config.allowedProviders).toEqual([]);
    const getA = await a.app.inject({ method: "GET", url: "/api/workspace/config", headers: headersOwner });
    expect((getA.json() as { config: { allowedProviders: string[] } }).config.allowedProviders).toEqual(["groq"]);

    // 6. Auditoria por usuário: a mutação de A está no audit log de A, não no de B.
    const auditA = await a.store.listAudit({ limit: 100 });
    expect(auditA.some((e) => e.action === "http.put /api/workspace/config" && e.actor === "user:owner_1")).toBe(true);
    const auditB = await b.store.listAudit({ limit: 100 });
    expect(auditB.some((e) => e.action === "http.put /api/workspace/config")).toBe(false);
  });
});
