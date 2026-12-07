import { describe, expect, it } from "vitest";
import { Store, login } from "@bgo/commercial";

/**
 * GENESIS G03 — backup/restore do estado in-memory (export/import com SHA).
 * Regras: envelope versionado; SHA-256 do JSON canônico; restore recusado se
 * corrompido ou de outro workspace; sessões NUNCA entram no backup.
 */
describe("backup/restore do Store in-memory (GENESIS G03)", () => {
  async function seededStore() {
    const store = new Store();
    const lead = await store.createLead(
      {
        name: "Empresa Backup LTDA",
        email: "contato@backup-exemplo.com",
        company: "Empresa Backup LTDA",
        interest: "teste de backup",
        source: "synthetic",
        synthetic: true,
      } as never,
      "user_owner",
    );
    const mission = await store.createMission({
      goal: "validar restore",
      requester: "user_owner",
      correlationId: "corr-backup-test",
      createdBy: "user_owner",
    });
    return { store, lead, mission };
  }

  it("export → import restaura o estado (round-trip)", async () => {
    const { store, lead, mission } = await seededStore();
    const envelope = store.exportState();
    expect(envelope.format).toBe("bgo-state-backup-v1");
    expect(envelope.workspaceSlug).toBe("birthub-growth");
    expect(envelope.sha256).toMatch(/^[0-9a-f]{64}$/);

    const fresh = new Store();
    expect((await fresh.listLeads()).length).toBe(0);
    const summary = fresh.importState(envelope);
    expect(summary.leads).toBe(1);
    expect(summary.missions).toBe(1);
    const restored = await fresh.getLead(lead.id);
    expect(restored?.company).toBe("Empresa Backup LTDA");
    expect((await fresh.getMission(mission.id))?.goal).toBe("validar restore");
    // determinismo: exportar de novo gera o mesmo SHA (mesmo estado)
    expect(fresh.exportState().sha256).toBe(envelope.sha256);
  });

  it("envelope adulterado é recusado e o estado atual não muda", async () => {
    const { store } = await seededStore();
    const envelope = store.exportState();
    const tampered = JSON.parse(JSON.stringify(envelope)) as typeof envelope;
    tampered.state.leads[0]!.company = "Empresa Adulterada";
    expect(() => store.importState(tampered)).toThrow(/SHA-256 divergente/);
    expect((await store.listLeads())[0]?.company).toBe("Empresa Backup LTDA");
  });

  it("backup de outro workspace é recusado", async () => {
    const { store } = await seededStore();
    const envelope = store.exportState();
    const foreign = { ...envelope, workspaceSlug: "outro-workspace" };
    expect(() => store.importState(foreign)).toThrow(/outro workspace/);
  });

  it("formato desconhecido é recusado", async () => {
    const { store } = await seededStore();
    const bad = { ...store.exportState(), format: "bgo-state-backup-v9" } as never;
    expect(() => store.importState(bad)).toThrow(/formato desconhecido/);
  });

  it("sessões NÃO entram no backup (não ressuscitam após restore)", async () => {
    const prev = process.env.BGO_SEED_OWNER_PASSWORD;
    process.env.BGO_SEED_OWNER_PASSWORD = "bgo-teste-backup-123";
    try {
      const store = new Store();
      const res = await login(store, "owner@bgo.local", "bgo-teste-backup-123");
      expect(res.ok).toBe(true);
      const envelope = store.exportState();
      expect(JSON.stringify(envelope)).not.toContain(res.sessionToken ?? "impossivel-conter-token");
      const fresh = new Store();
      fresh.importState(envelope);
      // a sessão ativa não existe no store restaurado
      const sessions = (fresh as unknown as { sessions: Map<string, unknown> }).sessions;
      expect(sessions.size).toBe(0);
    } finally {
      if (prev === undefined) delete process.env.BGO_SEED_OWNER_PASSWORD;
      else process.env.BGO_SEED_OWNER_PASSWORD = prev;
    }
  });

  it("volatilidade honesta: um Store novo nasce vazio (G03-T07)", async () => {
    const { store } = await seededStore();
    expect((await store.listLeads()).length).toBe(1);
    const restarted = new Store();
    expect((await restarted.listLeads()).length).toBe(0);
    expect((await restarted.listMissions()).length).toBe(0);
  });
});
