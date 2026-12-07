import { describe, expect, it, beforeEach } from "vitest";
import {
  ClaimsLibrary,
  MemoryClaimsLibraryStore,
  diffTemplateVersions,
} from "@bgo/commercial";

/** ABS05-T02 — Onda 24: biblioteca de conteúdo e claims. */

const WS = "ws-test-abs05";

function lib() {
  return new ClaimsLibrary(new MemoryClaimsLibraryStore());
}

async function approvedClaim(l: ClaimsLibrary, key: string) {
  await l.createClaim({ workspaceId: WS, claimKey: key, text: `Texto da ${key}`, category: "feature", createdBy: "user:op1" });
  await l.transitionClaim({ workspaceId: WS, claimKey: key, to: "review", actor: "user:op1" });
  return l.transitionClaim({ workspaceId: WS, claimKey: key, to: "approved", actor: "user:appr1" });
}

async function approvedTemplate(l: ClaimsLibrary, key: string, claimKeys: string[]) {
  await l.createTemplate({
    workspaceId: WS, templateKey: key, personaId: "persona-01", offerId: "offer-01",
    channel: "email", subject: "Olá, {{razaoSocial}}", body: "Olá {{razaoSocial}}, {{claim:claim-name}}",
    claimKeys, createdBy: "user:op1",
  });
  await l.transitionTemplate({ workspaceId: WS, templateKey: key, to: "review", actor: "user:op1" });
  return l.transitionTemplate({ workspaceId: WS, templateKey: key, to: "approved", actor: "user:appr1" });
}

describe("ABS05-T02 — claims: workflow draft → review → approved/rejected", () => {
  let l: ClaimsLibrary;
  beforeEach(() => {
    l = lib();
  });

  it("cria em draft; transições inválidas são rejeitadas", async () => {
    const c = await l.createClaim({ workspaceId: WS, claimKey: "claim-a", text: "X", category: "feature", createdBy: "user:op1" });
    expect(c.status).toBe("draft");
    expect(c.version).toBe(1);
    await expect(l.transitionClaim({ workspaceId: WS, claimKey: "claim-a", to: "approved", actor: "user:op1" })).rejects.toThrow("transição inválida");
    const reviewed = await l.transitionClaim({ workspaceId: WS, claimKey: "claim-a", to: "review", actor: "user:op1" });
    expect(reviewed.status).toBe("review");
  });

  it("rejected registra motivo e permite voltar a draft", async () => {
    await l.createClaim({ workspaceId: WS, claimKey: "claim-b", text: "X", category: "pricing", createdBy: "user:op1" });
    const r = await l.transitionClaim({ workspaceId: WS, claimKey: "claim-b", to: "rejected", actor: "user:appr1", reason: "sem evidência" });
    expect(r.status).toBe("rejected");
    expect(r.rejectionReason).toBe("sem evidência");
    const d = await l.transitionClaim({ workspaceId: WS, claimKey: "claim-b", to: "draft", actor: "user:op1" });
    expect(d.status).toBe("draft");
  });

  it("edição cria nova versão imutável; a anterior fica no history", async () => {
    await l.createClaim({ workspaceId: WS, claimKey: "claim-c", text: "v1", category: "feature", createdBy: "user:op1" });
    const v2 = await l.updateClaim({ workspaceId: WS, claimKey: "claim-c", text: "v2 corrigido", updatedBy: "user:op1" });
    expect(v2.version).toBe(2);
    expect(v2.text).toBe("v2 corrigido");
    expect(v2.history).toHaveLength(1);
    expect(v2.history[0]?.version).toBe(1);
    expect(v2.history[0]?.text).toBe("v1");
  });

  it("claim approved é imutável (não aceita update direto)", async () => {
    await approvedClaim(l, "claim-d");
    await expect(l.updateClaim({ workspaceId: WS, claimKey: "claim-d", text: "tentativa", updatedBy: "user:op1" })).rejects.toThrow("imutável");
  });

  it("isolamento por workspace: claim de outro workspace não aparece", async () => {
    await l.createClaim({ workspaceId: WS, claimKey: "claim-e", text: "X", category: "feature", createdBy: "user:op1" });
    expect(await l.listClaims("ws-outro")).toEqual([]);
    expect((await l.listClaims(WS)).map((c) => c.claimKey)).toEqual(["claim-e"]);
  });
});

describe("ABS05-T02 — templates versionados + Beacon monta só de peças aprovadas", () => {
  let l: ClaimsLibrary;
  beforeEach(() => {
    l = lib();
  });

  it("template não aprova com claim pendente; aprova quando a claim aprova", async () => {
    await l.createClaim({ workspaceId: WS, claimKey: "claim-name", text: "Birthub 360°", category: "feature", createdBy: "user:op1" });
    await l.createTemplate({
      workspaceId: WS, templateKey: "tpl-1", personaId: "persona-01", offerId: "offer-01",
      channel: "email", body: "Olá {{razaoSocial}}, {{claim:claim-name}}", claimKeys: ["claim-name"], createdBy: "user:op1",
    });
    await l.transitionTemplate({ workspaceId: WS, templateKey: "tpl-1", to: "review", actor: "user:op1" });
    await expect(l.transitionTemplate({ workspaceId: WS, templateKey: "tpl-1", to: "approved", actor: "user:appr1" })).rejects.toThrow("claim-name");
    await l.transitionClaim({ workspaceId: WS, claimKey: "claim-name", to: "review", actor: "user:op1" });
    await l.transitionClaim({ workspaceId: WS, claimKey: "claim-name", to: "approved", actor: "user:appr1" });
    const ok = await l.transitionTemplate({ workspaceId: WS, templateKey: "tpl-1", to: "approved", actor: "user:appr1" });
    expect(ok.status).toBe("approved");
  });

  it("Beacon gera rascunho = template aprovado + dossiê; rastreia claims/template", async () => {
    await approvedClaim(l, "claim-name");
    await approvedTemplate(l, "tpl-2", ["claim-name"]);
    const draft = await l.buildBeaconDraft({
      workspaceId: WS, opportunityId: "opp-1", templateKey: "tpl-2",
      dossier: { razaoSocial: "Empresa Alfa LTDA" }, createdBy: "user:beacon",
    });
    expect(draft.body).toContain("Empresa Alfa LTDA");
    expect(draft.body).toContain("[claim:claim-name]");
    expect(draft.templateKey).toBe("tpl-2");
    expect(draft.templateVersion).toBe(1);
    expect(draft.claimKeys).toEqual(["claim-name"]);
    expect(draft.claimVersions["claim-name"]).toBe(1);
    expect(draft.dossierFields).toContain("razaoSocial");
  });

  it("zero claim PENDENTE em rascunho: template em draft bloqueia a peça", async () => {
    await approvedClaim(l, "claim-name");
    await l.createTemplate({
      workspaceId: WS, templateKey: "tpl-3", personaId: "persona-01", offerId: "offer-01",
      channel: "email", body: "Olá {{razaoSocial}}", claimKeys: ["claim-name"], createdBy: "user:op1",
    });
    await expect(
      l.buildBeaconDraft({ workspaceId: WS, opportunityId: "opp-1", templateKey: "tpl-3", dossier: { razaoSocial: "Alfa" }, createdBy: "user:beacon" }),
    ).rejects.toThrow("não está approved");
  });

  it("rascunho bloqueia quando campo do dossiê está ausente", async () => {
    await approvedClaim(l, "claim-name");
    await approvedTemplate(l, "tpl-4", ["claim-name"]);
    await expect(
      l.buildBeaconDraft({ workspaceId: WS, opportunityId: "opp-1", templateKey: "tpl-4", dossier: {}, createdBy: "user:beacon" }),
    ).rejects.toThrow("campo do dossiê sem valor: razaoSocial");
  });

  it("diff de versões de template mostra added/removed", () => {
    const diff = diffTemplateVersions("Olá {{razaoSocial}}\nLinha antiga", "Olá {{razaoSocial}}\nLinha nova");
    expect(diff.unchanged).toEqual(["Olá {{razaoSocial}}"]);
    expect(diff.removed).toEqual(["Linha antiga"]);
    expect(diff.added).toEqual(["Linha nova"]);
  });
});
