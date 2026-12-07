import { describe, expect, it } from "vitest";
import { buildApp } from "../../apps/api/src/app";
import { Store } from "@bgo/commercial";

/**
 * GENESIS G03 — rotas POST /api/admin/backup e /api/admin/restore.
 * Regras: owner apenas; só em modo memória (409 em modo postgres);
 * restore exige confirm:true e envelope íntegro (SHA-256).
 */
describe("admin backup/restore (GENESIS G03)", () => {
  const headersOwner = { "x-bgo-user": "user:owner_1", "x-bgo-role": "owner" };
  const headersOp = { "x-bgo-user": "user:operator_1", "x-bgo-role": "operator" };

  function memoryApp() {
    return buildApp({ store: new Store(), devAuth: true, persistence: "memory" });
  }

  it("backup → restore restaura leads (round-trip via API)", async () => {
    const app = memoryApp();
    const created = await app.inject({
      method: "POST",
      url: "/api/capture",
      headers: headersOp,
      payload: {
        name: "Empresa Restore LTDA",
        company: "Empresa Restore LTDA",
        email: "contato@restore-exemplo.com",
        interest: "teste de restore",
        source: "website_form",
        privacy: { noticeVersion: "lgpd-notice-v1", marketingOptIn: false, channels: ["email"] },
      },
    });
    expect(created.statusCode).toBe(201);

    const backup = await app.inject({ method: "POST", url: "/api/admin/backup", headers: headersOwner });
    expect(backup.statusCode).toBe(200);
    const envelope = backup.json().envelope as { format: string; sha256: string };
    expect(envelope.format).toBe("bgo-state-backup-v1");

    // novo app (estado vazio) restaura o backup
    const app2 = memoryApp();
    const empty = await app2.inject({ method: "GET", url: "/api/leads", headers: headersOwner });
    expect(empty.json().length ?? empty.json().total ?? 0).toBe(0);
    const restored = await app2.inject({
      method: "POST",
      url: "/api/admin/restore",
      headers: headersOwner,
      payload: { envelope, confirm: true },
    });
    expect(restored.statusCode).toBe(200);
    expect(restored.json().restored.leads).toBe(1);
    const leads = await app2.inject({ method: "GET", url: "/api/leads", headers: headersOwner });
    expect(JSON.stringify(leads.json())).toContain("Empresa Restore LTDA");
    await app.close();
    await app2.close();
  });

  it("sem sessão → 401; operator → 403", async () => {
    const app = buildApp({ store: new Store(), devAuth: false, persistence: "memory" });
    const noAuth = await app.inject({ method: "POST", url: "/api/admin/backup" });
    expect(noAuth.statusCode).toBe(401);
    await app.close();

    const app2 = memoryApp();
    const op = await app2.inject({ method: "POST", url: "/api/admin/backup", headers: headersOp });
    expect(op.statusCode).toBe(403);
    await app2.close();
  });

  it("restore sem confirm:true → 400; envelope adulterado → 409", async () => {
    const app = memoryApp();
    const backup = await app.inject({ method: "POST", url: "/api/admin/backup", headers: headersOwner });
    const envelope = backup.json().envelope as Record<string, unknown>;
    const noConfirm = await app.inject({
      method: "POST",
      url: "/api/admin/restore",
      headers: headersOwner,
      payload: { envelope },
    });
    expect(noConfirm.statusCode).toBe(400);
    const tampered = JSON.parse(JSON.stringify(envelope)) as Record<string, unknown>;
    ((tampered.state as { users: { name: string }[] }).users[0] as { name: string }).name = "Usuário Adulterado";
    const bad = await app.inject({
      method: "POST",
      url: "/api/admin/restore",
      headers: headersOwner,
      payload: { envelope: tampered, confirm: true },
    });
    expect(bad.statusCode).toBe(409);
    await app.close();
  });

  it("em modo postgres as rotas recusam com 409 (backup é via script)", async () => {
    const app = buildApp({ store: new Store(), devAuth: true, persistence: "postgres" });
    const res = await app.inject({ method: "POST", url: "/api/admin/backup", headers: headersOwner });
    expect(res.statusCode).toBe(409);
    await app.close();
  });
});
