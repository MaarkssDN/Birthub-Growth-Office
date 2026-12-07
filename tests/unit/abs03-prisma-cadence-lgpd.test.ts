import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { startTestPostgres, stopTestPostgres } from "../helpers/pglite-test-db";
import {
  PrismaCadenceStore,
  PrismaTimelineStore,
  PrismaConsentStore,
  PrismaRetentionStore,
  PrismaPurgeStore,
  PrismaEmbeddingCache,
  PrismaOpportunityMemoryStore,
  prisma,
} from "@bgo/db";
import { embedText, embeddingCacheKey } from "@bgo/ai";

/**
 * ABS03 — persistência real das tabelas da Onda 19/20 (PGlite):
 * Cadence, TimelineEvent, ConsentRecord, RetentionPolicy, PurgeRecord.
 * Porta dedicada 5446 (vitest roda arquivos em paralelo).
 * A migration ABS03 entra no helper (tests/helpers/pglite-test-db.ts).
 */
beforeAll(async () => {
  await startTestPostgres(5446);
}, 120000);

afterAll(async () => {
  await stopTestPostgres();
});

describe("ABS03 — PrismaCadenceStore", () => {
  it("enroll → drafted → approved → scheduled persiste entre instâncias", async () => {
    const s1 = new PrismaCadenceStore(prisma(), "birthub-growth");
    const c = await s1.enroll({ workspaceId: "birthub-growth", opportunityId: "opp-pg-cad-1", leadId: "lead-pg-1" });
    expect(c.state).toBe("pending");
    await s1.transition(c.id, "drafted");
    await s1.transition(c.id, "approved");
    const s2 = new PrismaCadenceStore(prisma(), "birthub-growth");
    const back = await s2.getByOpportunity("opp-pg-cad-1");
    expect(back?.state).toBe("approved");
    const scheduled = await s2.transition(c.id, "scheduled", {
      nextFollowUpAt: new Date("2026-12-09T14:00:00-03:00").toISOString(),
      jobId: "job-pg-1",
    });
    expect(scheduled.state).toBe("scheduled");
    expect(scheduled.jobId).toBe("job-pg-1");
    expect((await s2.listByState("birthub-growth", "scheduled")).some((x) => x.id === c.id)).toBe(true);
  });

  it("transição inválida é recusada no Prisma", async () => {
    const s = new PrismaCadenceStore(prisma(), "birthub-growth");
    const c = await s.enroll({ workspaceId: "birthub-growth", opportunityId: "opp-pg-cad-2" });
    await expect(s.transition(c.id, "scheduled")).rejects.toThrow("transição de cadência inválida");
  });
});

describe("ABS03 — PrismaTimelineStore (append-only)", () => {
  it("append + leitura por lead/oportunidade em ordem", async () => {
    const tl = new PrismaTimelineStore(prisma());
    await tl.append({ workspaceId: "birthub-growth", leadId: "lead-pg-tl", opportunityId: "opp-pg-tl", kind: "imported", actor: "scout", correlationId: "c1" });
    await tl.append({ workspaceId: "birthub-growth", leadId: "lead-pg-tl", opportunityId: "opp-pg-tl", kind: "contacted", actor: "beacon", correlationId: "c2" });
    await tl.append({ workspaceId: "birthub-growth", leadId: "lead-pg-tl", opportunityId: "opp-pg-tl", kind: "opt-out", actor: "lead-pg-tl", correlationId: "c3" });
    const byLead = await tl.listByLead("birthub-growth", "lead-pg-tl");
    expect(byLead.map((e) => e.kind)).toEqual(["imported", "contacted", "opt-out"]);
    const byOpp = await tl.listByOpportunity("birthub-growth", "opp-pg-tl");
    expect(byOpp).toHaveLength(3);
  });
});

describe("ABS03 — PrismaConsentStore (seq desempata createdAt)", () => {
  it("grant → revoke no mesmo instante: latest é o revoke", async () => {
    const store = new PrismaConsentStore(prisma());
    const prov = { source: "formulario", actor: "lead-pg-c", legalBasis: "consentimento", at: new Date().toISOString() };
    await store.record({ workspaceId: "birthub-growth", leadId: "lead-pg-c", channel: "email", granted: true, provenance: prov });
    await store.record({ workspaceId: "birthub-growth", leadId: "lead-pg-c", channel: "email", granted: false, provenance: prov });
    const latest = await store.latest("birthub-growth", "lead-pg-c", "email");
    expect(latest?.granted).toBe(false);
    expect((latest?.seq ?? 0)).toBeGreaterThan(0);
    const history = await store.listByLead("birthub-growth", "lead-pg-c");
    expect(history.map((r) => r.granted)).toEqual([true, false]);
  });
});

describe("ABS03 — PrismaRetentionStore + PrismaPurgeStore", () => {
  it("set/get/list com default e override; purge registra e lista", async () => {
    const retention = new PrismaRetentionStore(prisma(), "birthub-growth");
    expect((await retention.get("birthub-growth", "lead")).retentionDays).toBe(730);
    expect((await retention.get("birthub-growth", "timeline")).retentionDays).toBeNull();
    await retention.set("birthub-growth", "lead", 90);
    expect((await retention.get("birthub-growth", "lead")).retentionDays).toBe(90);
    const all = await retention.list("birthub-growth");
    expect(all).toHaveLength(5);
    const purge = new PrismaPurgeStore(prisma());
    await purge.record({
      workspaceId: "birthub-growth",
      dataType: "lead",
      subjectRef: "lead-pg-purge",
      purgedCount: 1,
      actor: "operator:tester",
      reason: "retencao-expirada",
    });
    const rows = await purge.list("birthub-growth");
    expect(rows.some((r) => r.subjectRef === "lead-pg-purge" && r.purgedCount === 1)).toBe(true);
  });
});

describe("ABS03 — LGPD: delete de memória e embeddings no Prisma", () => {
  it("delete apaga a linha; get volta undefined", async () => {
    const memory = new PrismaOpportunityMemoryStore(prisma(), "birthub-growth");
    await memory.append("opp-pg-del", { agentId: "scout", kind: "note", text: "memória do titular" });
    expect(await memory.delete("opp-pg-del")).toBe(true);
    expect(await memory.get("opp-pg-del")).toBeUndefined();
    expect(await memory.delete("opp-pg-del")).toBe(false);

    const cache = new PrismaEmbeddingCache(prisma());
    const key = embeddingCacheKey("texto do titular pg");
    await cache.set(key, embedText("texto do titular pg"));
    expect(await cache.has(key)).toBe(true);
    expect(await cache.delete(key)).toBe(true);
    expect(await cache.has(key)).toBe(false);
    expect(await cache.listEntries()).toBeDefined();
  });
});
