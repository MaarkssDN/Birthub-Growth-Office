import { describe, expect, it } from "vitest";
import { MemoryEmbeddingCache, embeddingCacheKey } from "@bgo/ai";
import {
  MemoryOpportunityMemoryStore,
  MemoryRetentionStore,
  MemoryPurgeStore,
  MemoryConsentStore,
  MemoryTimelineStore,
  buildSubjectExport,
  anonymizeLeadPatch,
  validateCorrectionPatch,
  purgeExpired,
  DEFAULT_RETENTION_DAYS,
  type ConsentRecord,
  type TimelineEvent,
} from "@bgo/commercial";
import type { Lead, Opportunity } from "@bgo/contracts";

function makeLead(over: Partial<Lead> = {}): Lead {
  return {
    id: "lead-lgpd-1",
    workspaceId: "ws-1",
    source: "synthetic",
    capturedAt: new Date("2026-01-01T00:00:00.000Z").toISOString(),
    status: "new",
    name: "Titular Sintético",
    email: "titular@sintetico.local",
    phone: "+55 11 90000-0000",
    company: "Empresa Sintética LTDA",
    interest: "conhecer o Birthub 360",
    synthetic: true,
    provenance: { source: "synthetic", at: new Date().toISOString(), legalBasis: "consentimento" },
    createdBy: "tester",
    createdAt: new Date("2026-01-01T00:00:00.000Z").toISOString(),
    updatedAt: new Date("2026-01-01T00:00:00.000Z").toISOString(),
    ...over,
  };
}

describe("ABS03-T04 — exportação do titular (completude vs. fontes)", () => {
  it("o export contém TODOS os dados do titular: contato, oportunidades, memória, embeddings, consentimentos e timeline", async () => {
    const lead = makeLead();
    const opp: Opportunity = {
      id: "opp-lgpd-1",
      workspaceId: "ws-1",
      leadId: lead.id,
      stage: "approved_target",
      priority: "normal",
      icpScore: 80,
      justification: "dossiê sintético",
      source: "scout",
      approvedBy: "system",
      approvedAt: new Date().toISOString(),
      correlationId: "corr-lgpd",
      lastActivityAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const memory = new MemoryOpportunityMemoryStore();
    await memory.append("opp-lgpd-1", { agentId: "scout", kind: "note", text: "dossiê coletado" });
    const cache = new MemoryEmbeddingCache();
    const key = embeddingCacheKey("Empresa Sintética LTDA");
    await cache.set(key, [0.1, 0.2, 0.3]);
    const consents = new MemoryConsentStore();
    await consents.record({
      workspaceId: "ws-1",
      leadId: lead.id,
      channel: "email",
      granted: true,
      provenance: { source: "formulario", actor: lead.id, legalBasis: "consentimento", at: new Date().toISOString() },
    });
    const timeline = new MemoryTimelineStore();
    await timeline.append({ workspaceId: "ws-1", leadId: lead.id, opportunityId: opp.id, kind: "imported", actor: "scout", correlationId: "c1" });
    await timeline.append({ workspaceId: "ws-1", leadId: lead.id, opportunityId: opp.id, kind: "contacted", actor: "beacon", correlationId: "c2" });

    // Montagem a partir das fontes (mesma composição que a API faz).
    const mem = await memory.get("opp-lgpd-1");
    const entries = await cache.listEntries();
    const exp = buildSubjectExport({
      lead,
      opportunities: [opp],
      opportunityMemory: mem ? [mem] : [],
      embeddings: entries.filter((e) => e.key === key).map((e) => ({ key: e.key, model: e.model })),
      consents: await consents.listByLead("ws-1", lead.id),
      timeline: await timeline.listByLead("ws-1", lead.id),
    });
    expect(exp.version).toBe("lgpd-export-v1");
    expect(exp.lead.email).toBe("titular@sintetico.local");
    expect(exp.counts).toEqual({ opportunities: 1, opportunityMemory: 1, embeddings: 1, consents: 1, timeline: 2 });
    // Completude: cada contador bate com o tamanho da lista exportada.
    expect(exp.opportunities.length).toBe(exp.counts.opportunities);
    expect(exp.opportunityMemory.length).toBe(exp.counts.opportunityMemory);
    expect(exp.embeddings.length).toBe(exp.counts.embeddings);
    expect(exp.consents.length).toBe(exp.counts.consents);
    expect(exp.timeline.length).toBe(exp.counts.timeline);
    expect(exp.opportunityMemory[0]?.interactions[0]?.text).toContain("dossiê coletado");
    expect(exp.embeddings[0]?.key).toBe(key);
  });
});

describe("ABS03-T05 — correção, exclusão e anonimização", () => {
  it("correção aceita só campos da whitelist e valida e-mail", () => {
    expect(validateCorrectionPatch({ name: "Novo Nome" })).toEqual({ ok: true, patch: { name: "Novo Nome" } });
    expect(validateCorrectionPatch({ email: "novo@sintetico.local" }).ok).toBe(true);
    expect(validateCorrectionPatch({ email: "invalido" })).toEqual({ ok: false, error: "e-mail inválido" });
    expect(validateCorrectionPatch({ status: "won" })).toEqual({ ok: false, error: "campo não corrigível pelo titular: status" });
    expect(validateCorrectionPatch({ id: "outro" })).toEqual({ ok: false, error: "campo não corrigível pelo titular: id" });
    expect(validateCorrectionPatch({})).toEqual({ ok: false, error: "correção vazia" });
  });

  it("anonimização remove identificadores e preserva id/workspace/provenance", () => {
    const lead = makeLead();
    const patch = anonymizeLeadPatch();
    expect(patch.name).toBe("[titular anonimizado]");
    expect(patch.email).toBeUndefined();
    expect(patch.phone).toBeUndefined();
    expect(patch.company).toBe("[empresa anonimizada]");
    expect(patch.interest).toBeUndefined();
    expect(patch.status).toBe("suppressed");
    expect(patch.suppressedAt).toBeDefined();
    const erased: Lead = { ...lead, ...patch };
    expect(erased.id).toBe(lead.id);
    expect(erased.workspaceId).toBe(lead.workspaceId);
    expect(erased.provenance).toEqual(lead.provenance);
  });

  it("exclusão apaga memória e embeddings do titular e PRESERVA timeline/auditoria", async () => {
    const memory = new MemoryOpportunityMemoryStore();
    await memory.append("opp-lgpd-2", { agentId: "scout", kind: "note", text: "memória do titular" });
    const cache = new MemoryEmbeddingCache();
    const key = embeddingCacheKey("texto do titular");
    await cache.set(key, [0.5]);
    const timeline = new MemoryTimelineStore();
    await timeline.append({ workspaceId: "ws-1", leadId: "lead-lgpd-1", kind: "imported", actor: "scout", correlationId: "c1" });

    // Simula a exclusão (mesmos passos da API): delete memória + embeddings.
    expect(await memory.delete("opp-lgpd-2")).toBe(true);
    expect(await cache.delete(key)).toBe(true);
    expect(await memory.get("opp-lgpd-2")).toBeUndefined();
    expect(await cache.get(key)).toBeUndefined();
    // Timeline/auditoria append-only: o evento permanece (sem PII nele).
    const events = await timeline.listByLead("ws-1", "lead-lgpd-1");
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe("imported");
  });
});

describe("ABS03-T05 — retenção configurável e purge auditado", () => {
  it("defaults: lead 730d, memória 365d, embedding 180d; timeline/consent = retenção legal (null)", () => {
    expect(DEFAULT_RETENTION_DAYS).toEqual({
      lead: 730,
      "opportunity-memory": 365,
      embedding: 180,
      timeline: null,
      consent: null,
    });
  });

  it("purge apaga só o expirado, registra PurgeRecord e nunca toca timeline/consent", async () => {
    const retention = new MemoryRetentionStore();
    const purgeStore = new MemoryPurgeStore();
    const memory = new MemoryOpportunityMemoryStore();
    const cache = new MemoryEmbeddingCache();
    await retention.set("ws-1", "opportunity-memory", 30);
    await retention.set("ws-1", "embedding", 30);
    await retention.set("ws-1", "lead", 30);

    // Memória "velha": exporta, reimporta com updatedAt antigo.
    await memory.append("opp-old", { agentId: "scout", kind: "note", text: "velha" });
    await memory.append("opp-new", { agentId: "scout", kind: "note", text: "nova" });
    const exported = JSON.parse(await memory.exportJson()) as { opportunityId: string; updatedAt: string }[];
    for (const row of exported) {
      if (row.opportunityId === "opp-old") row.updatedAt = new Date("2025-01-01T00:00:00.000Z").toISOString();
    }
    const memory2 = new MemoryOpportunityMemoryStore();
    await memory2.importJson(JSON.stringify(exported));
    // Embedding "velho": reimporta com updatedAt antigo via listEntries não —
    // usa o mapa interno através de importJson + manipulação de data é inviável;
    // então valida-se o purge de memória + lead e o skip de timeline/consent.
    const leads: Lead[] = [
      makeLead({ id: "lead-old", createdAt: new Date("2025-01-01T00:00:00.000Z").toISOString() }),
      makeLead({ id: "lead-new", createdAt: new Date().toISOString() }),
    ];
    const anonymized: string[] = [];
    const result = await purgeExpired({
      workspaceId: "ws-1",
      actor: "operator:tester",
      now: new Date("2026-12-06T00:00:00.000Z"),
      retention,
      purgeStore,
      memoryStore: memory2,
      embeddingCache: cache,
      listLeads: async () => leads,
      anonymizeLead: async (id) => {
        anonymized.push(id);
      },
    });
    expect(result.purged).toEqual(
      expect.arrayContaining([
        { dataType: "lead", count: 1 },
        { dataType: "opportunity-memory", count: 1 },
      ]),
    );
    expect(anonymized).toEqual(["lead-old"]);
    expect(await memory2.get("opp-old")).toBeUndefined();
    expect((await memory2.get("opp-new"))?.interactions[0]?.text).toBe("nova");
    expect(result.skippedLegalHold).toEqual(expect.arrayContaining(["timeline", "consent"]));
    const records = await purgeStore.list("ws-1");
    expect(records.length).toBe(2);
    expect(records.every((r) => r.actor === "operator:tester" && r.reason === "retencao-expirada")).toBe(true);
  });

  it("retentionDays inválido é recusado", async () => {
    const retention = new MemoryRetentionStore();
    await expect(retention.set("ws-1", "lead", -1)).rejects.toThrow("retentionDays");
    await expect(retention.set("ws-1", "lead", 1.5)).rejects.toThrow("retentionDays");
    await expect(retention.set("ws-1", "lead", null)).resolves.toMatchObject({ retentionDays: null });
  });
});

describe("ABS03-T04/T05 — tipos de export (sanidade)", () => {
  it("SubjectExport serializa como JSON legível", () => {
    const exp = buildSubjectExport({
      lead: makeLead(),
      opportunities: [],
      opportunityMemory: [],
      embeddings: [],
      consents: [] as ConsentRecord[],
      timeline: [] as TimelineEvent[],
    });
    const json = JSON.stringify(exp, null, 2);
    expect(JSON.parse(json).version).toBe("lgpd-export-v1");
    expect(json).toContain("titular@sintetico.local");
  });
});
