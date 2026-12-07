import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { RedisMemoryServer } from "redis-memory-server";
import { buildApp } from "../../apps/api/src/app";
import {
  Store,
  MemoryOpportunityMemoryStore,
  MemoryCadenceStore,
  MemoryTimelineStore,
  MemoryConsentStore,
  MemoryRetentionStore,
  MemoryPurgeStore,
} from "@bgo/commercial";
import { MemoryEmbeddingCache, embeddingCacheKey } from "@bgo/ai";
import { PersistentQueue, registerCadenceHandlers, toCadenceQueuePort, CADENCE_QUEUE_NAME } from "@bgo/worker";

/**
 * ABS03-T06 — jornada completa (Ondas 19+20) via API + BullMQ real:
 * oportunidade entra em cadência → follow-up agendado e vencido → opt-out
 * → rascunhos bloqueados → exportação → exclusão → auditoria preservada.
 *
 * Playwright: NÃO aplicável — não existe UI de cadência/LGPD no web app
 * nesta onda (os fluxos são API-only; a UI do operador é escopo futuro).
 * A jornada é coberta aqui (vitest + inject + worker real) e o relatório
 * da T06 registra essa decisão.
 */
let redis: RedisMemoryServer;
let redisUrl: string;

beforeAll(async () => {
  redis = new RedisMemoryServer({ instance: { port: 6393, ip: "127.0.0.1" } });
  await redis.start();
  redisUrl = `redis://127.0.0.1:${await redis.getPort()}`;
}, 60000);

afterAll(async () => {
  await redis.stop();
});

const headersOwner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
const headersOp = { "x-bgo-user": "user:operator_1", "x-bgo-role": "operator" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => Promise<boolean> | boolean, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await cond()) return true;
    await sleep(150);
  }
  return false;
}

describe("ABS03-T06 — jornada completa cadência + LGPD", () => {
  it("cadência → follow-up vencido → opt-out → bloqueio → exportação → exclusão → auditoria preservada", async () => {
    const store = new Store();
    const memoryStore = new MemoryOpportunityMemoryStore();
    const cadenceStore = new MemoryCadenceStore();
    const timelineStore = new MemoryTimelineStore();
    const consentStore = new MemoryConsentStore();
    const embeddingCache = new MemoryEmbeddingCache();
    const queue = new PersistentQueue(redisUrl, `${CADENCE_QUEUE_NAME}-e2e`);
    registerCadenceHandlers(queue, {
      cadenceStore,
      timelineStore,
      consentStore,
      isLeadSuppressed: async (leadId: string) =>
        (await store.getLead(leadId).catch(() => undefined))?.suppressedAt !== undefined,
      workspaceId: store.workspace.id,
    });
    queue.startWorker(1);
    const app = buildApp({
      store,
      devAuth: true,
      persistence: "memory",
      memoryStore,
      cadenceStore,
      timelineStore,
      consentStore,
      retentionStore: new MemoryRetentionStore(),
      purgeStore: new MemoryPurgeStore(),
      embeddingCache,
      cadenceQueue: toCadenceQueuePort(queue),
    });
    try {
      // 1. Lead sintético + oportunidade vinculada.
      const lead = await store.createLead(
        {
          name: "Titular Jornada E2E",
          company: "Empresa Jornada E2E LTDA",
          email: "titular-jornada@sintetico.local",
          phone: "+55 11 90000-0001",
          interest: "conhecer o Birthub 360",
          source: "synthetic",
          privacy: { noticeVersion: "lgpd-notice-v1", marketingOptIn: true, channels: ["email"] },
          provenance: { source: "synthetic", at: new Date().toISOString(), legalBasis: "consentimento" },
          createdBy: "tester",
        },
        "tester",
      );
      const onboard = await app.inject({
        method: "POST",
        url: `/api/leads/${lead.id}/onboard-opportunity`,
        headers: headersOwner,
        payload: {},
      });
      expect(onboard.statusCode).toBe(201);
      const opportunityId = onboard.json().opportunity.id as string;
      expect(onboard.json().opportunity.leadId).toBe(lead.id);

      // 2. Consentimento + memória + embedding do titular.
      const consent = await app.inject({
        method: "POST",
        url: `/api/privacy/leads/${lead.id}/consent`,
        headers: headersOwner,
        payload: { channel: "email", granted: true, source: "formulario-captura", legalBasis: "consentimento" },
      });
      expect(consent.statusCode).toBe(201);
      await memoryStore.append(opportunityId, { agentId: "scout", kind: "note", text: "dossiê coletado na jornada" });
      const embKey = embeddingCacheKey(lead.company ?? "");
      await embeddingCache.set(embKey, [0.3, 0.4]);

      // 3. Cadência: enroll → draft → approve → schedule (vencimento imediato).
      const enroll = await app.inject({
        method: "POST",
        url: `/api/opportunities/${opportunityId}/cadence`,
        headers: headersOp,
        payload: { windowPolicy: { quietStartHour: 2, quietEndHour: 3, businessDaysOnly: false } },
      });
      expect(enroll.statusCode).toBe(201);
      expect(await app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} }).then((r) => r.statusCode)).toBe(200);
      expect(await app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/approve`, headers: headersOp, payload: {} }).then((r) => r.statusCode)).toBe(200);
      const past = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const schedule = await app.inject({
        method: "POST",
        url: `/api/opportunities/${opportunityId}/cadence/schedule`,
        headers: headersOp,
        payload: { followUpAt: past },
      });
      expect(schedule.statusCode).toBe(200);
      expect(schedule.json().state).toBe("scheduled");
      // O job vence no worker: followup_due + cadência volta a pending.
      const fired = await waitFor(async () =>
        (await timelineStore.listByOpportunity(store.workspace.id, opportunityId)).some((e) => e.kind === "followup_due"),
      );
      expect(fired).toBe(true);
      expect((await cadenceStore.getByOpportunity(opportunityId))?.state).toBe("pending");

      // 4. Novo ciclo agendado (futuro) e então opt-out: o job é cancelado.
      await app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
      await app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/approve`, headers: headersOp, payload: {} });
      const schedule2 = await app.inject({
        method: "POST",
        url: `/api/opportunities/${opportunityId}/cadence/schedule`,
        headers: headersOp,
        payload: { followUpAt: "2026-12-07T14:00:00-03:00" },
      });
      expect(schedule2.statusCode).toBe(200);
      expect((await queue.counts()).main.delayed).toBeGreaterThanOrEqual(1);
      const optOut = await app.inject({ method: "POST", url: `/api/leads/${lead.id}/opt-out`, headers: headersOp, payload: {} });
      expect(optOut.statusCode).toBe(200);
      expect(optOut.json().suppressedCadences).toBe(1);
      expect((await queue.counts()).main.delayed).toBe(0);
      expect((await cadenceStore.getByOpportunity(opportunityId))?.state).toBe("suppressed");

      // 5. Rascunhos futuros bloqueados.
      const draftBlocked = await app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
      expect(draftBlocked.statusCode).toBe(409);

      // 6. Exportação ainda contém todos os dados do titular.
      // Timeline (10): consent_granted, draft_created×2, draft_approved×2,
      // followup_scheduled×2, followup_due, opt-out, followup_blocked.
      // Consents (4): grant email + revogação dos 3 canais no opt-out.
      const exp = await app.inject({ method: "GET", url: `/api/privacy/leads/${lead.id}/export`, headers: headersOp });
      expect(exp.statusCode).toBe(200);
      expect(exp.json().counts).toEqual({ opportunities: 1, opportunityMemory: 1, embeddings: 1, consents: 4, timeline: 10 });
      expect(exp.json().lead.email).toBe("titular-jornada@sintetico.local");

      // 7. Exclusão (owner): anonimiza, apaga memória+embedding, preserva auditoria.
      const del = await app.inject({ method: "DELETE", url: `/api/privacy/leads/${lead.id}`, headers: headersOwner });
      expect(del.statusCode).toBe(200);
      expect(del.json().deleted).toEqual({ opportunities: 1, memory: 1, embeddings: 1 });
      const erased = (await store.getLead(lead.id))!;
      expect(erased.name).toBe("[titular anonimizado]");
      expect(erased.email).toBeUndefined();
      expect(await memoryStore.get(opportunityId)).toBeUndefined();
      expect(await embeddingCache.get(embKey)).toBeUndefined();

      // 8. Auditoria preservada: timeline completa + audit events.
      const kinds = (await timelineStore.listByLead(store.workspace.id, lead.id)).map((e) => e.kind);
      for (const k of ["consent_granted", "draft_created", "draft_approved", "followup_scheduled", "followup_due", "followup_blocked", "opt-out", "export", "deletion"]) {
        expect(kinds).toContain(k);
      }
      const audit = await store.listAudit({ limit: 100 });
      expect(audit.some((a) => a.action === "privacy.opt_out" && a.outcome === "allowed")).toBe(true);
      expect(audit.some((a) => a.action === "privacy.deletion" && a.outcome === "allowed")).toBe(true);
      expect(audit.some((a) => a.action === "privacy.export" && a.outcome === "allowed")).toBe(true);
    } finally {
      await queue.close().catch(() => undefined);
      await app.close().catch(() => undefined);
    }
  });
});
