import { describe, expect, it, afterAll } from "vitest";
import net from "node:net";
import { randomUUID } from "node:crypto";
import {
  CentralRateLimiter,
  RedisRateLimitBackend,
  MemoryCompanyStore,
  MemoryChannelsStore,
  Store,
  SupervisedChannels,
  envelopeJobIdentity,
  resolveWorkerPoolConfig,
  validateWorkerPoolConfig,
  type MissionJobType,
} from "@bgo/commercial";
import {
  DedicatedQueueSet,
  QUEUE_ROUTING,
  DEDICATED_QUEUE_NAMES,
  type DedicatedQueueKey,
} from "@bgo/worker";

/**
 * ABS06-T02 — filas dedicadas BullMQ sobre o Redis REAL (127.0.0.1:6387).
 * Padrão ABS05: pula quando o Redis real não está acessível; nada aqui usa
 * redis-memory-server nem modo memória entre processos.
 */

const REDIS_URL = "redis://127.0.0.1:6387";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function redisReachable(): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port: 6387 });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 1000);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

const REDIS_UP = await redisReachable();
const RUN = `abs06-t02-${Date.now()}-${randomUUID().slice(0, 8)}`;

async function waitFor(cond: () => Promise<boolean>, timeoutMs = 20000, stepMs = 250): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await cond().catch(() => false)) return true;
    await sleep(stepMs);
  }
  return false;
}

const SCOUT_CSV = [
  "cnpj,razao_social,cnae,porte,situacao,municipio,uf",
  "11222333000181,Empresa Alfa LTDA,62.01-5-01,DEMAIS,ATIVA,Sao Paulo,SP",
  "11444777000161,Empresa Beta LTDA,62.01-5-01,ME,ATIVA,Ribeirao Preto,SP",
].join("\n");

describe("ABS06-T02 — roteamento e configuração (sem Redis)", () => {
  it("cada tipo de missão roteia para exatamente uma fila dedicada", () => {
    expect(QUEUE_ROUTING).toEqual({
      "demo-flow": "mission",
      "opportunity-mission": "mission",
      noop: "mission",
      "scout-import": "import",
      "agent-task": "ia",
      "outreach-dispatch": "outreach",
    });
    expect(DEDICATED_QUEUE_NAMES).toEqual({
      mission: "bgo-jobs",
      import: "bgo-import",
      ia: "bgo-ia",
      outreach: "bgo-outreach",
    });
  });

  it("concorrência configurável por env, com defaults 2/4/1 e validação 1..32", () => {
    const def = resolveWorkerPoolConfig({});
    expect(def.queues).toEqual({ import: { concurrency: 2 }, ia: { concurrency: 4 }, outreach: { concurrency: 1 } });
    const custom = resolveWorkerPoolConfig({
      BGO_WORKER_IMPORT_CONCURRENCY: "3",
      BGO_WORKER_IA_CONCURRENCY: "8",
      BGO_WORKER_OUTREACH_CONCURRENCY: "2",
    });
    expect(custom.queues).toEqual({ import: { concurrency: 3 }, ia: { concurrency: 8 }, outreach: { concurrency: 2 } });
    expect(validateWorkerPoolConfig(custom)).toEqual([]);
    expect(validateWorkerPoolConfig({ queues: { import: { concurrency: 0 }, ia: { concurrency: 4 }, outreach: { concurrency: 1 } } })).toHaveLength(1);
  });
});

describe.skipIf(!REDIS_UP)("ABS06-T02 — filas dedicadas sobre Redis real 6387", () => {
  const sets: DedicatedQueueSet[] = [];
  afterAll(async () => {
    for (const s of sets.splice(0)) await s.close().catch(() => undefined);
  });

  it("enfileirar cada tipo incrementa a contagem SÓ da sua fila dedicada", async () => {
    const producer = new DedicatedQueueSet(REDIS_URL);
    sets.push(producer);
    const store = new Store();
    const wsId = store.workspace.id;
    const ident = (correlationId: string) => ({ userId: "user:abs06-t02", workspaceId: wsId, correlationId });
    const payloads: Record<MissionJobType, Record<string, unknown>> = {
      "demo-flow": { correlationId: `${RUN}-demo` },
      "opportunity-mission": { opportunityId: "opp-inexistente", requester: "user:abs06-t02", correlationId: `${RUN}-opp` },
      "scout-import": { csv: SCOUT_CSV, fonte: "abs06-t02", correlationId: `${RUN}-import` },
      "agent-task": { agentId: "scout", input: { query: "teste abs06" }, correlationId: `${RUN}-ia` },
      "outreach-dispatch": { channel: "email", approvalId: "appr-inexistente", from: "a@bgo.local", to: "x@exemplo.com", subject: "s", textBody: "b", correlationId: `${RUN}-out` },
      noop: { correlationId: `${RUN}-noop` },
    };
    const before = await producer.countsByQueue();
    for (const [type, payload] of Object.entries(payloads) as [MissionJobType, Record<string, unknown>][]) {
      const correlationId = payload.correlationId as string;
      await producer.enqueue(type, envelopeJobIdentity(payload, ident(correlationId)), {
        idempotencyKey: `${RUN}:${type}`,
        correlationId,
        maxAttempts: 1,
      });
    }
    const after = await producer.countsByQueue();
    const delta = (q: DedicatedQueueKey, field: "waiting" | "delayed") =>
      (after[q]?.main[field] ?? 0) - (before[q]?.main[field] ?? 0);
    // mission recebe demo-flow + opportunity-mission + noop = 3
    expect(delta("mission", "waiting")).toBe(3);
    expect(delta("import", "waiting")).toBe(1);
    expect(delta("ia", "waiting")).toBe(1);
    expect(delta("outreach", "waiting")).toBe(1);
    // Drena os 6 jobs com um consumidor (evita lixo waiting no Redis real).
    // Mesmo store → mesma identidade de workspace, jobs válidos completam.
    const consumer = new DedicatedQueueSet(REDIS_URL);
    sets.push(consumer);
    consumer.startWorkers({ store }, "memory");
    const drained = await waitFor(async () => {
      const c = await consumer.countsByQueue();
      const waiting = (["mission", "import", "ia", "outreach"] as DedicatedQueueKey[]).reduce(
        (acc, k) => acc + (c[k]?.main.waiting ?? 0) + (c[k]?.main.active ?? 0),
        0,
      );
      return waiting === 0;
    });
    expect(drained).toBe(true);
    // Fecha o consumidor aqui: o próximo teste precisa de "nenhum worker rodando".
    await consumer.close();
    sets.splice(sets.indexOf(consumer), 1);
  });

  it("jobs sobrevivem a restart do worker e são consumidos por outra instância (API↔worker, só Redis)", async () => {
    const store = new Store();
    const wsId = store.workspace.id;
    const companies = new MemoryCompanyStore();
    const channelsStore = new MemoryChannelsStore();
    const channels = new SupervisedChannels(channelsStore);
    const approval = await channels.requestApproval({
      workspaceId: wsId,
      channel: "email",
      recipient: "dest@exemplo.com",
      preview: "preview abs06-t02",
      templateKey: "tpl-abs06",
      templateVersion: 1,
      claimKeys: [],
      requestedBy: "user:abs06-t02",
    });
    await channels.decideApproval({ workspaceId: wsId, approvalId: approval.id, decision: "approved", decidedBy: "user:abs06-t02" });

    // Produtor (papel da API): enfileira SEM nenhum worker rodando.
    const producer = new DedicatedQueueSet(REDIS_URL);
    sets.push(producer);
    const cidImport = `${RUN}-restart-import`;
    const cidIa = `${RUN}-restart-ia`;
    const cidOut = `${RUN}-restart-out`;
    const ident = (cid: string) => ({ userId: "user:abs06-t02", workspaceId: wsId, correlationId: cid });
    await producer.enqueue("scout-import", envelopeJobIdentity({ csv: SCOUT_CSV, fonte: "abs06-t02-restart", correlationId: cidImport }, ident(cidImport)), { idempotencyKey: `${RUN}:restart-import`, correlationId: cidImport });
    await producer.enqueue("agent-task", envelopeJobIdentity({ agentId: "scout", input: { query: "restart abs06" }, correlationId: cidIa }, ident(cidIa)), { idempotencyKey: `${RUN}:restart-ia`, correlationId: cidIa });
    await producer.enqueue(
      "outreach-dispatch",
      envelopeJobIdentity(
        { channel: "email", approvalId: approval.id, from: "remetente@bgo.local", to: "dest@exemplo.com", subject: "abs06", textBody: "corpo", requestedBy: "user:abs06-t02", correlationId: cidOut },
        ident(cidOut),
      ),
      { idempotencyKey: `${RUN}:restart-out`, correlationId: cidOut },
    );
    const waiting = await producer.countsByQueue();
    expect(waiting.import?.main.waiting).toBeGreaterThanOrEqual(1);
    expect(waiting.ia?.main.waiting).toBeGreaterThanOrEqual(1);
    expect(waiting.outreach?.main.waiting).toBeGreaterThanOrEqual(1);
    // "Restart": fecha o produtor e sobe um consumidor NOVO (outra instância).
    await producer.close();
    sets.splice(sets.indexOf(producer), 1);
    const consumer = new DedicatedQueueSet(REDIS_URL);
    sets.push(consumer);
    consumer.startWorkers({ store, companies, channels }, "memory");
    const processed = await waitFor(async () => {
      const batches = await companies.listImportBatches();
      const dryRuns = await channelsStore.listDryRuns(wsId);
      const counts = await consumer.countsByQueue();
      const completed = (["import", "ia", "outreach"] as DedicatedQueueKey[]).reduce(
        (acc, k) => acc + (counts[k]?.main.completed ?? 0),
        0,
      );
      return batches.some((b) => b.correlationId === cidImport) && dryRuns.some((d) => d.approvalId === approval.id && d.status === "dry_run_recorded" && d.sent === false) && completed >= 3;
    });
    expect(processed).toBe(true);
    // Prova de estado compartilhado: o consumidor viu o que o produtor enfileirou.
    const batches = await companies.listImportBatches();
    const batch = batches.find((b) => b.correlationId === cidImport);
    expect(batch?.imported).toBe(2);
    await consumer.close();
    sets.splice(sets.indexOf(consumer), 1);
  });

  it("gate de identidade vale nas filas dedicadas: job sem identidade falha e vai para DLQ", async () => {
    const store = new Store();
    const consumer = new DedicatedQueueSet(REDIS_URL);
    sets.push(consumer);
    consumer.startWorkers({ store }, "memory");
    const before = await consumer.countsByQueue();
    const beforeDlq = before.ia?.dlq.waiting ?? 0;
    // Sem envelope __identity (bypass do produtor — como um atacante faria).
    await consumer.queues.ia.enqueue(
      "agent-task",
      { agentId: "scout", input: { query: "sem identidade" }, correlationId: `${RUN}-noid` },
      { idempotencyKey: `${RUN}:noid`, maxAttempts: 1 },
    );
    const rejected = await waitFor(async () => {
      const c = await consumer.countsByQueue();
      return (c.ia?.dlq.waiting ?? 0) > beforeDlq;
    });
    expect(rejected).toBe(true);
    // A fila continua saudável: um job válido logo depois completa.
    const wsId = store.workspace.id;
    const cid = `${RUN}-valid-after-reject`;
    await consumer.enqueue(
      "agent-task",
      envelopeJobIdentity({ agentId: "scout", input: { query: "válido após rejeição" }, correlationId: cid }, { userId: "user:abs06-t02", workspaceId: wsId, correlationId: cid }),
      { idempotencyKey: `${RUN}:valid-after-reject`, correlationId: cid },
    );
    const ok = await waitFor(async () => {
      const c = await consumer.countsByQueue();
      return (c.ia?.main.completed ?? 0) > (before.ia?.main.completed ?? 0);
    });
    expect(ok).toBe(true);
    await consumer.close();
    sets.splice(sets.indexOf(consumer), 1);
  });

  it("rate limiting centralizado: duas instâncias (API + worker) compartilham o contador no Redis real", async () => {
    const backendApi = new RedisRateLimitBackend({ host: "127.0.0.1", port: 6387 });
    const backendWorker = new RedisRateLimitBackend({ host: "127.0.0.1", port: 6387 });
    try {
      expect(await backendApi.ping()).toBe("PONG");
      const api = new CentralRateLimiter(backendApi);
      const workerLimiter = new CentralRateLimiter(backendWorker);
      const subject = `shared-abs06-${RUN}`;
      for (let i = 0; i < 3; i++) await api.check("outreach-recipient", subject);
      const fromWorker = await workerLimiter.check("outreach-recipient", subject);
      expect(fromWorker.count).toBe(4);
      expect(fromWorker.backend).toBe("redis");
      expect(fromWorker.allowed).toBe(false); // limite 3/hora por destinatário
    } finally {
      await backendWorker.close();
      await backendApi.close();
    }
  });

  it("heartbeat agregado do worker aparece no Redis (uma chave, soma das filas)", async () => {
    const store = new Store();
    const consumer = new DedicatedQueueSet(REDIS_URL);
    sets.push(consumer);
    consumer.startWorkers({ store }, "memory");
    const seen = await waitFor(async () => {
      const hb = await consumer.readHeartbeat();
      return hb !== null && hb.backend === "bullmq";
    });
    expect(seen).toBe(true);
    await consumer.close();
    sets.splice(sets.indexOf(consumer), 1);
  });
});
