import { buildApp } from "./app";
import { Store, type StorePort } from "@bgo/commercial";

const port = Number(process.env.BGO_API_PORT ?? 4181);
const host = process.env.BGO_API_HOST ?? "127.0.0.1";
const devAuth = process.env.BGO_DEV_AUTH === "1";

async function main() {
  const startedAt = Date.now();
  let store: StorePort;
  let persistence: "memory" | "postgres" = "memory";
  let companies: import("@bgo/commercial").CompanyStorePort | undefined;
  let costStore: import("@bgo/commercial").CostStorePort | undefined;
  let opportunities: import("@bgo/commercial").OpportunityStorePort | undefined;
  let icpStore: import("@bgo/commercial").IcpStorePort | undefined;
  let sandboxStore: import("@bgo/commercial").CommunicationSandboxStorePort | undefined;
  let offerCatalog: import("@bgo/commercial").OfferCatalogStorePort | undefined;
  let memoryStore: import("@bgo/commercial").OpportunityMemoryStorePort | undefined;
  let cadenceStore: import("@bgo/commercial").CadenceStorePort | undefined;
  let timelineStore: import("@bgo/commercial").TimelineStorePort | undefined;
  let consentStore: import("@bgo/commercial").ConsentStorePort | undefined;
  let retentionStore: import("@bgo/commercial").RetentionStorePort | undefined;
  let purgeStore: import("@bgo/commercial").PurgeStorePort | undefined;
  let embeddingCache: import("@bgo/ai").EmbeddingCacheStore | undefined;
  let workspaceConfigStore: import("@bgo/commercial").WorkspaceConfigStorePort | undefined;
  /** ABS07-T06(c) — canais supervisionados dry-run (default: memória, via buildApp). */
  let channelsStore: import("@bgo/commercial").ChannelsStorePort | undefined;
  const envBudget = {
    ...(process.env.BGO_BUDGET_DAILY_UNITS ? { dailyUnits: Number(process.env.BGO_BUDGET_DAILY_UNITS) } : {}),
    ...(process.env.BGO_BUDGET_MONTHLY_UNITS ? { monthlyUnits: Number(process.env.BGO_BUDGET_MONTHLY_UNITS) } : {}),
  };

  if (process.env.BGO_PERSISTENCE !== "memory") {
    try {
      const { PrismaStore } = await import("@bgo/db/store");
      let handle: { dataDir: string } | undefined;
      if (!process.env.DATABASE_URL) {
        // modo embutido: API é dona do PGlite (dataDir trancado por processo)
        const { startPglite, databaseUrlFor } = await import("@bgo/db");
        handle = await startPglite();
        process.env.DATABASE_URL = databaseUrlFor();
      }
      const prismaStore = new PrismaStore();
      await prismaStore.init();
      store = prismaStore;
      persistence = "postgres";
      const {
        PrismaCompanyStore,
        PrismaCostStore,
        PrismaOpportunityStore,
        PrismaIcpStore,
        PrismaCommunicationSandboxStore,
        PrismaOfferCatalogStore,
        PrismaOpportunityMemoryStore,
        PrismaCadenceStore,
        PrismaTimelineStore,
        PrismaConsentStore,
        PrismaRetentionStore,
        PrismaPurgeStore,
        PrismaWorkspaceConfigStore,
        PrismaChannelsStore,
        PrismaEmbeddingCache,
      } = await import("@bgo/db");
      const wsId = prismaStore.workspace.id;
      companies = new PrismaCompanyStore(prismaStore.prisma, wsId);
      costStore = new PrismaCostStore(prismaStore.prisma, wsId);
      opportunities = new PrismaOpportunityStore(prismaStore.prisma, wsId);
      icpStore = new PrismaIcpStore(prismaStore.prisma);
      sandboxStore = new PrismaCommunicationSandboxStore(prismaStore.prisma);
      offerCatalog = new PrismaOfferCatalogStore(prismaStore.prisma);
      // Onda 28 (ABS02): memória comercial persistida na mesma base.
      memoryStore = new PrismaOpportunityMemoryStore(prismaStore.prisma, wsId);
      // Ondas 19/20 (ABS03): cadência, timeline, consentimento, retenção,
      // purge e embeddings persistidos na mesma base.
      cadenceStore = new PrismaCadenceStore(prismaStore.prisma, wsId);
      timelineStore = new PrismaTimelineStore(prismaStore.prisma);
      consentStore = new PrismaConsentStore(prismaStore.prisma);
      retentionStore = new PrismaRetentionStore(prismaStore.prisma, wsId);
      purgeStore = new PrismaPurgeStore(prismaStore.prisma);
      // Onda 22 (ABS04): config por workspace persistida na mesma base.
      workspaceConfigStore = new PrismaWorkspaceConfigStore(prismaStore.prisma, wsId);
      // ABS07-T06(c): dry-runs/aprovações/supressões dos canais supervisionados
      // persistidos na mesma base — API e worker passam a enxergar o mesmo estado.
      channelsStore = new PrismaChannelsStore(prismaStore.prisma);
      embeddingCache = new PrismaEmbeddingCache(prismaStore.prisma);
      console.log(`[bgo-api] persistência PostgreSQL via ${process.env.DATABASE_URL?.replace(/:[^:@/]+@/, ":***@")} ${handle ? `(PGlite ${handle.dataDir})` : "(servidor externo)"}`);
    } catch (e) {
      console.warn(`[bgo-api] persistência indisponível (${(e as Error).message}) — caindo para memória (volátil)`);
      store = new Store();
    }
  } else {
    store = new Store();
  }

  // NEXUS N10 — fila de missões (produtor BullMQ). Import dinâmico de
  // @bgo/worker: o chunk do worker só carrega quando há Redis configurado;
  // sem Redis a API segue sem fila e /api/missions/enqueue responde 503.
  // Topologia: o WORKER é dono do Redis embutido (BGO_REDIS_EMBEDDED=1); a
  // API conecta no mesmo Redis via BGO_REDIS_URL (nunca dois embutidos —
  // o segundo falharia no bind 6387 e cairia para 503, com aviso em log).
  let queue: import("@bgo/commercial").MissionQueuePort | undefined;
  let queueProducer: { close(): Promise<void> } | undefined;
  let cadenceQueue: import("@bgo/commercial").CadenceQueuePort | undefined;
  let cadenceQueueProducer: { close(): Promise<void> } | undefined;
  // ABS05-T05: rate limiting centralizado — mesmo Redis da fila (6387).
  let rateLimitBackend: import("@bgo/commercial").RateLimitBackend | undefined;
  if (process.env.BGO_REDIS_URL || process.env.BGO_REDIS_EMBEDDED === "1") {
    try {
      const worker = await import("@bgo/worker");
      const redisUrl = await worker.resolveRedisUrl();
      if (redisUrl) {
        // ABS06-T02 — produtor das filas dedicadas (bgo-jobs + bgo-import +
        // bgo-ia + bgo-outreach); o enfileiramento roteia por tipo e o
        // worker consome as mesmas filas no mesmo Redis (estado compartilhado).
        const set = new worker.DedicatedQueueSet(redisUrl);
        queueProducer = set;
        queue = set;
        console.log(`[bgo-api] filas dedicadas ativas (bullmq via ${redisUrl.replace(/\/\/.*@/, "//***@")})`);
        // ABS05-T05: backend Redis do limiter central (mesmo host/porta).
        const { RedisRateLimitBackend } = await import("@bgo/commercial");
        const u = new URL(redisUrl);
        rateLimitBackend = new RedisRateLimitBackend({ host: u.hostname || "127.0.0.1", port: Number(u.port) || 6379 });
        console.log(`[bgo-api] rate-limit centralizado em redis ${u.hostname || "127.0.0.1"}:${Number(u.port) || 6379}`);
        // Onda 19 (ABS03): produtor da fila de cadência (mesmo Redis, fila
        // separada `bgo-cadence`); o consumidor vive no processo do worker.
        const cq = new worker.PersistentQueue(redisUrl, worker.CADENCE_QUEUE_NAME);
        cadenceQueueProducer = cq;
        cadenceQueue = worker.toCadenceQueuePort(cq);
        console.log(`[bgo-api] fila de cadência ativa (bullmq ${worker.CADENCE_QUEUE_NAME})`);
      }
    } catch (e) {
      console.warn(`[bgo-api] fila de missões indisponível (${(e as Error).message}) — /api/missions/enqueue responderá 503`);
    }
  }
  // ASCENSION S13 (O-N12-01): o handler antigo só fechava a fila — o
  // servidor Fastify continuava escutando e o processo ignorava SIGTERM
  // (só morria com SIGKILL). Agora o shutdown fecha fila + servidor e
  // sai; sem fila, o comportamento padrão do Node já encerraria, mas o
  // handler único garante o mesmo caminho nos dois casos.
  // (o `= undefined` explícito é exigido pelo prefer-const: sem
  // inicializador, a única atribuição abaixo seria tratada como "nunca
  // reatribuída".)
  let apiApp: { close(): Promise<void> } | undefined = undefined;
  let shuttingDown = false;
  const shutdownGracefully = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[bgo-api] ${signal} — encerrando graciosamente`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();
    await queueProducer?.close().catch(() => undefined);
    await cadenceQueueProducer?.close().catch(() => undefined);
    await rateLimitBackend?.close?.().catch(() => undefined);
    await apiApp?.close().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdownGracefully("SIGINT"));
  process.on("SIGTERM", () => void shutdownGracefully("SIGTERM"));

  const app = buildApp({
    store,
    devAuth,
    persistence,
    ...(companies ? { companies } : {}),
    ...(costStore ? { costStore } : {}),
    ...(opportunities ? { opportunities } : {}),
    ...(icpStore ? { icpStore } : {}),
    ...(sandboxStore ? { sandboxStore } : {}),
    ...(offerCatalog ? { offerCatalog } : {}),
    ...(memoryStore ? { memoryStore } : {}),
    ...(cadenceStore ? { cadenceStore } : {}),
    ...(timelineStore ? { timelineStore } : {}),
    ...(consentStore ? { consentStore } : {}),
    ...(retentionStore ? { retentionStore } : {}),
    ...(purgeStore ? { purgeStore } : {}),
    ...(workspaceConfigStore ? { workspaceConfigStore } : {}),
    ...(channelsStore ? { channelsStore } : {}),
    ...(embeddingCache ? { embeddingCache } : {}),
    ...(cadenceQueue ? { cadenceQueue } : {}),
    ...(rateLimitBackend ? { rateLimitBackend } : {}),
    costLimits: envBudget,
    ...(queue ? { queue } : {}),
    startedAt,
  });
  await app.listen({ port, host });
  apiApp = app;
  console.log(
    `[bgo-api] ${persistence === "postgres" ? "postgres" : "MOCK/memória"} em http://${host}:${port}` +
      (devAuth ? " — DEV-AUTH ATIVO (apenas desenvolvimento)" : " — auth real obrigatória"),
  );
  // GENESIS G02: honestidade de estado no login em memória — sem
  // BGO_SEED_OWNER_PASSWORD o seed não tem senha válida e o login falha.
  if (persistence === "memory" && !process.env.BGO_SEED_OWNER_PASSWORD) {
    console.log(
      "[bgo-api] modo memória sem BGO_SEED_OWNER_PASSWORD: login local desabilitado (fail-closed). " +
        "Defina BGO_SEED_OWNER_PASSWORD para habilitar o login de owner@bgo.local / approver@bgo.local.",
    );
  }
}

void main();
