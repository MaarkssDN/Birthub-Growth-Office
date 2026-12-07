/**
 * NEXUS N11 — integração real autorizada + monitoramento.
 *
 * G172 (inferência real) segue BLOQUEADO: sem credencial externa autorizada
 * nenhuma chamada real é feita — este arquivo prova o bloqueio com evidência
 * (modo simulated + provedores sem credencial) e cobre o hardening previsto
 * no roadmap onda 18: métricas de host, rate-limit por agente, alertas de
 * orçamento proativos (budget cap) e saúde API/worker.
 */
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { RedisMemoryServer } from "redis-memory-server";
import { buildApp } from "../../apps/api/src/app";
import { createWorker, PersistentQueue, queuePort } from "@bgo/worker";
import {
  Store,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryCostStore,
  CostLedger,
} from "@bgo/commercial";
import { AiRouter, aiGateway } from "@bgo/ai";

let redis: RedisMemoryServer;
let redisUrl: string;

beforeAll(async () => {
  redis = new RedisMemoryServer({ instance: { port: 6393, ip: "127.0.0.1" } });
  await redis.start();
  redisUrl = `redis://127.0.0.1:${await redis.getPort()}`;
}, 60000);

afterAll(async () => {
  await redis.stop().catch(() => undefined);
});

const owner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("N11 — G172 BLOQUEADO (sem credencial externa autorizada)", () => {
  it("gateway em modo simulated; nenhuma chamada real é feita", () => {
    expect(aiGateway.status().mode).toBe("simulated");
    expect(aiGateway.status().realCallsEnabled).toBe(false);
  });

  it("GET /api/ai/providers: groq/gemini/openrouter/cloudflare sem credencial; xAI sem gasto autorizado", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/ai/providers", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { activeProviderId: string; providers: { id: string; status: string }[] };
    expect(body.activeProviderId).toBe("mock");
    const byId = new Map(body.providers.map((p) => [p.id, p.status]));
    expect(byId.get("groq")).toBe("blocked_no_credential");
    expect(byId.get("gemini")).toBe("blocked_no_credential");
    expect(byId.get("openrouter")).toBe("blocked_no_credential");
    expect(byId.get("cloudflare")).toBe("blocked_no_credential");
    expect(byId.get("xai")).toBe("blocked_unauthorized_expense");
    await app.close();
  });

  it("GET /api/ops/health declara g172 BLOQUEADO com motivo", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/ops/health", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { g172: { status: string; reason: string }; ai: { mode: string } };
    expect(body.g172.status).toBe("BLOQUEADO");
    expect(body.g172.reason).toMatch(/sem credencial externa autorizada/);
    expect(body.ai.mode).toBe("simulated");
    await app.close();
  });
});

describe("N11 — rate-limit por agente (hardening onda 18)", () => {
  it("teto por agente/hora bloqueia o agente em loop sem afetar os demais", async () => {
    const router = new AiRouter({ maxCallsPerAgentPerHour: 3 });
    const req = (agentId: string) => ({
      agentId,
      promptKey: "scout.research.v1",
      promptVersion: "v1",
      input: { company: "Empresa Exemplo" },
    });
    for (let i = 0; i < 3; i++) {
      const r = await router.complete(req("scout"));
      expect(r.ok).toBe(true);
    }
    const blocked = await router.complete(req("scout"));
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toMatch(/rate limit por agente atingido: scout \(3\/hora\)/);
    expect(blocked.simulated).toBe(true);
    // outro agente segue operando
    const other = await router.complete(req("beacon"));
    expect(other.ok).toBe(true);
    const status = router.agentRateLimitStatus("scout");
    expect(status.scout!.used).toBe(3);
    expect(status.scout!.limit).toBe(3);
  });
});

describe("N11 — alertas proativos de orçamento (budget cap)", () => {
  it("sem teto configurado → alerta info honesto (não inventa limite)", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/costs/alerts", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { alerts: { level: string; scope: string }[] };
    expect(body.alerts).toHaveLength(1);
    expect(body.alerts[0]!.level).toBe("info");
    expect(body.alerts[0]!.scope).toBe("budget");
    await app.close();
  });

  it("uso real em 90% do teto diário → warning; 100% → critical + bloqueio", async () => {
    const store = new Store();
    const costStore = new MemoryCostStore();
    const limits = { dailyUnits: 10 };
    // consumo REAL (simulated=false) — simulado nunca soma no orçamento
    const ledger = new CostLedger(costStore, limits);
    await ledger.record({
      agentId: "meridian", provider: "mock", model: "mock-deterministic-v1",
      simulated: false, tokensIn: 100, tokensOut: 50, costUnits: 9,
      durationMs: 10, status: "success",
    });
    const app = buildApp({ store, devAuth: true, persistence: "memory", costStore, costLimits: limits });
    const warn = await app.inject({ method: "GET", url: "/api/costs/alerts", headers: owner });
    const warnBody = warn.json() as { alerts: { level: string; scope: string; percent: number }[] };
    expect(warnBody.alerts.some((a) => a.level === "warning" && a.scope === "daily" && a.percent === 90)).toBe(true);
    // +1 unidade real atinge o teto
    await ledger.record({
      agentId: "meridian", provider: "mock", model: "mock-deterministic-v1",
      simulated: false, tokensIn: 10, tokensOut: 5, costUnits: 1,
      durationMs: 5, status: "success",
    });
    const crit = await app.inject({ method: "GET", url: "/api/costs/alerts", headers: owner });
    const critBody = crit.json() as { alerts: { level: string; scope: string }[]; budget: { blocked: boolean } };
    expect(critBody.alerts.some((a) => a.level === "critical" && a.scope === "daily")).toBe(true);
    expect(critBody.budget.blocked).toBe(true);
    await app.close();
  });
});

describe("N11 — métricas de host e saúde API/worker", () => {
  it("GET /api/ops/host retorna CPU/RAM/uptime e probe do Ollama (honesto)", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/ops/host", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      cpu: { cores: number; loadavg: number[] };
      memory: { totalMb: number; freeMb: number };
      uptimeSec: number;
      node: string;
      ollama: { reachable: boolean; latencyMs: number };
    };
    expect(body.cpu.cores).toBeGreaterThan(0);
    expect(body.cpu.loadavg).toHaveLength(3);
    expect(body.memory.totalMb).toBeGreaterThan(0);
    expect(body.memory.freeMb).toBeGreaterThanOrEqual(0);
    expect(body.uptimeSec).toBeGreaterThanOrEqual(0);
    expect(typeof body.ollama.reachable).toBe("boolean");
    expect(typeof body.ollama.latencyMs).toBe("number");
    await app.close();
  });

  it("GET /api/ops/health sem fila → worker.alive null (não inventa worker vivo)", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({ method: "GET", url: "/api/ops/health", headers: owner });
    const body = res.json() as {
      queue: { configured: boolean; backend: string | null };
      worker: { alive: boolean | null; heartbeat: unknown };
    };
    expect(body.queue.configured).toBe(false);
    expect(body.queue.backend).toBeNull();
    expect(body.worker.alive).toBeNull();
    expect(body.worker.heartbeat).toBeNull();
    await app.close();
  });

  it("GET /api/ops/health com worker BullMQ → worker.alive true + heartbeat recente", async () => {
    const store = new Store();
    const companies = new MemoryCompanyStore();
    const opportunities = new MemoryOpportunityStore(companies, store.workspace.id);
    const producer = new PersistentQueue(redisUrl);
    const app = buildApp({
      store, devAuth: true, persistence: "memory",
      companies, opportunities,
      queue: queuePort(producer),
    });
    const w = await createWorker(store, { redisUrl, companies, opportunities, storeBackend: "memory" });
    await sleep(1200); // heartbeat imediato + 1 ciclo
    const res = await app.inject({ method: "GET", url: "/api/ops/health", headers: owner });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      queue: { configured: boolean; backend: string; dlqDepth: number };
      worker: { alive: boolean | null; heartbeatAgeSec: number | null; heartbeat: { processed: number } | null };
      ai: { agentRateLimits: Record<string, unknown> };
    };
    expect(body.queue.configured).toBe(true);
    expect(body.queue.backend).toBe("bullmq");
    expect(body.queue.dlqDepth).toBe(0);
    expect(body.worker.alive).toBe(true);
    expect(body.worker.heartbeatAgeSec).not.toBeNull();
    expect(body.worker.heartbeatAgeSec!).toBeLessThanOrEqual(30);
    expect(body.worker.heartbeat).toBeTruthy();
    await (w.queue as PersistentQueue).close();
    await producer.close();
    await app.close();
  }, 60000);

  it("rotas /api/ops/* exigem autenticação", async () => {
    const store = new Store();
    const app = buildApp({ store, devAuth: false, persistence: "memory" });
    for (const url of ["/api/ops/host", "/api/ops/health", "/api/costs/alerts", "/api/queue/status"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(401);
    }
    await app.close();
  });
});
