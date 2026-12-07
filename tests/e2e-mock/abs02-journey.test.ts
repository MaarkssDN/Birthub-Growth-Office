import { describe, expect, it } from "vitest";
import {
  Store,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryOpportunityMemoryStore,
  importCompaniesCsv,
  runOpportunityMission,
  decideApproval,
} from "@bgo/commercial";
import { AiGateway } from "@bgo/ai";
import { eventBus } from "@bgo/observability";

/**
 * ABS02-T02 — jornada E2E Onda 16 (modo SIMULADO, sem credencial):
 * CSV → IA qualifica (agentTask por step) → rascunho Beacon → Pledge →
 * fila de revisão (aprovação pendente), com steps persistidos e
 * `simulated` correto por provider.
 */

const CSV = [
  "cnpj,razao_social,nome_fantasia,cnae,porte,situacao,municipio,uf",
  "11.222.333/0001-81,ALFA SISTEMAS B2B LTDA,Alfa Cloud,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "11.444.777/0001-61,BETA ANALYTICS S.A.,Beta Data,6202-3/00,EPP,ATIVA,Curitiba,PR",
  "11.222.333/0001-81,ALFA DUPLICADA LTDA,Alfa Dup,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "11.111.111/1111-11,EMPRESA INVALIDA LTDA,Invalida,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
].join("\n");

async function setupJourney() {
  eventBus.clear();
  const store = new Store();
  const companies = new MemoryCompanyStore();
  const opportunities = new MemoryOpportunityStore(companies, store.workspace.id);
  const memoryStore = new MemoryOpportunityMemoryStore();
  const gateway = new AiGateway({}, {});

  const parsed = importCompaniesCsv(CSV, { fonte: "csv-e2e-abs02" });
  expect(parsed.imported).toBe(2);
  expect(parsed.duplicates).toBe(1);
  expect(parsed.rejected).toHaveLength(1);

  const batch = await companies.createImportBatch({
    fonte: "csv-e2e-abs02",
    correlationId: "corr-abs02-e2e",
    totalRows: 4,
    imported: parsed.imported,
    duplicates: parsed.duplicates,
    rejected: parsed.rejected.length,
    importedBy: "user:op",
  });
  const persisted = await companies.upsertCompanies(batch.id, parsed.dossiers);
  expect(persisted.inserted).toBe(2);

  const alfa = (await companies.listCompanies({})).items.find((c) => c.cnpj === "11222333000181")!;
  await companies.reviewCompany(alfa.id, "approved", "user:approver", "aderente ao ICP");
  const { opportunity } = await opportunities.promoteCompany({
    companyId: alfa.id,
    approvedBy: "user:approver",
    justification: "E2E ABS02",
    correlationId: "corr-abs02-e2e",
  });

  const result = await runOpportunityMission(
    { store, companies, opportunities, aiGateway: gateway, memoryStore },
    { opportunityId: opportunity.id, requester: "user:op", correlationId: "corr-abs02-e2e" },
  );
  return { store, companies, opportunities, memoryStore, result };
}

describe("ABS02-T02 — jornada CSV → IA → rascunho → Pledge → revisão", () => {
  it("missão completa até awaiting_approval com agentTask nos 3 steps", async () => {
    const { result } = await setupJourney();
    expect(result.mission.status).toBe("awaiting_approval");
    expect(result.opportunity.stage).toBe("awaiting_approval");
    expect(result.qualification.simulated).toBe(true);
    expect(result.duplicate).toBe(false);

    // agentTask executado por step, com simulated correto por provider
    expect(result.agentTasks).toBeDefined();
    for (const agentId of ["scout", "beacon", "pledge"] as const) {
      const t = result.agentTasks![agentId]!;
      expect(t.ok).toBe(true);
      expect(t.simulated).toBe(true);
      expect(t.provider).toBe("mock");
      expect(t.promptVersion).toBe("prompt-v1");
      expect(t.missionType).toBe("opportunity-prospecting");
      expect(t.fallbackUsed).toBe(false);
    }
    expect(result.agentTasks!.scout!.promptKey).toBe("scout.research.v1");
    expect(result.agentTasks!.beacon!.promptKey).toBe("beacon.draft.v1");
    expect(result.agentTasks!.pledge!.promptKey).toBe("pledge.followup.v1");

    // rascunho do Beacon veio do agentTask; aprovação pendente na fila
    expect(result.draftSource).toBe("agent-task");
    expect(result.draft.text).toContain("[SIMULADO]");
    expect(result.draft.status).toBe("draft");
    expect(result.approval.action).toBe("opportunity.outreach_review");
    expect(result.approval.status).toBe("pending");

    // memória comercial alimentou Beacon/Pledge e registrou versão
    expect(result.memoryVersion).toBeGreaterThanOrEqual(3);
  });

  it("steps persistidos com decisão de agentTask (promptKey/simulated/provider)", async () => {
    const { store, result } = await setupJourney();
    const runs = await store.listRuns(result.mission.id);
    expect(runs.length).toBeGreaterThanOrEqual(6); // aegis, relay, scout, meridian, beacon, pledge
    const byAgent = new Map(runs.map((r) => [r.agentId, r]));
    for (const agentId of ["scout", "beacon", "pledge"]) {
      const run = byAgent.get(agentId)!;
      expect(run).toBeDefined();
      expect(run.status).toBe("completed");
      const steps = await store.listSteps(run.id);
      expect(steps.length).toBeGreaterThanOrEqual(1);
      const withTask = steps.find((s) => {
        const d = s.decision as Record<string, unknown> | undefined;
        return d && typeof d.agentTask === "object";
      });
      expect(withTask).toBeDefined();
      const task = (withTask!.decision as Record<string, unknown>).agentTask as Record<string, unknown>;
      expect(task.simulated).toBe(true);
      expect(task.provider).toBe("mock");
      expect(task.ok).toBe(true);
      expect(typeof task.promptKey).toBe("string");
    }
    // run output do Beacon registra o agentTask
    const beaconRun = byAgent.get("beacon")!;
    const out = beaconRun.output as Record<string, unknown>;
    expect((out.agentTask as Record<string, unknown>).promptKey).toBe("beacon.draft.v1");
  });

  it("eventos mission.agent_task_completed.v1 emitidos (visíveis no escritório 3D)", async () => {
    const { result } = await setupJourney();
    const events = eventBus.list({ correlationId: result.correlationId });
    const taskEvents = events.filter((e) => e.eventType === "mission.agent_task_completed.v1");
    expect(taskEvents).toHaveLength(3);
    expect(taskEvents.map((e) => e.agentId).sort()).toEqual(["beacon", "pledge", "scout"]);
    for (const e of taskEvents) {
      expect((e.payload as Record<string, unknown>).simulated).toBe(true);
      expect((e.payload as Record<string, unknown>).provider).toBe("mock");
    }
  });

  it("memória comercial registra as 3 interações de agentTask", async () => {
    const { memoryStore, result } = await setupJourney();
    const mem = await memoryStore.get(result.opportunity.id);
    expect(mem).toBeDefined();
    expect(mem!.version).toBeGreaterThanOrEqual(3);
    expect(mem!.interactions.map((i) => i.agentId).sort()).toEqual(["beacon", "pledge", "scout"]);
    const ctx = await memoryStore.getContext(result.opportunity.id);
    expect(ctx.version).toBe(mem!.version);
  });

  it("decisão humana aprova rascunho e completa a missão (sem envio)", async () => {
    const { store, result } = await setupJourney();
    const { missionStatus } = await decideApproval(store, result.approval.id, "approved", "user_approver");
    expect(missionStatus).toBe("completed");
    expect((await store.getDraft(result.draft.id))!.status).toBe("approved");
  });

  it("sem aiGateway a missão segue o caminho determinístico legado (sem agentTasks)", async () => {
    eventBus.clear();
    const store = new Store();
    const companies = new MemoryCompanyStore();
    const opportunities = new MemoryOpportunityStore(companies, store.workspace.id);
    const parsed = importCompaniesCsv(CSV, { fonte: "csv-e2e-abs02" });
    const batch = await companies.createImportBatch({
      fonte: "csv-e2e-abs02", correlationId: "corr-legado", totalRows: 4,
      imported: parsed.imported, duplicates: parsed.duplicates, rejected: parsed.rejected.length, importedBy: "user:op",
    });
    await companies.upsertCompanies(batch.id, parsed.dossiers);
    const alfa = (await companies.listCompanies({})).items.find((c) => c.cnpj === "11222333000181")!;
    await companies.reviewCompany(alfa.id, "approved", "user:approver", "aderente ao ICP");
    const { opportunity } = await opportunities.promoteCompany({
      companyId: alfa.id, approvedBy: "user:approver", justification: "legado", correlationId: "corr-legado",
    });
    const result = await runOpportunityMission(
      { store, companies, opportunities },
      { opportunityId: opportunity.id, requester: "user:op", correlationId: "corr-legado" },
    );
    expect(result.mission.status).toBe("awaiting_approval");
    expect(result.agentTasks).toBeUndefined();
    expect(result.draftSource).toBe("deterministic-template");
    expect(result.draft.text).toContain("Proposta de Abordagem Institucional");
  });
});
