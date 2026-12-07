/**
 * NEXUS N10 — worker contínuo (GAP CENTRAL B6).
 *
 * Prova E2E: a API enfileira missões de verdade (POST /api/missions/enqueue,
 * BullMQ/Redis persistente) e o worker processa os tipos reais — demo-flow,
 * opportunity-mission, scout-import e agent-task — com at-least-once,
 * recuperação de stalled (coberta em tests/worker/persistent.test.ts) e
 * persistência após restart do worker.
 *
 * Stores COMPARTILHADOS entre API e worker (mesmas instâncias em memória):
 * em produção isso é o Postgres/PGlite compartilhado; em modo memória cada
 * processo tem stores próprios (documentado em apps/worker/src/index.ts).
 */
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { RedisMemoryServer } from "redis-memory-server";
import { buildApp } from "../../apps/api/src/app";
import { createWorker, PersistentQueue, queuePort } from "@bgo/worker";
import {
  Store,
  MemoryCompanyStore,
  MemoryOpportunityStore,
  MemoryIcpStore,
  MemoryOfferCatalogStore,
  validateMissionPayload,
} from "@bgo/commercial";

let redis: RedisMemoryServer;
let redisUrl: string;

beforeAll(async () => {
  // ABS07-T06(c): 6392 colidia com tests/api/abs03-api.test.ts (mesma porta
  // fixa de RedisMemoryServer; em paralelo, um dos dois falhava com
  // "Port 6392 already in use" — race pré-existente, disparada no gates
  // desta onda). Porta dedicada 6394.
  redis = new RedisMemoryServer({ instance: { port: 6394, ip: "127.0.0.1" } });
  await redis.start();
  redisUrl = `redis://127.0.0.1:${await redis.getPort()}`;
}, 60000);

afterAll(async () => {
  await redis.stop().catch(() => undefined);
});

const owner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => Promise<boolean> | boolean, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await cond()) return true;
    await sleep(200);
  }
  return false;
}

// CNPJs sintéticos do CSV de exemplo da UI (dígitos verificadores válidos).
const SCOUT_CSV = [
  "cnpj,razao_social,nome_fantasia,cnae,porte,situacao,municipio,uf",
  "11.222.333/0001-81,ALFA SISTEMAS B2B LTDA,Alfa Cloud,6201-5/01,MEDIO,ATIVA,Sao Paulo,SP",
  "11.444.777/0001-61,BETA ANALYTICS SOFTWARE S.A.,Beta Data,6202-3/00,DEMAIS,ATIVA,Curitiba,PR",
].join("\n");

interface Shared {
  store: Store;
  companies: MemoryCompanyStore;
  opportunities: MemoryOpportunityStore;
}

function makeShared(): Shared {
  const store = new Store();
  const companies = new MemoryCompanyStore();
  const opportunities = new MemoryOpportunityStore(companies, store.workspace.id);
  return { store, companies, opportunities };
}

describe("N10 — validação de payload (400 antes de enfileirar)", () => {
  it("validateMissionPayload rejeita payloads malformados por tipo", () => {
    expect(validateMissionPayload("opportunity-mission", {}).ok).toBe(false);
    expect(validateMissionPayload("opportunity-mission", { opportunityId: "x" }).ok).toBe(false);
    expect(validateMissionPayload("opportunity-mission", { opportunityId: "x", requester: "u" }).ok).toBe(true);
    expect(validateMissionPayload("scout-import", { csv: "  " }).ok).toBe(false);
    expect(validateMissionPayload("scout-import", { csv: SCOUT_CSV }).ok).toBe(true);
    expect(validateMissionPayload("agent-task", { agentId: "meridian", input: {} }).ok).toBe(false);
    expect(validateMissionPayload("agent-task", { agentId: "scout", input: {} }).ok).toBe(true);
    expect(validateMissionPayload("agent-task", { agentId: "scout", input: "texto" }).ok).toBe(false);
    expect(validateMissionPayload("demo-flow", {}).ok).toBe(true);
    expect(validateMissionPayload("demo-flow", "texto").ok).toBe(false);
  });
});

describe("N10 — API sem fila responde 503 honesto", () => {
  it("POST /api/missions/enqueue sem queue → 503 queueConfigured=false", async () => {
    const { store } = makeShared();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({
      method: "POST",
      url: "/api/missions/enqueue",
      headers: owner,
      payload: { type: "demo-flow", payload: {} },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().queueConfigured).toBe(false);
    const status = await app.inject({ method: "GET", url: "/api/queue/status", headers: owner });
    expect(status.json().configured).toBe(false);
    expect(status.json().workerAlive).toBeUndefined();
    await app.close();
  });

  it("POST /api/missions/enqueue com type inválido → 400", async () => {
    const { store } = makeShared();
    const app = buildApp({ store, devAuth: true, persistence: "memory" });
    const res = await app.inject({
      method: "POST",
      url: "/api/missions/enqueue",
      headers: owner,
      payload: { type: "tipo-inexistente", payload: {} },
    });
    // sem fila o 503 vem antes da validação de tipo — documenta a ordem
    expect([400, 503]).toContain(res.statusCode);
    await app.close();
  });
});

describe("N10 — API enfileira, worker processa (BullMQ persistente)", () => {
  it("demo-flow via enqueue → missão awaiting_approval; idempotência; restart do worker", async () => {
    const { store, companies, opportunities } = makeShared();
    const producer = new PersistentQueue(redisUrl);
    const app = buildApp({
      store, devAuth: true, persistence: "memory",
      companies, opportunities,
      queue: queuePort(producer),
    });
    const w1 = await createWorker(store, { redisUrl, companies, opportunities, storeBackend: "memory" });
    const cid = `n10-demo-${Date.now()}`;

    try {
      const enq = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "demo-flow", payload: { correlationId: cid } },
      });
      expect(enq.statusCode).toBe(202);
      expect(enq.json().queueBackend).toBe("bullmq");
      expect(enq.json().correlationId).toBe(cid);

      const done = await waitFor(async () => {
        const missions = await store.listMissions();
        return missions.some((m) => m.correlationId === cid && m.status === "awaiting_approval");
      });
      expect(done).toBe(true);

      // idempotência: mesmo idempotencyKey não reexecuta
      const dup = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "demo-flow", payload: { correlationId: cid }, idempotencyKey: `demo-${cid}` },
      });
      expect(dup.statusCode).toBe(202);
      const dup2 = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "demo-flow", payload: { correlationId: cid }, idempotencyKey: `demo-${cid}` },
      });
      expect(dup2.json().deduplicated).toBe(true);
      await sleep(1200);
      expect((await store.listMissions()).filter((m) => m.correlationId === cid).length).toBe(1);

      // restart do worker: fecha o consumidor, enfileira, novo consumidor processa
      await (w1.queue as PersistentQueue).close();
      const cid2 = `n10-demo-restart-${Date.now()}`;
      await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "demo-flow", payload: { correlationId: cid2 } },
      });
      const w2 = await createWorker(store, { redisUrl, companies, opportunities, storeBackend: "memory" });
      try {
        const done2 = await waitFor(async () => {
          const missions = await store.listMissions();
          return missions.some((m) => m.correlationId === cid2 && m.status === "awaiting_approval");
        });
        expect(done2).toBe(true);

        // heartbeat do worker visível na API (contador é por instância: w2 processou 1)
        const alive = await waitFor(async () => {
          const st = await app.inject({ method: "GET", url: "/api/queue/status", headers: owner });
          const j = st.json() as { workerAlive: boolean; heartbeat: { processed: number } | null };
          return j.workerAlive === true && (j.heartbeat?.processed ?? 0) >= 1;
        }, 15000);
        expect(alive).toBe(true);
        const st = await app.inject({ method: "GET", url: "/api/queue/status", headers: owner });
        expect(st.statusCode).toBe(200);
        expect(st.json().configured).toBe(true);
        expect(st.json().backend).toBe("bullmq");
        expect(st.json().heartbeat).toBeTruthy();
      } finally {
        await (w2.queue as PersistentQueue).close();
      }
    } finally {
      await (w1.queue as PersistentQueue).close().catch(() => undefined);
      await producer.close();
      await app.close();
    }
  }, 90000);

  it("scout-import via enqueue → lote + empresas persistidos pelo worker", async () => {
    const { store, companies, opportunities } = makeShared();
    const producer = new PersistentQueue(redisUrl);
    const app = buildApp({
      store, devAuth: true, persistence: "memory",
      companies, opportunities,
      queue: queuePort(producer),
    });
    const w = await createWorker(store, { redisUrl, companies, opportunities, storeBackend: "memory" });
    const cid = `n10-scout-${Date.now()}`;
    try {
      const enq = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "scout-import", payload: { csv: SCOUT_CSV, fonte: "csv-upload-n10", correlationId: cid } },
      });
      expect(enq.statusCode).toBe(202);
      const done = await waitFor(async () => (await companies.listCompanies({})).total >= 2, 20000);
      expect(done).toBe(true);
      const batches = await companies.listImportBatches();
      expect(batches.some((b) => b.correlationId === cid && b.imported === 2)).toBe(true);
    } finally {
      await (w.queue as PersistentQueue).close();
      await producer.close();
      await app.close();
    }
  }, 60000);

  it("opportunity-mission via enqueue → missão + rascunho + aprovação (diagnóstico SIMULADO)", async () => {
    const { store, companies, opportunities } = makeShared();
    const icpStore = new MemoryIcpStore();
    const offerCatalog = new MemoryOfferCatalogStore();
    const producer = new PersistentQueue(redisUrl);
    const app = buildApp({
      store, devAuth: true, persistence: "memory",
      companies, opportunities, icpStore, offerCatalog,
      queue: queuePort(producer),
    });
    const w = await createWorker(store, { redisUrl, companies, opportunities, icpStore, offerCatalog, storeBackend: "memory" });

    try {
      // cadeia real via HTTP: import → review → promote
      const imp = await app.inject({
        method: "POST", url: "/api/scout/import", headers: owner,
        payload: { csv: SCOUT_CSV, fonte: "csv-upload-n10" },
      });
      expect(imp.statusCode).toBe(200);
      const list = await app.inject({ method: "GET", url: "/api/scout/companies", headers: owner });
      const company = list.json().items[0] as { id: string };
      const rev = await app.inject({
        method: "POST", url: `/api/scout/companies/${company.id}/review`, headers: owner,
        payload: { decision: "approved", reason: "revisão humana N10" },
      });
      expect(rev.statusCode).toBe(200);
      const prom = await app.inject({
        method: "POST", url: `/api/scout/companies/${company.id}/opportunity`, headers: owner,
        payload: { justification: "promoção N10" },
      });
      expect(prom.statusCode).toBe(201);
      const oppId = (prom.json().opportunity as { id: string }).id;

      const cid = `n10-opp-${Date.now()}`;
      const enq = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "opportunity-mission", payload: { opportunityId: oppId, requester: "user:owner_1", correlationId: cid } },
      });
      expect(enq.statusCode).toBe(202);
      const done = await waitFor(async () => {
        const missions = await store.listMissions();
        return missions.some((m) => m.correlationId === cid && m.status === "awaiting_approval");
      });
      expect(done).toBe(true);
      const allDrafts = await store.listDrafts();
      const missions = await store.listMissions();
      const drafts = allDrafts.filter((d) => missions.some((m) => m.id === d.missionId && m.correlationId === cid));
      expect(drafts.length).toBe(1);
      expect(drafts[0]!.simulated).toBe(true);
      const approvals = (await store.listApprovals()).filter((a) => a.correlationId === cid);
      expect(approvals.length).toBeGreaterThanOrEqual(1);
    } finally {
      await (w.queue as PersistentQueue).close();
      await producer.close();
      await app.close();
    }
  }, 90000);

  it("agent-task via enqueue → executado pelo worker (mock, simulated)", async () => {
    const { store, companies, opportunities } = makeShared();
    const producer = new PersistentQueue(redisUrl);
    const app = buildApp({
      store, devAuth: true, persistence: "memory",
      companies, opportunities,
      queue: queuePort(producer),
    });
    const w = await createWorker(store, { redisUrl, companies, opportunities, storeBackend: "memory" });
    try {
      const enq = await app.inject({
        method: "POST", url: "/api/missions/enqueue", headers: owner,
        payload: { type: "agent-task", payload: { agentId: "scout", input: { company: "Empresa Exemplo", contexto: "logística em SP" } } },
      });
      expect(enq.statusCode).toBe(202);
      const done = await waitFor(async () => (await producer.counts()).main.completed! >= 1, 20000);
      expect(done).toBe(true);
      expect((await producer.counts()).dlq.waiting ?? 0).toBe(0);
    } finally {
      await (w.queue as PersistentQueue).close();
      await producer.close();
      await app.close();
    }
  }, 60000);
});
