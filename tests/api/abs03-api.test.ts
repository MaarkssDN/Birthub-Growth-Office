import { describe, expect, it, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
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
 * ABS03-T02/T03/T04/T05 — rotas da API (Ondas 19/20) via inject.
 * Fila BullMQ real (redis-memory-server, REDISMS_SYSTEM_BINARY) com o
 * handler de cadência registrado nos MESMOS stores da API, para provar o
 * vencimento do follow-up de ponta a ponta.
 */
let redis: RedisMemoryServer;
let redisUrl: string;
let queueSeq = 0;

beforeAll(async () => {
  redis = new RedisMemoryServer({ instance: { port: 6392, ip: "127.0.0.1" } });
  await redis.start();
  redisUrl = `redis://127.0.0.1:${await redis.getPort()}`;
}, 60000);

afterAll(async () => {
  // Respiro p/ os sockets ioredis drenarem antes de matar o Redis embutido.
  await sleep(500);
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

interface Setup {
  app: ReturnType<typeof buildApp>;
  store: Store;
  memoryStore: MemoryOpportunityMemoryStore;
  cadenceStore: MemoryCadenceStore;
  timelineStore: MemoryTimelineStore;
  consentStore: MemoryConsentStore;
  embeddingCache: MemoryEmbeddingCache;
  queue: PersistentQueue;
}

async function setup(): Promise<Setup> {
  const store = new Store();
  const memoryStore = new MemoryOpportunityMemoryStore();
  const cadenceStore = new MemoryCadenceStore();
  const timelineStore = new MemoryTimelineStore();
  const consentStore = new MemoryConsentStore();
  const retentionStore = new MemoryRetentionStore();
  const purgeStore = new MemoryPurgeStore();
  const embeddingCache = new MemoryEmbeddingCache();
  queueSeq += 1;
  const queue = new PersistentQueue(redisUrl, `${CADENCE_QUEUE_NAME}-api-${queueSeq}`);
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
    retentionStore,
    purgeStore,
    embeddingCache,
    cadenceQueue: toCadenceQueuePort(queue),
  });
  return { app, store, memoryStore, cadenceStore, timelineStore, consentStore, embeddingCache, queue };
}

let ctx: Setup;
beforeEach(async () => {
  ctx = await setup();
});
afterEach(async () => {
  await ctx.queue.close().catch(() => undefined);
  await ctx.app.close().catch(() => undefined);
  // Respiro p/ os sockets ioredis do worker drenarem antes do próximo setup.
  await sleep(200);
});

/** Lead sintético + oportunidade vinculada (via onboard-opportunity). */
async function makeLeadAndOpportunity(suffix: string): Promise<{ leadId: string; opportunityId: string }> {
  const lead = await ctx.store.createLead(
    {
      name: `Titular Sintético ${suffix}`,
      company: `Empresa Sintética ${suffix} LTDA`,
      email: `titular-${suffix}@sintetico.local`,
      phone: "+55 11 90000-0000",
      interest: "conhecer o Birthub 360",
      source: "synthetic",
      privacy: { noticeVersion: "lgpd-notice-v1", marketingOptIn: true, channels: ["email"] },
      provenance: { source: "synthetic", at: new Date().toISOString(), legalBasis: "consentimento" },
      createdBy: "tester",
    },
    "tester",
  );
  const onboard = await ctx.app.inject({
    method: "POST",
    url: `/api/leads/${lead.id}/onboard-opportunity`,
    headers: headersOwner,
    payload: {},
  });
  expect(onboard.statusCode).toBe(201);
  const opportunityId = onboard.json().opportunity.id as string;
  return { leadId: lead.id, opportunityId };
}

async function grantConsent(leadId: string, channel = "email") {
  const res = await ctx.app.inject({
    method: "POST",
    url: `/api/privacy/leads/${leadId}/consent`,
    headers: headersOwner,
    payload: { channel, granted: true, source: "formulario-captura", legalBasis: "consentimento" },
  });
  expect(res.statusCode).toBe(201);
}

function mondayIso(d = new Date()): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}

describe("ABS03-T02 — cadência via API: estados + agendamento BullMQ", () => {
  it("pending → drafted → approved → scheduled com jobId e nextFollowUpAt fora do quiet hours", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t02a");
    await grantConsent(leadId);
    const enroll = await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp, payload: {} });
    expect(enroll.statusCode).toBe(201);
    expect(enroll.json().state).toBe("pending");
    const draft = await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
    expect(draft.statusCode).toBe(200);
    expect(draft.json().state).toBe("drafted");
    const approve = await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/approve`, headers: headersOp, payload: {} });
    expect(approve.statusCode).toBe(200);
    // Segunda 14h (fora do quiet hours 20h–08h) — o vencimento fica no horário pedido.
    const schedule = await ctx.app.inject({
      method: "POST",
      url: `/api/opportunities/${opportunityId}/cadence/schedule`,
      headers: headersOp,
      payload: { followUpAt: "2026-12-07T14:00:00-03:00" },
    });
    expect(schedule.statusCode).toBe(200);
    const body = schedule.json();
    expect(body.state).toBe("scheduled");
    expect(body.jobId).toBeTruthy();
    expect(body.nextFollowUpAt).toBe(new Date("2026-12-07T14:05:00-03:00").toISOString());
    const counts = await ctx.queue.counts();
    expect(counts.main.delayed).toBeGreaterThanOrEqual(1);
  });

  it("agendamento sem consentimento vigente é bloqueado (409) e registra followup_blocked", async () => {
    const { opportunityId } = await makeLeadAndOpportunity("t02b");
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/approve`, headers: headersOp, payload: {} });
    const schedule = await ctx.app.inject({
      method: "POST",
      url: `/api/opportunities/${opportunityId}/cadence/schedule`,
      headers: headersOp,
      payload: { followUpAt: "2026-12-07T14:00:00-03:00" },
    });
    expect(schedule.statusCode).toBe(409);
    expect(schedule.json().error).toContain("consentimento");
    const tl = await ctx.app.inject({ method: "GET", url: `/api/opportunities/${opportunityId}/timeline`, headers: headersOp });
    expect(tl.json().events.map((e: { kind: string }) => e.kind)).toContain("followup_blocked");
  });

  it("follow-up vencido dispara no worker: timeline followup_due e cadência volta a pending", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t02c");
    await grantConsent(leadId);
    // Janela sem restrição de dia útil e silêncio só 02h–03h (hoje é domingo).
    await ctx.app.inject({
      method: "POST",
      url: `/api/opportunities/${opportunityId}/cadence`,
      headers: headersOp,
      payload: { windowPolicy: { quietStartHour: 2, quietEndHour: 3, businessDaysOnly: false } },
    });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/approve`, headers: headersOp, payload: {} });
    // followUpAt 10 min atrás → vencimento imediato (delay 0).
    const past = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const schedule = await ctx.app.inject({
      method: "POST",
      url: `/api/opportunities/${opportunityId}/cadence/schedule`,
      headers: headersOp,
      payload: { followUpAt: past },
    });
    expect(schedule.statusCode).toBe(200);
    const fired = await waitFor(async () => {
      const tl = await ctx.timelineStore.listByOpportunity(ctx.store.workspace.id, opportunityId);
      return tl.some((e) => e.kind === "followup_due");
    });
    expect(fired).toBe(true);
    const cadence = await ctx.cadenceStore.getByOpportunity(opportunityId);
    expect(cadence?.state).toBe("pending");
  });
});

describe("ABS03-T02 — opt-out propaga e bloqueia rascunhos futuros", () => {
  it("opt-out → draft 409; relatório semanal conta o bloqueio; cadência vai para suppressed", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t02d");
    await grantConsent(leadId);
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp, payload: {} });
    const optOut = await ctx.app.inject({ method: "POST", url: `/api/leads/${leadId}/opt-out`, headers: headersOp, payload: {} });
    expect(optOut.statusCode).toBe(200);
    expect(optOut.json().suppressedCadences).toBe(1);
    expect(optOut.json().lead.status).toBe("suppressed");
    const draft = await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
    expect(draft.statusCode).toBe(409);
    expect(draft.json().error).toContain("opt-out");
    const cadence = await ctx.app.inject({ method: "GET", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp });
    expect(cadence.json().state).toBe("suppressed");
    // Consentimento revogado em todos os canais.
    const consents = await ctx.app.inject({ method: "GET", url: `/api/privacy/leads/${leadId}/consent`, headers: headersOp });
    expect(consents.json().latest.email.granted).toBe(false);
    expect(consents.json().latest.whatsapp.granted).toBe(false);
    // Relatório semanal: 1 cadência suprimida + 1 rascunho bloqueado.
    const report = await ctx.app.inject({ method: "GET", url: `/api/cadence/report?week=${mondayIso()}`, headers: headersOp });
    expect(report.statusCode).toBe(200);
    expect(report.json().enrolled).toBe(1);
    expect(report.json().byState.suppressed).toBe(1);
    expect(report.json().draftsBlockedByOptOut).toBe(1);
  });
});

describe("ABS03-T03 — timeline de relacionamento via API", () => {
  it("eventos aparecem em ordem nos dois endpoints de leitura", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t03");
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/leads/${leadId}/opt-out`, headers: headersOp, payload: {} });
    const byLead = await ctx.app.inject({ method: "GET", url: `/api/leads/${leadId}/timeline`, headers: headersOp });
    expect(byLead.statusCode).toBe(200);
    expect(byLead.json().events.map((e: { kind: string }) => e.kind)).toEqual(["draft_created", "opt-out"]);
    const byOpp = await ctx.app.inject({ method: "GET", url: `/api/opportunities/${opportunityId}/timeline`, headers: headersOp });
    // O opt-out é evento do lead (sem opportunityId) — na timeline da
    // oportunidade aparece só o draft_created.
    expect(byOpp.json().events.map((e: { kind: string }) => e.kind)).toEqual(["draft_created"]);
  });
});

describe("ABS03-T04 — exportação do titular (completude vs. fontes)", () => {
  it("export inclui contato, oportunidade, memória, embedding, consentimentos e timeline", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t04");
    await grantConsent(leadId);
    await ctx.memoryStore.append(opportunityId, { agentId: "scout", kind: "note", text: "dossiê coletado" });
    const lead = (await ctx.store.getLead(leadId))!;
    await ctx.embeddingCache.set(embeddingCacheKey(lead.company ?? ""), [0.1, 0.2]);
    await ctx.timelineStore.append({
      workspaceId: ctx.store.workspace.id,
      leadId,
      opportunityId,
      kind: "imported",
      actor: "scout",
      correlationId: "c-t04",
    });
    const res = await ctx.app.inject({ method: "GET", url: `/api/privacy/leads/${leadId}/export`, headers: headersOp });
    expect(res.statusCode).toBe(200);
    const exp = res.json();
    expect(exp.version).toBe("lgpd-export-v1");
    expect(exp.lead.email).toBe(`titular-t04@sintetico.local`);
    // Completude: contadores batem com as fontes diretas. A timeline tem 2
    // eventos: o `imported` (fonte) + o `consent_granted` do grantConsent.
    expect(exp.counts.opportunities).toBe(1);
    expect(exp.counts.opportunityMemory).toBe(1);
    expect(exp.counts.embeddings).toBe(1);
    expect(exp.counts.consents).toBe(1);
    expect(exp.counts.timeline).toBe(2);
    expect(exp.timeline.map((e: { kind: string }) => e.kind).sort()).toEqual(["consent_granted", "imported"]);
    expect(exp.opportunityMemory[0].interactions[0].text).toContain("dossiê coletado");
    expect(exp.embeddings[0].key).toBe(embeddingCacheKey(lead.company ?? ""));
    expect(exp.consents[0].granted).toBe(true);
    expect(exp.timeline.map((e: { kind: string }) => e.kind)).toContain("imported");
    // A exportação em si vira evento de timeline (auditoria da operação).
    const tl = await ctx.timelineStore.listByLead(ctx.store.workspace.id, leadId);
    expect(tl.some((e) => e.kind === "export")).toBe(true);
  });
});

describe("ABS03-T05 — correção, exclusão, consentimento, retenção e purge", () => {
  it("correção aceita campo válido e recusa campo fora da whitelist", async () => {
    const { leadId } = await makeLeadAndOpportunity("t05a");
    const ok = await ctx.app.inject({
      method: "PATCH",
      url: `/api/privacy/leads/${leadId}`,
      headers: headersOp,
      payload: { name: "Titular Corrigido" },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().name).toBe("Titular Corrigido");
    const bad = await ctx.app.inject({
      method: "PATCH",
      url: `/api/privacy/leads/${leadId}`,
      headers: headersOp,
      payload: { status: "won" },
    });
    expect(bad.statusCode).toBe(400);
    const badEmail = await ctx.app.inject({
      method: "PATCH",
      url: `/api/privacy/leads/${leadId}`,
      headers: headersOp,
      payload: { email: "invalido" },
    });
    expect(badEmail.statusCode).toBe(400);
  });

  it("exclusão: só owner; anonimiza o lead, apaga memória+embedding e PRESERVA timeline e auditoria", async () => {
    const { leadId, opportunityId } = await makeLeadAndOpportunity("t05b");
    await grantConsent(leadId);
    await ctx.memoryStore.append(opportunityId, { agentId: "scout", kind: "note", text: "memória do titular" });
    const lead = (await ctx.store.getLead(leadId))!;
    const key = embeddingCacheKey(lead.company ?? "");
    await ctx.embeddingCache.set(key, [0.9]);
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence`, headers: headersOp, payload: {} });
    await ctx.app.inject({ method: "POST", url: `/api/opportunities/${opportunityId}/cadence/draft`, headers: headersOp, payload: {} });

    const denied = await ctx.app.inject({ method: "DELETE", url: `/api/privacy/leads/${leadId}`, headers: headersOp });
    expect(denied.statusCode).toBe(403);
    const res = await ctx.app.inject({ method: "DELETE", url: `/api/privacy/leads/${leadId}`, headers: headersOwner });
    expect(res.statusCode).toBe(200);
    expect(res.json().deleted).toEqual({ opportunities: 1, memory: 1, embeddings: 1 });
    const erased = (await ctx.store.getLead(leadId))!;
    expect(erased.name).toBe("[titular anonimizado]");
    expect(erased.email).toBeUndefined();
    expect(erased.phone).toBeUndefined();
    expect(erased.company).toBe("[empresa anonimizada]");
    expect(erased.status).toBe("suppressed");
    expect(await ctx.memoryStore.get(opportunityId)).toBeUndefined();
    expect(await ctx.embeddingCache.get(key)).toBeUndefined();
    // Auditoria preservada: timeline mantém os eventos + o evento de exclusão.
    const tl = await ctx.timelineStore.listByLead(ctx.store.workspace.id, leadId);
    expect(tl.map((e) => e.kind)).toContain("draft_created");
    expect(tl.map((e) => e.kind)).toContain("deletion");
    const audit = await ctx.store.listAudit({ limit: 100 });
    expect(audit.some((a) => a.action === "privacy.deletion" && a.entityId === leadId && a.outcome === "allowed")).toBe(true);
  });

  it("retenção: defaults, PUT só owner, purge registra e pula retenção legal", async () => {
    const defaults = await ctx.app.inject({ method: "GET", url: "/api/privacy/retention", headers: headersOp });
    expect(defaults.statusCode).toBe(200);
    const policies = defaults.json().policies as { dataType: string; retentionDays: number | null }[];
    expect(policies.find((p) => p.dataType === "lead")?.retentionDays).toBe(730);
    expect(policies.find((p) => p.dataType === "timeline")?.retentionDays).toBeNull();
    const denied = await ctx.app.inject({
      method: "PUT",
      url: "/api/privacy/retention",
      headers: headersOp,
      payload: { dataType: "lead", retentionDays: 90 },
    });
    expect(denied.statusCode).toBe(403);
    const put = await ctx.app.inject({
      method: "PUT",
      url: "/api/privacy/retention",
      headers: headersOwner,
      payload: { dataType: "lead", retentionDays: 90 },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().retentionDays).toBe(90);
    const bad = await ctx.app.inject({
      method: "PUT",
      url: "/api/privacy/retention",
      headers: headersOwner,
      payload: { dataType: "lead", retentionDays: -1 },
    });
    expect(bad.statusCode).toBe(400);
    // Purge com retenção de 90d e dados de hoje: nada expira, mas timeline/consent são pulados.
    const purge = await ctx.app.inject({ method: "POST", url: "/api/privacy/purge", headers: headersOwner, payload: {} });
    expect(purge.statusCode).toBe(200);
    expect(purge.json().skippedLegalHold).toEqual(expect.arrayContaining(["timeline", "consent"]));
    const deniedPurge = await ctx.app.inject({ method: "POST", url: "/api/privacy/purge", headers: headersOp, payload: {} });
    expect(deniedPurge.statusCode).toBe(403);
  });
});
