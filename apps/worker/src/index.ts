import {
  Store,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryIcpStore,
  MemoryOfferCatalogStore,
  MemoryCommunicationSandboxStore,
  MemoryChannelsStore,
  SupervisedChannels,
  type StorePort,
  type CompanyStorePort,
  type OpportunityStorePort,
  type IcpStorePort,
  type OfferCatalogStorePort,
  type CommunicationSandboxStorePort,
  type MissionQueuePort,
} from "@bgo/commercial";
import { LocalQueue } from "./queue";
import { PersistentQueue } from "./persistent-queue";
import { DedicatedQueueSet } from "./dedicated-queues";
import { registerMissionHandlers, toMissionQueuePort } from "./mission-jobs";
import { registerCadenceHandlers, CADENCE_QUEUE_NAME } from "./cadence-jobs";

export { LocalQueue } from "./queue";
export { PersistentQueue } from "./persistent-queue";
export { DedicatedQueueSet, createDedicatedQueueSet, DEDICATED_QUEUE_NAMES, QUEUE_ROUTING } from "./dedicated-queues";
export type { DedicatedQueueKey } from "./dedicated-queues";
export { registerMissionHandlers, toMissionQueuePort } from "./mission-jobs";
export { registerCadenceHandlers, toCadenceQueuePort, CADENCE_QUEUE_NAME, CADENCE_FOLLOWUP_JOB } from "./cadence-jobs";
export type { CadenceFollowUpPayload, CadenceWorkerDeps } from "./cadence-jobs";
export type { Job, JobHandler } from "./queue";

export type QueueBackend = "local" | "bullmq";
export type StoreBackend = "postgres" | "memory";

/**
 * Resolve conexão Redis:
 * 1. BGO_REDIS_URL definida → usa;
 * 2. BGO_REDIS_EMBEDDED=1 → sobe redis-memory-server embutido em 127.0.0.1:6387
 *    (binário Redis real, processo do worker; dados voláteis — documentado);
 * 3. senão → null (caller cai para LocalQueue).
 */
export async function resolveRedisUrl(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  if (env.BGO_REDIS_URL) return env.BGO_REDIS_URL;
  if (env.BGO_REDIS_EMBEDDED !== "1") return null;
  const { RedisMemoryServer } = await import("redis-memory-server");
  const server = new RedisMemoryServer({ instance: { port: 6387, ip: "127.0.0.1" } });
  await server.start();
  const port = await server.getPort();
  const host = await server.getHost();
  console.log(`[bgo-worker] Redis embutido ativo em ${host}:${port} (memória — reinicia com o processo)`);
  return `redis://${host}:${port}`;
}

export interface WorkerStores {
  store: StorePort;
  companies: CompanyStorePort;
  opportunities: OpportunityStorePort;
  icpStore: IcpStorePort;
  offerCatalog: OfferCatalogStorePort;
  sandboxStore: CommunicationSandboxStorePort;
  /** ABS07-T06(c): canais supervisionados (dry-run) — mesmo store da API. */
  channels: SupervisedChannels;
  backend: StoreBackend;
  disconnect?: () => Promise<void>;
}

/**
 * Resolve todos os stores do worker (NEXUS N10 — o worker agora precisa dos
 * stores comerciais para opportunity-mission/scout-import, não só do Store):
 * 1. DATABASE_URL definida → PrismaStores compartilhados com a API (mesmo banco).
 *    Para PGlite dev: rode `pnpm --filter @bgo/db pglite:up` e exporte a
 *    DATABASE_URL impressa; API e worker conectam via socket 127.0.0.1:5437.
 * 2. Sem DATABASE_URL → stores em memória (modo mock/testes; documentado).
 * O worker NUNCA abre o dataDir do PGlite diretamente (lock por processo) —
 * sempre via socket compartilhado.
 *
 * ATENÇÃO (modo memória): cada processo tem seus próprios stores em memória —
 * API e worker NÃO compartilham estado. Missões enfileiradas pela API só são
 * processáveis pelo worker com persistência compartilhada (Postgres/PGlite).
 */
export async function resolveWorkerStores(
  env: NodeJS.ProcessEnv = process.env,
): Promise<WorkerStores> {
  const memoryStores = (store: StorePort): WorkerStores => {
    const companies = new MemoryCompanyStore();
    return {
      store,
      companies,
      opportunities: new MemoryOpportunityStore(companies, store.workspace.id),
      icpStore: new MemoryIcpStore(),
      offerCatalog: new MemoryOfferCatalogStore(),
      sandboxStore: new MemoryCommunicationSandboxStore(),
      channels: new SupervisedChannels(new MemoryChannelsStore()),
      backend: "memory",
    };
  };
  if (env.BGO_PERSISTENCE === "memory" || !env.DATABASE_URL) {
    if (env.BGO_PERSISTENCE !== "memory" && !env.DATABASE_URL) {
      console.warn("[bgo-worker] DATABASE_URL ausente — stores em memória (voláteis). Para persistência: pglite:up + DATABASE_URL.");
    }
    return memoryStores(new Store());
  }
  try {
    const { PrismaStore, disconnectPrisma } = await import("@bgo/db");
    const prismaStore = new PrismaStore();
    await prismaStore.init();
    const {
      PrismaCompanyStore,
      PrismaOpportunityStore,
      PrismaIcpStore,
      PrismaOfferCatalogStore,
      PrismaCommunicationSandboxStore,
      PrismaChannelsStore,
    } = await import("@bgo/db");
    const wsId = prismaStore.workspace.id;
    console.log(`[bgo-worker] Stores persistentes via ${env.DATABASE_URL.replace(/:[^:@/]+@/, ":***@")}`);
    return {
      store: prismaStore,
      companies: new PrismaCompanyStore(prismaStore.prisma, wsId),
      opportunities: new PrismaOpportunityStore(prismaStore.prisma, wsId),
      icpStore: new PrismaIcpStore(prismaStore.prisma),
      offerCatalog: new PrismaOfferCatalogStore(prismaStore.prisma),
      sandboxStore: new PrismaCommunicationSandboxStore(prismaStore.prisma),
      channels: new SupervisedChannels(new PrismaChannelsStore(prismaStore.prisma)),
      backend: "postgres",
      disconnect: disconnectPrisma,
    };
  } catch (e) {
    console.warn(`[bgo-worker] persistência indisponível (${(e as Error).message}) — caindo para memória`);
    return memoryStores(new Store());
  }
}

/** Compat: resolve só o StorePort (uso em testes legados). */
export async function resolveStoreFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ store: StorePort; backend: StoreBackend; disconnect?: () => Promise<void> }> {
  const all = await resolveWorkerStores(env);
  return { store: all.store, backend: all.backend, ...(all.disconnect ? { disconnect: all.disconnect } : {}) };
}

/**
 * Cria worker com backend de fila escolhido e stores injetados (NEXUS N10).
 * Registra os tipos reais de missão (demo-flow, opportunity-mission,
 * scout-import, agent-task, noop) — nunca só demo-flow/noop.
 * Com BullMQ, inicia o heartbeat (N11) para /api/ops/health.
 */
export async function createWorker(
  store: StorePort,
  opts: {
    redisUrl?: string | null;
    companies?: CompanyStorePort;
    opportunities?: OpportunityStorePort;
    icpStore?: IcpStorePort;
    offerCatalog?: OfferCatalogStorePort;
    sandboxStore?: CommunicationSandboxStorePort;
    /** ABS07-T06(c): canais supervisionados (default: memória, via resolveMissionJobDeps). */
    channels?: SupervisedChannels;
    storeBackend?: StoreBackend;
  } = {},
): Promise<{ queue: LocalQueue | PersistentQueue; backend: QueueBackend }> {
  const redisUrl = opts.redisUrl !== undefined ? opts.redisUrl : await resolveRedisUrl();
  if (redisUrl) {
    const queue = new PersistentQueue(redisUrl);
    registerMissionHandlers(queue, {
      store,
      ...(opts.companies ? { companies: opts.companies } : {}),
      ...(opts.opportunities ? { opportunities: opts.opportunities } : {}),
      ...(opts.icpStore ? { icpStore: opts.icpStore } : {}),
      ...(opts.offerCatalog ? { offerCatalog: opts.offerCatalog } : {}),
      ...(opts.sandboxStore ? { sandboxStore: opts.sandboxStore } : {}),
      ...(opts.channels ? { channels: opts.channels } : {}),
    });
    queue.startWorker(2);
    queue.startHeartbeat(opts.storeBackend ?? "memory");
    console.log(`[bgo-worker] BullMQ ativo via ${redisUrl.replace(/\/\/.*@/, "//***@")} — fila persistente, handlers reais, heartbeat ligado`);
    return { queue, backend: "bullmq" };
  }
  const queue = new LocalQueue();
  registerMissionHandlers(queue, {
    store,
    ...(opts.companies ? { companies: opts.companies } : {}),
    ...(opts.opportunities ? { opportunities: opts.opportunities } : {}),
    ...(opts.icpStore ? { icpStore: opts.icpStore } : {}),
    ...(opts.offerCatalog ? { offerCatalog: opts.offerCatalog } : {}),
    ...(opts.sandboxStore ? { sandboxStore: opts.sandboxStore } : {}),
    ...(opts.channels ? { channels: opts.channels } : {}),
  });
  console.log("[bgo-worker] LocalQueue (memória) — handlers reais registrados, sem persistência entre restarts");
  return { queue, backend: "local" };
}

/**
 * Cria a fila de cadência BullMQ (`bgo-cadence`) com o handler de follow-up
 * (Onda 19). Sem Redis retorna null (o agendamento na API responde 503
 * honesto). O consumidor é SEPARADO da fila de missões para isolar o
 * tráfego de cadência; ambos compartilham o mesmo Redis.
 */
export async function createCadenceQueue(
  store: StorePort,
  opts: {
    redisUrl?: string | null;
    cadenceStore?: import("@bgo/commercial").CadenceStorePort;
    timelineStore?: import("@bgo/commercial").TimelineStorePort;
    consentStore?: import("@bgo/commercial").ConsentStorePort;
    isLeadSuppressed?: (leadId: string) => Promise<boolean>;
  } = {},
): Promise<{ queue: PersistentQueue } | null> {
  const redisUrl = opts.redisUrl !== undefined ? opts.redisUrl : await resolveRedisUrl();
  if (!redisUrl) return null;
  const {
    MemoryCadenceStore,
    MemoryTimelineStore,
    MemoryConsentStore,
  } = await import("@bgo/commercial");
  const queue = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
  registerCadenceHandlers(queue, {
    cadenceStore: opts.cadenceStore ?? new MemoryCadenceStore(),
    timelineStore: opts.timelineStore ?? new MemoryTimelineStore(),
    consentStore: opts.consentStore ?? new MemoryConsentStore(),
    isLeadSuppressed:
      opts.isLeadSuppressed ??
      (async (leadId: string) => {
        const lead = await store.getLead(leadId).catch(() => undefined);
        return lead?.suppressedAt !== undefined;
      }),
    workspaceId: store.workspace.id,
  });
  queue.startWorker(2);
  console.log(`[bgo-worker] fila de cadência BullMQ ativa (${CADENCE_QUEUE_NAME}) via ${redisUrl.replace(/\/\/.*@/, "//***@")}`);
  return { queue };
}

/** Adapta uma fila ao contrato MissionQueuePort consumido pela API (N10). */
export function queuePort(queue: LocalQueue | PersistentQueue): MissionQueuePort {
  return toMissionQueuePort(queue);
}

/**
 * NEXUS N12 (D-N12-01): decide se o processo atual foi iniciado PELO worker.
 * Testável isoladamente: o import dinâmico de @bgo/worker feito pela API (N10)
 * carrega este módulo dentro do processo da API, e o entrypoint NÃO pode
 * disparar lá (antes o guarda `endsWith("index.cjs")` casava o bundle da API
 * e bootava um segundo consumidor + heartbeat dentro da API).
 */
export function isWorkerEntrypoint(entry: string | undefined): boolean {
  if (!entry) return false;
  return /(^|[/\\])worker[/\\](dist[/\\]index\.(cjs|js)|src[/\\]index\.ts)$/.test(entry);
}

// Entrypoint standalone: roda SÓ quando o processo foi iniciado PELO worker.
const entry = process.argv[1] ?? "";
const isMain = isWorkerEntrypoint(entry);
if (isMain) {
  void (async () => {
    const stores = await resolveWorkerStores();
    // Onda 19 (ABS03): a URL do Redis é resolvida UMA vez e compartilhada
    // entre a fila de missões e a fila de cadência (mesmo Redis).
    const redisUrl = await resolveRedisUrl();
    // ABS06-T02 — filas dedicadas BullMQ (bgo-jobs + bgo-import + bgo-ia +
    // bgo-outreach) com workers dedicados; sem Redis, cai para LocalQueue.
    let queue: LocalQueue | PersistentQueue | DedicatedQueueSet;
    let backend: QueueBackend;
    if (redisUrl) {
      const set = new DedicatedQueueSet(redisUrl);
      set.startWorkers(
        {
          store: stores.store,
          companies: stores.companies,
          opportunities: stores.opportunities,
          icpStore: stores.icpStore,
          offerCatalog: stores.offerCatalog,
          sandboxStore: stores.sandboxStore,
          channels: stores.channels,
        },
        stores.backend,
      );
      queue = set;
      backend = "bullmq";
    } else {
      const created = await createWorker(stores.store, {
        redisUrl,
        companies: stores.companies,
        opportunities: stores.opportunities,
        icpStore: stores.icpStore,
        offerCatalog: stores.offerCatalog,
        sandboxStore: stores.sandboxStore,
        channels: stores.channels,
        storeBackend: stores.backend,
      });
      queue = created.queue;
      backend = created.backend;
    }
    console.log(`[bgo-worker] store=${stores.backend} queue=${backend} — modo mock, sem envios externos`);
    // Onda 19 (ABS03): fila de cadência (consumidor separado, mesmo Redis).
    // Sem Redis (backend local) a cadência não agenda — a API responde 503.
    // Com Postgres, o handler lê cadência/timeline/consentimento das tabelas
    // (um restart não pode perder o estado que o job vai revalidar).
    let cadenceQueue: PersistentQueue | undefined;
    if (backend === "bullmq" && redisUrl) {
      const cadenceOpts: { redisUrl: string } & Parameters<typeof createCadenceQueue>[1] = { redisUrl };
      if (stores.backend === "postgres") {
        const { PrismaCadenceStore, PrismaTimelineStore, PrismaConsentStore } = await import("@bgo/db");
        const prisma = (stores.store as unknown as { prisma: import("@prisma/client").PrismaClient }).prisma;
        cadenceOpts.cadenceStore = new PrismaCadenceStore(prisma, stores.store.workspace.id);
        cadenceOpts.timelineStore = new PrismaTimelineStore(prisma);
        cadenceOpts.consentStore = new PrismaConsentStore(prisma);
      }
      const created = await createCadenceQueue(stores.store, cadenceOpts);
      cadenceQueue = created?.queue;
    }
    if (backend === "local") {
      const local = queue as LocalQueue;
      setInterval(() => {
        void local.tick();
      }, 500);
    }

    // Shutdown gracioso: fecha worker/fila e desconecta Prisma.
    const shutdown = async (signal: string) => {
      console.log(`[bgo-worker] ${signal} — encerrando graciosamente`);
      await (queue as PersistentQueue).close?.().catch(() => undefined);
      await cadenceQueue?.close().catch(() => undefined);
      await stores.disconnect?.().catch(() => undefined);
      process.exit(0);
    };
    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));

    setInterval(() => undefined, 60_000); // manter processo vivo (bullmq consome internamente)
  })();
}
