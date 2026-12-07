import { describe, expect, it } from "vitest";
import {
  MemoryTimelineStore,
  MemoryConsentStore,
  hasConsentForChannel,
  requireConsentForChannel,
  sanitizeMemoryText,
} from "@bgo/commercial";

describe("ABS03-T03 — timeline de relacionamento (append-only)", () => {
  it("registra a jornada importado → contatado → respondeu → opt-out em ordem", async () => {
    const tl = new MemoryTimelineStore();
    await tl.append({ workspaceId: "ws-1", leadId: "lead-1", opportunityId: "opp-1", kind: "imported", actor: "scout", correlationId: "c1" });
    await tl.append({ workspaceId: "ws-1", leadId: "lead-1", opportunityId: "opp-1", kind: "contacted", actor: "beacon", correlationId: "c2" });
    await tl.append({ workspaceId: "ws-1", leadId: "lead-1", opportunityId: "opp-1", kind: "responded", actor: "lead-1", correlationId: "c3" });
    await tl.append({ workspaceId: "ws-1", leadId: "lead-1", opportunityId: "opp-1", kind: "opt-out", actor: "lead-1", correlationId: "c4" });
    const byLead = await tl.listByLead("ws-1", "lead-1");
    expect(byLead.map((e) => e.kind)).toEqual(["imported", "contacted", "responded", "opt-out"]);
    const byOpp = await tl.listByOpportunity("ws-1", "opp-1");
    expect(byOpp).toHaveLength(4);
    expect(byLead[0]?.occurredAt).toBeDefined();
  });

  it("PII é redigida nos detalhes da timeline na entrada", async () => {
    const tl = new MemoryTimelineStore();
    const ev = await tl.append({
      workspaceId: "ws-1",
      leadId: "lead-2",
      kind: "contacted",
      actor: "beacon",
      details: { note: "ligar para joao@empresa.com.br tel 11987654321" },
      correlationId: "c5",
    });
    const details = ev.details as { note: string };
    expect(details.note).not.toContain("joao@empresa.com.br");
    expect(details.note).not.toContain("11987654321");
    expect(details.note).toContain("[e-mail redigido]");
  });

  it("o store não expõe update/delete (append-only por desenho)", () => {
    const tl = new MemoryTimelineStore();
    expect("update" in tl).toBe(false);
    expect("delete" in tl).toBe(false);
    expect("remove" in tl).toBe(false);
    expect(typeof sanitizeMemoryText).toBe("function");
  });
});

describe("ABS03-T05 — consentimento por canal com provenance", () => {
  it("último registro por canal vale; revogação derruba o gate", async () => {
    const store = new MemoryConsentStore();
    const prov = { source: "formulario-captura", actor: "lead-1", legalBasis: "consentimento", at: new Date().toISOString() };
    await store.record({ workspaceId: "ws-1", leadId: "lead-1", channel: "email", granted: true, provenance: prov });
    expect(await hasConsentForChannel(store, "ws-1", "lead-1", "email")).toBe(true);
    expect(await requireConsentForChannel(store, "ws-1", "lead-1", "email")).toEqual({ ok: true });
    // Canais são independentes: whatsapp nunca teve consentimento.
    expect(await hasConsentForChannel(store, "ws-1", "lead-1", "whatsapp")).toBe(false);
    expect(await requireConsentForChannel(store, "ws-1", "lead-1", "whatsapp")).toEqual({
      ok: false,
      reason: "sem registro de consentimento para o canal whatsapp",
    });
    // Revogação no mesmo milissegundo: seq desempata (regressão ABS03).
    await store.record({ workspaceId: "ws-1", leadId: "lead-1", channel: "email", granted: false, provenance: prov });
    expect(await hasConsentForChannel(store, "ws-1", "lead-1", "email")).toBe(false);
    expect(await requireConsentForChannel(store, "ws-1", "lead-1", "email")).toEqual({
      ok: false,
      reason: "consentimento revogado para o canal email",
    });
    const history = await store.listByLead("ws-1", "lead-1");
    expect(history).toHaveLength(2);
    expect(history[0]?.granted).toBe(true);
    expect(history[1]?.granted).toBe(false);
    expect(history[1]?.provenance.source).toBe("formulario-captura");
  });
});
