import { describe, expect, it, beforeAll } from "vitest";
import net from "node:net";
import {
  CentralRateLimiter,
  MemoryRateLimitBackend,
  RedisRateLimitBackend,
  CENTRAL_RATE_LIMIT_POLICIES,
  envelopeJobIdentity,
  extractJobIdentity,
  validateJobIdentity,
  stripJobIdentity,
} from "@bgo/commercial";
import { Store } from "@bgo/commercial";
import { LocalQueue } from "@bgo/worker";
import { registerMissionHandlers } from "@bgo/worker";

/** ABS05-T05 — rate limiting centralizado + identidade em tarefas enfileiradas. */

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

describe("ABS05-T05 — política central única", () => {
  it("políticas preservam os limites REAIS do código (login 5/5min, ai-task 20/h)", () => {
    expect(CENTRAL_RATE_LIMIT_POLICIES["login"]).toMatchObject({ limit: 5, windowMs: 5 * 60 * 1000 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["capture"]).toMatchObject({ limit: 10 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["ai-task"]).toMatchObject({ limit: 20 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["ai-diagnose"]).toMatchObject({ limit: 20 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["outreach-recipient"]).toMatchObject({ limit: 3 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["outreach-domain"]).toMatchObject({ limit: 20 });
    expect(CENTRAL_RATE_LIMIT_POLICIES["mission-enqueue"]).toMatchObject({ limit: 60 });
  });

  it("memória: 5º login permitido, 6º bloqueado; backend reportado", async () => {
    const limiter = new CentralRateLimiter(new MemoryRateLimitBackend());
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await limiter.check("login", "127.0.0.1"));
    expect(results.slice(0, 5).every((r) => r.allowed)).toBe(true);
    expect(results[5]?.allowed).toBe(false);
    expect(results[5]?.remaining).toBe(0);
    expect(results[5]?.backend).toBe("memory");
    expect(results[5]?.count).toBe(6);
  });

  it("sujeitos diferentes têm contadores independentes", async () => {
    const limiter = new CentralRateLimiter(new MemoryRateLimitBackend());
    for (let i = 0; i < 5; i++) await limiter.check("login", "10.0.0.1");
    expect((await limiter.check("login", "10.0.0.2")).allowed).toBe(true);
    expect((await limiter.check("login", "10.0.0.1")).allowed).toBe(false);
  });

  it("política desconhecida é erro (não silêncio)", async () => {
    const limiter = new CentralRateLimiter(new MemoryRateLimitBackend());
    await expect(limiter.check("inexistente", "x")).rejects.toThrow("desconhecida");
  });
});

describe.skipIf(!REDIS_UP)("ABS05-T05 — backend Redis compartilhado (127.0.0.1:6387)", () => {
  let backend: RedisRateLimitBackend;
  beforeAll(async () => {
    backend = new RedisRateLimitBackend({ host: "127.0.0.1", port: 6387 });
    expect(await backend.ping()).toBe("PONG");
  });

  it("duas instâncias (API + worker) compartilham o MESMO contador", async () => {
    const api = new CentralRateLimiter(backend);
    const workerLimiter = new CentralRateLimiter(new RedisRateLimitBackend({ host: "127.0.0.1", port: 6387 }));
    const subject = `shared-${Date.now()}`;
    for (let i = 0; i < 3; i++) await api.check("outreach-recipient", subject);
    const fromWorker = await workerLimiter.check("outreach-recipient", subject);
    expect(fromWorker.count).toBe(4); // 3 da API + 1 do worker = contador compartilhado
    expect(fromWorker.backend).toBe("redis");
    expect(fromWorker.allowed).toBe(false); // limite 3/hora por destinatário
    await workerLimiter.close();
    await backend.close();
  });
});

describe("ABS05-T05 — identidade do job: envelope na origem, validação no worker", () => {
  it("envelope carimba userId/workspaceId da origem; strip remove antes do handler", () => {
    const payload = envelopeJobIdentity({ correlationId: "c1" }, { userId: "user:op1", workspaceId: "ws-a", correlationId: "c1" });
    const id = extractJobIdentity(payload);
    expect(id?.userId).toBe("user:op1");
    expect(id?.workspaceId).toBe("ws-a");
    expect(stripJobIdentity(payload)).toEqual({ correlationId: "c1" });
  });

  it("origem rejeita envelope sem userId/workspaceId", () => {
    expect(() => envelopeJobIdentity({}, { userId: "", workspaceId: "ws-a" })).toThrow("userId");
    expect(() => envelopeJobIdentity({}, { userId: "user:op1", workspaceId: "" })).toThrow("workspaceId");
  });

  it("worker rejeita job sem identidade, forjado e stale — e aceita o válido", () => {
    const valid = envelopeJobIdentity({ correlationId: "c1" }, { userId: "user:op1", workspaceId: "ws-a" });
    expect(validateJobIdentity(valid, "ws-a").ok).toBe(true);
    const missing = validateJobIdentity({ correlationId: "c1" }, "ws-a");
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toBe("missing_identity");
    const forged = envelopeJobIdentity({ correlationId: "c1" }, { userId: "user:op1", workspaceId: "ws-outro" });
    const f = validateJobIdentity(forged, "ws-a");
    expect(f.ok).toBe(false);
    if (!f.ok) expect(f.reason).toBe("forged_identity");
    const stale = envelopeJobIdentity({ correlationId: "c1" }, { userId: "user:op1", workspaceId: "ws-a" });
    const s = validateJobIdentity(stale, "ws-a", Date.now() + 25 * 60 * 60 * 1000);
    expect(s.ok).toBe(false);
    if (!s.ok) expect(s.reason).toBe("stale_identity");
  });

  it("worker (LocalQueue): job forjado NÃO executa o handler; válido executa", async () => {
    const store = new Store();
    const wsId = store.workspace.id;
    const queue = new LocalQueue();
    registerMissionHandlers(queue, { store });
    // Forjado: identidade de outro workspace (maxAttempts 1: sem retry, vai direto a dead).
    const forged = envelopeJobIdentity({ correlationId: "forged-1" }, { userId: "user:atacante", workspaceId: "ws-outro" });
    queue.enqueue("demo-flow", forged, { idempotencyKey: "forged-1", maxAttempts: 1 });
    // Sem identidade.
    queue.enqueue("demo-flow", { correlationId: "noid-1" }, { idempotencyKey: "noid-1", maxAttempts: 1 });
    // Válido.
    const valid = envelopeJobIdentity({ correlationId: "valid-1" }, { userId: "user:op1", workspaceId: wsId });
    queue.enqueue("demo-flow", valid, { idempotencyKey: "valid-1" });
    await queue.tick();
    const jobs = queue.list();
    const byKey = (k: string) => jobs.find((j) => j.idempotencyKey === k);
    expect(byKey("forged-1")?.status).toBe("dead");
    expect(byKey("forged-1")?.lastError).toContain("forged_identity");
    expect(byKey("noid-1")?.status).toBe("dead");
    expect(byKey("noid-1")?.lastError).toContain("missing_identity");
    expect(byKey("valid-1")?.status).toBe("done");
    const missions = await store.listMissions();
    expect(missions.some((m) => m.correlationId === "valid-1")).toBe(true);
    expect(missions.some((m) => m.correlationId === "forged-1")).toBe(false);
    expect(missions.some((m) => m.correlationId === "noid-1")).toBe(false);
    await sleep(10);
  });
});
