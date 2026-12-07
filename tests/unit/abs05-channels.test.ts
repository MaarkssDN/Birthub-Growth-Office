import { describe, expect, it, beforeEach } from "vitest";
import {
  SupervisedChannels,
  MemoryChannelsStore,
  buildEmailPayload,
  buildWhatsappPayload,
} from "@bgo/commercial";

/** ABS05-T04 — Onda 26: canais supervisionados (dry-run real). */

const WS = "ws-test-abs05";

async function approved(ch: SupervisedChannels, recipient = "contato@empresa.example.com") {
  const a = await ch.requestApproval({
    workspaceId: WS, channel: "email", recipient, preview: "Olá, Empresa Alfa",
    subject: "Apresentação", templateKey: "tpl-1", templateVersion: 1,
    claimKeys: ["claim-name"], requestedBy: "user:op1",
  });
  return ch.decideApproval({ workspaceId: WS, approvalId: a.id, decision: "approved", decidedBy: "user:appr1" });
}

describe("ABS05-T04 — dry-run de e-mail: payload completo, nada enviado", () => {
  let ch: SupervisedChannels;
  beforeEach(() => {
    ch = new SupervisedChannels(new MemoryChannelsStore());
  });

  it("dry-run aprovado registra payload completo com sent=false e transport=none", async () => {
    const appr = await approved(ch);
    const rec = await ch.emailDryRun({
      workspaceId: WS, approvalId: appr.id, from: "sdr@birthub.example.com",
      to: "contato@empresa.example.com", subject: "Apresentação", textBody: "Olá, Empresa Alfa",
      requestedBy: "user:op1",
    });
    expect(rec.status).toBe("dry_run_recorded");
    expect(rec.sent).toBe(false);
    expect(rec.transport).toBe("none");
    expect(rec.mode).toBe("dry-run");
    const payload = rec.payload as ReturnType<typeof buildEmailPayload>;
    expect(payload.to).toBe("contato@empresa.example.com");
    expect(payload.subject).toBe("Apresentação");
    expect(payload.textBody).toContain("Empresa Alfa");
    expect(payload.htmlBody).toContain("<p>");
    expect(payload.headers["X-BGO-Dry-Run"]).toBe("true");
    expect(payload.messageId).toContain("@bgo.local");
    expect((await ch.listDryRuns(WS)).length).toBe(1);
  });

  it("sem aprovação humana a mensagem é bloqueada (nada enviado)", async () => {
    const pending = await ch.requestApproval({
      workspaceId: WS, channel: "email", recipient: "contato@empresa.example.com",
      preview: "Olá", templateKey: "tpl-1", templateVersion: 1, claimKeys: [], requestedBy: "user:op1",
    });
    const rec = await ch.emailDryRun({
      workspaceId: WS, approvalId: pending.id, from: "sdr@birthub.example.com",
      to: "contato@empresa.example.com", subject: "X", textBody: "Y", requestedBy: "user:op1",
    });
    expect(rec.status).toBe("blocked_unapproved");
    expect(rec.sent).toBe(false);
  });

  it("supressão global bloqueia antes de qualquer payload", async () => {
    const store = new MemoryChannelsStore();
    const ch2 = new SupervisedChannels(store);
    await store.addGlobalSuppression("optout@empresa.example.com");
    const appr = await approved(ch2, "optout@empresa.example.com");
    const rec = await ch2.emailDryRun({
      workspaceId: WS, approvalId: appr.id, from: "sdr@birthub.example.com",
      to: "optout@empresa.example.com", subject: "X", textBody: "Y", requestedBy: "user:op1",
    });
    expect(rec.status).toBe("blocked_suppressed");
    expect(rec.sent).toBe(false);
  });

  it("rate-limit por destinatário bloqueia o 4º dry-run na janela", async () => {
    const appr = await approved(ch);
    const base = {
      workspaceId: WS, approvalId: appr.id, from: "sdr@birthub.example.com",
      to: "contato@empresa.example.com", subject: "X", textBody: "Y", requestedBy: "user:op1",
    };
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await ch.emailDryRun(base));
    expect(results.slice(0, 3).map((r) => r.status)).toEqual(["dry_run_recorded", "dry_run_recorded", "dry_run_recorded"]);
    expect(results[3]?.status).toBe("blocked_rate_limit");
    expect(results[3]?.sent).toBe(false);
  });

  it("live é impossível: sem flag, sem claim ou sem humano — e mesmo com tudo, sem transporte", () => {
    expect(() => ch.requestLiveSend({ approvalId: "x", claimApproved: true, humanApprover: "user:appr1" })).toThrow("flag explícita");
    expect(() => ch.requestLiveSend({ approvalId: "x", claimApproved: false, humanApprover: "user:appr1", liveFlag: true })).toThrow("claim não aprovada");
    expect(() => ch.requestLiveSend({ approvalId: "x", claimApproved: true, liveFlag: true })).toThrow("aprovação humana");
    expect(() => ch.requestLiveSend({ approvalId: "x", claimApproved: true, humanApprover: "user:appr1", liveFlag: true })).toThrow("nenhum transporte");
  });
});

describe("ABS05-T04 — WhatsApp sandbox + fila de aprovação", () => {
  it("dry-run WhatsApp registra payload sandbox sem enviar; preview renderizado na aprovação", async () => {
    const store = new MemoryChannelsStore();
    const ch = new SupervisedChannels(store);
    const appr = await ch.requestApproval({
      workspaceId: WS, channel: "whatsapp", recipient: "+5511999990000",
      preview: "Olá Empresa Alfa, tudo bem?", templateKey: "tpl-wa-1", templateVersion: 2,
      claimKeys: ["claim-name"], requestedBy: "user:op1",
    });
    expect(appr.status).toBe("pending");
    expect(appr.preview).toContain("Empresa Alfa");
    await ch.decideApproval({ workspaceId: WS, approvalId: appr.id, decision: "approved", decidedBy: "user:appr1" });
    const rec = await ch.whatsappDryRun({
      workspaceId: WS, approvalId: appr.id, to: "+5511999990000",
      templateName: "apresentacao_v1", parameters: { nome: "Empresa Alfa" },
    });
    expect(rec.status).toBe("dry_run_recorded");
    expect(rec.sent).toBe(false);
    const payload = rec.payload as ReturnType<typeof buildWhatsappPayload>;
    expect(payload.templateName).toBe("apresentacao_v1");
    expect(payload.language).toBe("pt_BR");
    expect(payload.messageId.startsWith("wamid.")).toBe(true);
  });

  it("decisão duplicada é rejeitada; aprovação inexistente não decide", async () => {
    const ch = new SupervisedChannels(new MemoryChannelsStore());
    const appr = await approved(ch);
    await expect(
      ch.decideApproval({ workspaceId: WS, approvalId: appr.id, decision: "rejected", decidedBy: "user:appr1" }),
    ).rejects.toThrow("já decidida");
    await expect(
      ch.decideApproval({ workspaceId: WS, approvalId: "inexistente", decision: "approved", decidedBy: "user:appr1" }),
    ).rejects.toThrow("não encontrada");
  });
});
