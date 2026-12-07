import {
  resolveWorkerPoolConfig,
  type DedicatedQueueName,
  type MissionJobType,
  type MissionQueuePort,
  type QueueCounts,
  type QueueCountsByQueue,
  type WorkerHeartbeat,
  type WorkerPoolConfig,
} from "@bgo/commercial";
import { PersistentQueue } from "./persistent-queue";
import { registerMissionHandlers, type MissionJobDeps } from "./mission-jobs";

/**
 * ABS06-T02 — Filas dedicadas BullMQ (fecha a pendência da Onda 27).
 *
 * Antes desta onda só existiam `bgo-jobs` (todos os tipos de missão) e
 * `bgo-cadence`; o dashboard mostrava `ia`/`outreach` com zeros honestos e
 * `import` com as contagens de TODOS os jobs (atribuição errada). Agora cada
 * tipo de missão tem sua fila BullMQ no Redis real, com worker dedicado e
 * concorrência configurável (env BGO_WORKER_*_CONCURRENCY):
 *
 * - `bgo-jobs` (mission): demo-flow, opportunity-mission, noop
 * - `bgo-import` (import): scout-import — concorrência padrão 2
 * - `bgo-ia` (ia): agent-task — concorrência padrão 4
 * - `bgo-outreach` (outreach): outreach-dispatch (dry-run only) — concorrência 1
 *
 * A fila de cadência (`bgo-cadence`) continua separada (createCadenceQueue).
 * `DedicatedQueueSet` é ao mesmo tempo produtor (API) e consumidor (worker):
 * a API instancia sem workers; o worker chama `startWorkers(deps)`.
 * O heartbeat `bgo:worker:heartbeat` é agregado (soma dos 4 workers) e
 * escrito por um único timer — sem disputa entre filas pela mesma chave.
 */

export type DedicatedQueueKey = DedicatedQueueName | "mission";

export const DEDICATED_QUEUE_NAMES: Record<DedicatedQueueKey, string> = {
  mission: "bgo-jobs",
  import: "bgo-import",
  ia: "bgo-ia",
  outreach: "bgo-outreach",
} as const;

export const QUEUE_ROUTING: Record<MissionJobType, DedicatedQueueKey> = {
  "demo-flow": "mission",
  "opportunity-mission": "mission",
  noop: "mission",
  "scout-import": "import",
  "agent-task": "ia",
  "outreach-dispatch": "outreach",
} as const;

const QUEUE_TYPES: Record<DedicatedQueueKey, MissionJobType[]> = {
  mission: ["demo-flow", "opportunity-mission", "noop"],
  import: ["scout-import"],
  ia: ["agent-task"],
  outreach: ["outreach-dispatch"],
};

const QUEUE_KEYS: DedicatedQueueKey[] = ["mission", "import", "ia", "outreach"];

export class DedicatedQueueSet implements MissionQueuePort {
  readonly backend = "bullmq" as const;
  readonly queues: Record<DedicatedQueueKey, PersistentQueue>;
  private readonly config: WorkerPoolConfig;
  private readonly redisUrl: string;
  private heartbeatTimer: NodeJS.Timeout | undefined;
  /** ABS06-T05: true após close() — impede novos ticks; escrita em voo. */
  private heartbeatClosed = false;
  private heartbeatWrite: Promise<void> | undefined;
  private startedAt = Date.now();

  constructor(redisUrl: string, config: WorkerPoolConfig = resolveWorkerPoolConfig(process.env as Record<string, string | undefined>)) {
    this.redisUrl = redisUrl;
    this.config = config;
    this.queues = {
      mission: new PersistentQueue(redisUrl, DEDICATED_QUEUE_NAMES.mission),
      import: new PersistentQueue(redisUrl, DEDICATED_QUEUE_NAMES.import),
      ia: new PersistentQueue(redisUrl, DEDICATED_QUEUE_NAMES.ia),
      outreach: new PersistentQueue(redisUrl, DEDICATED_QUEUE_NAMES.outreach),
    };
  }

  /** Roteia o tipo para sua fila dedicada (produtor — lado da API). */
  queueFor(type: MissionJobType): PersistentQueue {
    return this.queues[QUEUE_ROUTING[type]];
  }

  async enqueue(
    type: MissionJobType,
    payload: unknown,
    opts: { idempotencyKey?: string; maxAttempts?: number; delayMs?: number; correlationId?: string } = {},
  ): Promise<{ id: string; deduplicated: boolean }> {
    return this.queueFor(type).enqueue(type, payload, opts);
  }

  /** Agregado das 4 filas (compatível com /api/queue/status). */
  async counts(): Promise<QueueCounts> {
    const byQueue = await this.countsByQueue();
    const main: Record<string, number | undefined> = {};
    const dlq: Record<string, number | undefined> = {};
    for (const c of Object.values(byQueue)) {
      for (const [k, v] of Object.entries(c.main)) main[k] = (main[k] ?? 0) + (v ?? 0);
      for (const [k, v] of Object.entries(c.dlq)) dlq[k] = (dlq[k] ?? 0) + (v ?? 0);
    }
    return { main, dlq };
  }

  async countsByQueue(): Promise<QueueCountsByQueue> {
    const out: QueueCountsByQueue = {};
    for (const key of QUEUE_KEYS) out[key] = await this.queues[key].counts();
    return out;
  }

  async readHeartbeat(): Promise<WorkerHeartbeat | null> {
    return this.queues.mission.readHeartbeat();
  }

  /** Concorrência efetiva de cada fila dedicada (config resolvida). */
  concurrencyFor(key: DedicatedQueueKey): number {
    if (key === "mission") return 2;
    return this.config.queues[key].concurrency;
  }

  /**
   * Consumidor (lado do worker): registra só os tipos de cada fila e sobe
   * um worker BullMQ dedicado por fila, com a concorrência configurada.
   * O heartbeat agregado é escrito por um único timer (5 s, TTL 30 s).
   */
  startWorkers(deps: MissionJobDeps, storeBackend: string = "memory"): void {
    for (const key of QUEUE_KEYS) {
      const q = this.queues[key];
      registerMissionHandlers(q, deps, QUEUE_TYPES[key]);
      q.startWorker(this.concurrencyFor(key));
    }
    this.startAggregatedHeartbeat(storeBackend);
    console.log(
      `[bgo-worker] filas dedicadas ativas via ${this.redisUrl.replace(/\/\/.*@/, "//***@")} — ` +
        QUEUE_KEYS.map((k) => `${DEDICATED_QUEUE_NAMES[k]}(conc=${this.concurrencyFor(k)})`).join(" "),
    );
  }

  private startAggregatedHeartbeat(store: string): void {
    this.heartbeatClosed = false;
    const write = async (): Promise<void> => {
      let processed = 0;
      let failed = 0;
      for (const key of QUEUE_KEYS) {
        const s = this.queues[key].stats();
        processed += s.processed;
        failed += s.failed;
      }
      await this.queues.mission
        .writeHeartbeat(store, { processed, failed, uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000) })
        .catch(() => undefined);
    };
    const tick = (): void => {
      // ABS06-T05: não inicia escrita após close(); rastreia a escrita em
      // voo para close() aguardá-la antes de fechar as filas.
      if (this.heartbeatClosed) return;
      this.heartbeatWrite = write();
      void this.heartbeatWrite.catch(() => undefined);
    };
    tick();
    this.heartbeatTimer = setInterval(tick, 5000);
  }

  async close(): Promise<void> {
    this.heartbeatClosed = true;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = undefined;
    await this.heartbeatWrite?.catch(() => undefined);
    for (const key of QUEUE_KEYS) await this.queues[key].close();
  }
}

export function createDedicatedQueueSet(
  redisUrl: string,
  config?: WorkerPoolConfig,
): DedicatedQueueSet {
  return new DedicatedQueueSet(redisUrl, config);
}
