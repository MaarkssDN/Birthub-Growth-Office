import { describe, expect, it } from "vitest";
import { Store, login } from "@bgo/commercial";

/**
 * GENESIS G02 — login em modo memória.
 * Antes: o seed usava "seed-no-real-auth" e o login era impossível em memória.
 * Depois: com BGO_SEED_OWNER_PASSWORD definida, owner/approver recebem hash
 * scrypt real e o login funciona; sem ela, o login falha (fail-closed, sem
 * senha padrão). A senha de teste é sintética e existe só neste arquivo.
 */
describe("login em modo memória (GENESIS G02)", () => {
  it("com BGO_SEED_OWNER_PASSWORD: owner e approver logam", async () => {
    const prev = process.env.BGO_SEED_OWNER_PASSWORD;
    process.env.BGO_SEED_OWNER_PASSWORD = "bgo-teste-memoria-123";
    try {
      const store = new Store();
      const owner = await login(store, "owner@bgo.local", "bgo-teste-memoria-123");
      expect(owner.ok).toBe(true);
      expect(owner.user?.role).toBe("owner");
      const approver = await login(store, "approver@bgo.local", "bgo-teste-memoria-123");
      expect(approver.ok).toBe(true);
      expect(approver.user?.role).toBe("approver");
      const wrong = await login(store, "owner@bgo.local", "senha-errada");
      expect(wrong.ok).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.BGO_SEED_OWNER_PASSWORD;
      else process.env.BGO_SEED_OWNER_PASSWORD = prev;
    }
  });

  it("sem BGO_SEED_OWNER_PASSWORD: login do seed falha (fail-closed)", async () => {
    const prev = process.env.BGO_SEED_OWNER_PASSWORD;
    delete process.env.BGO_SEED_OWNER_PASSWORD;
    try {
      const store = new Store();
      const res = await login(store, "owner@bgo.local", "qualquer-senha");
      expect(res.ok).toBe(false);
      expect(res.reason).toBe("invalid_credentials");
    } finally {
      if (prev !== undefined) process.env.BGO_SEED_OWNER_PASSWORD = prev;
    }
  });
});
