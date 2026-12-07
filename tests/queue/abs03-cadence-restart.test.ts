import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { RedisMemoryServer } from "redis-memory-server";
import { PersistentQueue } from "@bgo/worker";
import { registerCadenceHandlers, toCadenceQueuePort, CADENCE_QUEUE_NAME } from "@bgo/worker";
import {
  MemoryCadenceStore,
  MemoryTimelineStore,
  MemoryConsentStore,
} from "@bgo/commercial";

/**
 * ABS03-T01 — prova de persistência BullMQ: o delayed job sobrevive a
 * restart do produtor+consumidor. O teste:
 *  1. enfileira um follow-up com delay de 2 s (fila bgo-cadence);
 *  2. fecha produtor E consumidor ANTES do vencimento (simula o restart);
 *  3. abre um NOVO produtor+consumidor no MESMO Redis;
 *  4. o job dispara no novo consumidor (followup_due na timeline e a
 *     cadência volta para pending).
 *
 * Usa redis-memory-server com REDISMS_SYSTEM_BINARY (binário local 7.4.0);
 * sem ele o download trava no proxy (B-ABS02-03, pré-existente).
 */
let redis: RedisMemoryServer;
let redisUrl: string;

beforeAll(async () => {
  redis = new RedisMemoryServer({ instance: { port: 6391, ip: "127.0.0.1" } });
  await redis.start();
  redisUrl = `redis://127.0.0.1:${await redis.getPort()}`;
}, 60000);

afterAll(async () => {
  await redis.stop();
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => Promise<boolean> | boolean, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await cond()) return true;
    await sleep(150);
  }
  return false;
}

describe("ABS03-T01 — BullMQ delayed job sobrevive a restart", () => {
  it("follow-up agendado dispara no consumidor criado APÓS o restart", async () => {
    const cadenceStore = new MemoryCadenceStore();
    const timelineStore = new MemoryTimelineStore();
    const consentStore = new MemoryConsentStore();
    const c = await cadenceStore.enroll({ workspaceId: "ws-1", opportunityId: "opp-restart", leadId: "lead-restart" });
    await cadenceStore.transition(c.id, "drafted");
    await cadenceStore.transition(c.id, "approved");
    await consentStore.record({
      workspaceId: "ws-1",
      leadId: "lead-restart",
      channel: "email",
      granted: true,
      provenance: { source: "teste-restart", actor: "tester", legalBasis: "consentimento", at: new Date().toISOString() },
    });

    // Produtor 1: agenda o follow-up (delay 2 s) e MORRE antes do vencimento.
    const producer1 = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    const port1 = toCadenceQueuePort(producer1);
    const { jobId } = await port1.scheduleFollowUp(
      { cadenceId: c.id, opportunityId: "opp-restart", leadId: "lead-restart", correlationId: "corr-restart-1", nextFollowUpAt: new Date(Date.now() + 2000).toISOString() },
      2000,
    );
    expect(jobId).toBeTruthy();
    await cadenceStore.transition(c.id, "scheduled", {
      nextFollowUpAt: new Date(Date.now() + 2000).toISOString(),
      jobId,
    });
    // Prova de que o job está persistido no Redis ANTES do restart.
    const countsBefore = await producer1.counts();
    expect(countsBefore.main.delayed).toBeGreaterThanOrEqual(1);
    await producer1.close();

    // "Restart": novo produtor+consumidor no MESMO Redis, MESMOS stores.
    const queue2 = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    registerCadenceHandlers(queue2, {
      cadenceStore,
      timelineStore,
      consentStore,
      isLeadSuppressed: async () => false,
      workspaceId: "ws-1",
    });
    queue2.startWorker(1);

    const fired = await waitFor(async () => {
      const tl = await timelineStore.listByOpportunity("ws-1", "opp-restart");
      return tl.some((e) => e.kind === "followup_due");
    });
    expect(fired).toBe(true);
    const after = await cadenceStore.get(c.id);
    expect(after?.state).toBe("pending");
    // ABS08-T01: o `completed` do BullMQ é registrado DEPOIS que o handler
    // resolve (a timeline + `pending` acima já provam que o job executou);
    // ler o contador imediatamente é uma corrida — aguarda o bookkeeping
    // com o mesmo `waitFor` do teste, sem mudar o que é verificado.
    const completed = await waitFor(async () => {
      const counts = await queue2.counts();
      return counts.main.completed >= 1;
    });
    expect(completed).toBe(true);
    await queue2.close();
  });

  it("job órfão (cadência fora de scheduled) não dispara follow-up", async () => {
    const cadenceStore = new MemoryCadenceStore();
    const timelineStore = new MemoryTimelineStore();
    const consentStore = new MemoryConsentStore();
    const c = await cadenceStore.enroll({ workspaceId: "ws-1", opportunityId: "opp-orfao", leadId: "lead-orfao" });
    await consentStore.record({
      workspaceId: "ws-1",
      leadId: "lead-orfao",
      channel: "email",
      granted: true,
      provenance: { source: "teste", actor: "tester", legalBasis: "consentimento", at: new Date().toISOString() },
    });
    // Cadência NUNCA foi para scheduled (ficou pending): o job deve ser ignorado.
    const producer = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    const port = toCadenceQueuePort(producer);
    await port.scheduleFollowUp({ cadenceId: c.id, opportunityId: "opp-orfao", leadId: "lead-orfao", correlationId: "corr-orfao", nextFollowUpAt: new Date(Date.now() + 300).toISOString() }, 300);
    await producer.close();

    const queue = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    registerCadenceHandlers(queue, {
      cadenceStore,
      timelineStore,
      consentStore,
      isLeadSuppressed: async () => false,
      workspaceId: "ws-1",
    });
    queue.startWorker(1);
    await sleep(1500);
    const tl = await timelineStore.listByOpportunity("ws-1", "opp-orfao");
    expect(tl.filter((e) => e.kind === "followup_due")).toHaveLength(0);
    expect((await cadenceStore.get(c.id))?.state).toBe("pending");
    await queue.close();
  });

  it("follow-up bloqueado quando o titular revoga o consentimento antes do vencimento", async () => {
    const cadenceStore = new MemoryCadenceStore();
    const timelineStore = new MemoryTimelineStore();
    const consentStore = new MemoryConsentStore();
    const c = await cadenceStore.enroll({ workspaceId: "ws-1", opportunityId: "opp-bloq", leadId: "lead-bloq" });
    await cadenceStore.transition(c.id, "drafted");
    await cadenceStore.transition(c.id, "approved");
    await cadenceStore.transition(c.id, "scheduled");
    await consentStore.record({
      workspaceId: "ws-1",
      leadId: "lead-bloq",
      channel: "email",
      granted: true,
      provenance: { source: "teste", actor: "tester", legalBasis: "consentimento", at: new Date().toISOString() },
    });
    // Revogação ANTES do vencimento do job.
    await consentStore.record({
      workspaceId: "ws-1",
      leadId: "lead-bloq",
      channel: "email",
      granted: false,
      provenance: { source: "opt-out", actor: "lead-bloq", legalBasis: "consentimento", at: new Date().toISOString() },
    });

    const producer = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    const port = toCadenceQueuePort(producer);
    await port.scheduleFollowUp({ cadenceId: c.id, opportunityId: "opp-bloq", leadId: "lead-bloq", correlationId: "corr-bloq", nextFollowUpAt: new Date(Date.now() + 300).toISOString() }, 300);
    await producer.close();

    const queue = new PersistentQueue(redisUrl, CADENCE_QUEUE_NAME);
    registerCadenceHandlers(queue, {
      cadenceStore,
      timelineStore,
      consentStore,
      isLeadSuppressed: async () => false,
      workspaceId: "ws-1",
    });
    queue.startWorker(1);
    const blocked = await waitFor(async () => {
      const tl = await timelineStore.listByOpportunity("ws-1", "opp-bloq");
      return tl.some((e) => e.kind === "followup_blocked");
    });
    expect(blocked).toBe(true);
    expect((await cadenceStore.get(c.id))?.state).toBe("suppressed");
    await queue.close();
  });
});
