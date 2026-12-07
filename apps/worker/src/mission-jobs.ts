/**
 * NEXUS N10 — handlers dos tipos reais de missão (GAP CENTRAL B6).
 *
 * Antes do NEXUS a API executava missões de forma síncrona e o worker só
 * conhecia `demo-flow`/`noop`. Agora a API enfileira (POST /api/missions/enqueue)
 * e ESTE módulo registra os handlers reais no worker — BullMQ ou LocalQueue,
 * com a mesma semântica (payload-first, idempotência de domínio onde existe).
 *
 * Honestidade de estado:
 * - `opportunity-mission` SEM diagnoseHook usa o diagnóstico determinístico
 *   SIMULADO do orquestrador (mock/deterministic-rubric-v1) — inferência real
 *   continua BLOQUEADA sem credencial (B3/G172, N11).
 * - `agent-task` usa o aiGateway do processo do worker (mock por padrão) —
 *   o resultado carrega `simulated` e nunca finge inferência real.
 * - `scout-import` persiste lote + empresas (mesma regra da API) e audita.
 */
import { randomUUID } from "node:crypto";
import { aiGateway, agentTask, type AgentTaskId } from "@bgo/ai";
import {
  Store,
  runDemoFlow,
  runOpportunityMission,
  importCompaniesCsv,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryIcpStore,
  MemoryOfferCatalogStore,
  MemoryCommunicationSandboxStore,
  MemoryChannelsStore,
  SupervisedChannels,
  validateJobIdentity,
  stripJobIdentity,
  type StorePort,
  type CompanyStorePort,
  type OpportunityStorePort,
  type IcpStorePort,
  type OfferCatalogStorePort,
  type CommunicationSandboxStorePort,
  type MissionJobType,
} from "@bgo/commercial";
import { recordAudit } from "@bgo/observability";
import type { LocalQueue } from "./queue";
import type { PersistentQueue, JobContext } from "./persistent-queue";
import { LocalQueue as LocalQueueClass } from "./queue";

export interface MissionJobDeps {
  store: StorePort;
  companies?: CompanyStorePort;
  opportunities?: OpportunityStorePort;
  icpStore?: IcpStorePort;
  offerCatalog?: OfferCatalogStorePort;
  sandboxStore?: CommunicationSandboxStorePort;
  /** ABS06-T02 — canais supervisionados (dry-run) do handler outreach-dispatch. */
  channels?: SupervisedChannels;
}

export interface ResolvedMissionJobDeps {
  store: StorePort;
  companies: CompanyStorePort;
  opportunities: OpportunityStorePort;
  icpStore: IcpStorePort;
  offerCatalog: OfferCatalogStorePort;
  sandboxStore: CommunicationSandboxStorePort;
  channels: SupervisedChannels;
}

export function resolveMissionJobDeps(deps: MissionJobDeps): ResolvedMissionJobDeps {
  const companies = deps.companies ?? new MemoryCompanyStore();
  const workspaceId = deps.store.workspace.id;
  return {
    store: deps.store,
    companies,
    opportunities: deps.opportunities ?? new MemoryOpportunityStore(companies, workspaceId),
    icpStore: deps.icpStore ?? new MemoryIcpStore(),
    offerCatalog: deps.offerCatalog ?? new MemoryOfferCatalogStore(),
    sandboxStore: deps.sandboxStore ?? new MemoryCommunicationSandboxStore(),
    channels: deps.channels ?? new SupervisedChannels(new MemoryChannelsStore()),
  };
}

/** Idempotência de domínio: se já existe missão com o correlationId, não reexecuta. */
async function alreadyProcessed(store: StorePort, correlationId: string): Promise<boolean> {
  const missions = await store.listMissions();
  return missions.some((m) => m.correlationId === correlationId);
}

type PayloadHandler = (payload: unknown, ctx?: JobContext) => Promise<void>;

function buildHandlers(deps: ResolvedMissionJobDeps): Record<MissionJobType, PayloadHandler> {
  const { store, companies, opportunities, icpStore, offerCatalog, channels } = deps;

  const demoFlow: PayloadHandler = async (payload) => {
    const input = (payload ?? {}) as { correlationId?: string };
    const correlationId = typeof input.correlationId === "string" ? input.correlationId : randomUUID();
    if (await alreadyProcessed(store, correlationId)) {
      console.log(`[bgo-worker] demo-flow correlationId=${correlationId} já processado — skip (idempotência de domínio)`);
      return;
    }
    await runDemoFlow(store, undefined, { correlationId });
    console.log(`[bgo-worker] demo-flow concluído correlationId=${correlationId}`);
  };

  const opportunityMission: PayloadHandler = async (payload) => {
    const input = payload as { opportunityId: string; requester: string; correlationId?: string; forceNew?: boolean; icpProfileId?: string };
    const correlationId = typeof input.correlationId === "string" ? input.correlationId : randomUUID();
    const result = await runOpportunityMission(
      // Onda 16 (ABS02): o worker também executa agentTask dentro dos steps.
      { store, companies, opportunities, icpStore, offerCatalog, aiGateway },
      {
        opportunityId: input.opportunityId,
        requester: input.requester,
        correlationId,
        ...(input.forceNew === true ? { forceNew: true } : {}),
        ...(typeof input.icpProfileId === "string" ? { icpProfileId: input.icpProfileId } : {}),
      },
    );
    console.log(
      `[bgo-worker] opportunity-mission concluída opportunity=${input.opportunityId} mission=${result.mission.id} ` +
        `status=${result.mission.status} duplicate=${result.duplicate ?? false} simulated=${result.qualification.simulated}`,
    );
  };

  const scoutImport: PayloadHandler = async (payload) => {
    const input = payload as { csv: string; fonte?: string; filename?: string; missionId?: string; importedBy?: string; correlationId?: string };
    const correlationId = typeof input.correlationId === "string" ? input.correlationId : randomUUID();
    const fonte = typeof input.fonte === "string" && input.fonte.trim() ? input.fonte.trim().slice(0, 120) : "csv-upload";
    const result = importCompaniesCsv(input.csv, { fonte });
    const batch = await companies.createImportBatch({
      fonte,
      ...(typeof input.filename === "string" ? { filename: input.filename } : {}),
      ...(typeof input.missionId === "string" ? { missionId: input.missionId } : {}),
      correlationId,
      totalRows: result.imported + result.duplicates + result.rejected.length,
      imported: result.imported,
      duplicates: result.duplicates,
      rejected: result.rejected.length,
      rejectedDetail: result.rejected.slice(0, 200),
      importedBy: input.importedBy ?? "bgo-worker",
    });
    const persisted = await companies.upsertCompanies(batch.id, result.dossiers, input.missionId);
    await store.appendAudit(
      recordAudit({
        actor: "bgo-worker",
        action: "scout.import",
        entity: "CompanyImport",
        entityId: batch.id,
        workspaceId: store.workspace.slug,
        correlationId,
        outcome: "allowed",
        payload: { imported: result.imported, duplicates: result.duplicates, rejected: result.rejected.length, persistedInserted: persisted.inserted },
        publishEvent: false,
      }),
    );
    console.log(
      `[bgo-worker] scout-import concluído batch=${batch.id} imported=${result.imported} duplicates=${result.duplicates} ` +
        `rejected=${result.rejected.length} persisted=${persisted.inserted} correlationId=${correlationId}`,
    );
  };

  const agentTaskHandler: PayloadHandler = async (payload) => {
    const input = payload as { agentId: AgentTaskId; input: Record<string, unknown>; missionId?: string; correlationId?: string };
    const result = await agentTask(aiGateway, {
      agentId: input.agentId,
      input: input.input,
      ...(typeof input.missionId === "string" ? { missionId: input.missionId } : {}),
      ...(typeof input.correlationId === "string" ? { correlationId: input.correlationId } : {}),
    });
    console.log(
      `[bgo-worker] agent-task ${input.agentId} ok=${result.ok} simulated=${result.simulated} ` +
        `provider=${result.provider}/${result.model}${result.rejectedReason ? ` guarda=${result.rejectedReason}` : ""}`,
    );
    if (!result.ok) throw new Error(result.rejectedReason ?? `agent-task ${input.agentId} falhou`);
  };

  const outreachDispatch: PayloadHandler = async (payload) => {
    // ABS06-T02 — fila dedicada `outreach`: o worker executa SOMENTE o
    // dry-run (channels.ts). Nenhum transporte existe; `sent` é sempre false.
    // Status bloqueado (sem aprovação, suprimido, rate-limit) é desfecho
    // legítimo registrado — não é falha de job (não vai para DLQ).
    const input = payload as {
      channel: "email" | "whatsapp";
      approvalId: string;
      from?: string;
      to: string;
      subject?: string;
      textBody?: string;
      templateName?: string;
      parameters?: Record<string, string>;
      requestedBy?: string;
      correlationId?: string;
    };
    const workspaceId = store.workspace.id;
    const rec =
      input.channel === "email"
        ? await channels.emailDryRun({
            workspaceId,
            approvalId: input.approvalId,
            from: input.from ?? "",
            to: input.to,
            subject: input.subject ?? "",
            textBody: input.textBody ?? "",
            requestedBy: input.requestedBy ?? "bgo-worker",
          })
        : await channels.whatsappDryRun({
            workspaceId,
            approvalId: input.approvalId,
            to: input.to,
            templateName: input.templateName ?? "",
            parameters: input.parameters ?? {},
          });
    console.log(
      `[bgo-worker] outreach-dispatch ${input.channel} to=${input.to} status=${rec.status} sent=${rec.sent} approval=${input.approvalId}`,
    );
  };

  return {
    "demo-flow": demoFlow,
    "opportunity-mission": opportunityMission,
    "scout-import": scoutImport,
    "agent-task": agentTaskHandler,
    "outreach-dispatch": outreachDispatch,
    noop: async () => undefined,
  };
}

/**
 * Registra os handlers reais de missão numa fila (BullMQ ou local).
 * O worker standalone chama isto via createWorker; testes podem registrar
 * numa fila própria com os mesmos stores da API (prova E2E N10).
 * `types` (ABS06-T02) restringe o registro a um subconjunto — as filas
 * dedicadas registram só os tipos que roteiam para elas.
 */
export function registerMissionHandlers(
  queue: LocalQueue | PersistentQueue,
  deps: MissionJobDeps,
  types?: MissionJobType[],
): ResolvedMissionJobDeps {
  const resolved = resolveMissionJobDeps(deps);
  const handlers = buildHandlers(resolved);
  const expectedWorkspaceId = resolved.store.workspace.id;
  /**
   * ABS05-T05 — gate de identidade: o handler NUNCA roda sem envelope
   * __identity válido do workspace deste worker. Job sem identidade,
   * forjado (outro workspace) ou stale falha explicitamente aqui.
   */
  const gated = (type: MissionJobType, fn: PayloadHandler): PayloadHandler => async (payload, ctx) => {
    const check = validateJobIdentity(payload, expectedWorkspaceId);
    if (!check.ok) {
      const correlationId =
        typeof payload === "object" && payload !== null && typeof (payload as Record<string, unknown>).correlationId === "string"
          ? ((payload as Record<string, unknown>).correlationId as string)
          : "n/a";
      recordAudit({
        actor: "worker:identity-gate",
        action: "mission.job_rejected",
        entity: "MissionJob",
        entityId: `${type}:${correlationId}`,
        workspaceId: expectedWorkspaceId,
        correlationId,
        outcome: "denied",
        payload: { reason: check.reason, detail: check.detail },
        // Sem publishEvent: o schema de audit.denied.v1 exige `reason` no
        // payload do evento; o registro append-only acima já é a auditoria.
        publishEvent: false,
      });
      throw new Error(`job rejeitado (${check.reason}): ${check.detail}`);
    }
    await fn(stripJobIdentity(payload as Record<string, unknown>), ctx);
  };
  for (const [type, fn] of Object.entries(handlers) as [MissionJobType, PayloadHandler][]) {
    if (types && !types.includes(type)) continue;
    const guarded = gated(type, fn);
    if (queue instanceof LocalQueueClass) {
      queue.register(type, async (job) => {
        await guarded(job.payload);
      });
    } else {
      queue.register(type, async (data, ctx) => {
        await guarded(data.payload, ctx);
      });
    }
  }
  return resolved;
}

/** Re-export para testes: store em memória padrão do worker. */
export { Store };

/**
 * NEXUS N10 — adapta uma fila (BullMQ ou local) ao contrato MissionQueuePort
 * que a API consome para enfileirar. A API nunca importa BullMQ/ioredis.
 */
export function toMissionQueuePort(
  queue: LocalQueue | PersistentQueue,
): import("@bgo/commercial").MissionQueuePort {
  if (queue instanceof LocalQueueClass) {
    return {
      backend: "local",
      enqueue: async (type, payload, opts) => {
        // Regra de chave idempotente da LocalQueue (queue.ts): mesma key não duplica.
        const key = opts?.idempotencyKey ?? `${type}:${JSON.stringify(payload)}`;
        const existed = queue.list().some((j) => j.idempotencyKey === key);
        const job = queue.enqueue(type, payload, opts);
        return { id: job.id, deduplicated: existed || job.id.startsWith("dup-") };
      },
      counts: async () => {
        const main: Record<string, number> = { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 };
        for (const j of queue.list()) {
          if (j.status === "queued") main.waiting = (main.waiting ?? 0) + 1;
          if (j.status === "running") main.active = (main.active ?? 0) + 1;
          if (j.status === "done") main.completed = (main.completed ?? 0) + 1;
          if (j.status === "dead") main.failed = (main.failed ?? 0) + 1;
        }
        return { main, dlq: { waiting: queue.deadLetter.length } };
      },
      readHeartbeat: async () => null, // fila local não tem Redis nem worker externo
    };
  }
  return {
    backend: "bullmq",
    enqueue: async (type, payload, opts) => queue.enqueue(type, payload, opts),
    counts: async () => queue.counts(),
    readHeartbeat: async () => queue.readHeartbeat(),
  };
}
