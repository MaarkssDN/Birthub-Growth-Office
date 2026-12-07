import { describe, expect, it } from "vitest";
import {
  applyWorkspaceConfigUpdate,
  defaultWorkspaceConfig,
  MemoryWorkspaceConfigStore,
  validateWorkspaceConfig,
} from "@bgo/commercial";

/** ABS04-T03 — config por workspace (Onda 22): validação, update, persistência em memória. */

describe("ABS04 — config por workspace (Onda 22)", () => {
  it("default: sem restrição de providers, sem teto", () => {
    const c = defaultWorkspaceConfig("ws-a", "user:owner_1");
    expect(c).toMatchObject({ workspaceId: "ws-a", allowedProviders: [], budgets: {}, updatedBy: "user:owner_1" });
  });

  it("validação recusa provider desconhecido, duplicado, orçamento negativo e mensal < diário", () => {
    expect(validateWorkspaceConfig({ allowedProviders: ["groq", "gemini"] })).toEqual([]);
    expect(validateWorkspaceConfig({ allowedProviders: ["openai"] })).toContain(
      "provider desconhecido em allowedProviders: openai",
    );
    expect(validateWorkspaceConfig({ allowedProviders: ["groq", "groq"] })).toContain(
      "provider duplicado em allowedProviders: groq",
    );
    expect(validateWorkspaceConfig({ allowedProviders: [""] })).toContain("allowedProviders contém valor vazio");
    expect(validateWorkspaceConfig({ budgets: { dailyUnits: -1 } })).toContain("budgets.dailyUnits deve ser >= 0");
    expect(validateWorkspaceConfig({ budgets: { dailyUnits: 100, monthlyUnits: 50 } })).toContain(
      "budgets.monthlyUnits não pode ser menor que budgets.dailyUnits",
    );
    expect(validateWorkspaceConfig({ budgets: { dailyUnits: 100, monthlyUnits: 1000 } })).toEqual([]);
    expect(validateWorkspaceConfig({ icpProfileId: "  " })).toContain("icpProfileId não pode ser vazio");
  });

  it("update parcial preserva o resto e troca updatedBy/updatedAt", () => {
    const current = {
      ...defaultWorkspaceConfig("ws-a", "u1"),
      allowedProviders: ["groq"],
      budgets: { dailyUnits: 10 },
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const next = applyWorkspaceConfigUpdate(current, { budgets: { monthlyUnits: 500 } }, "u2");
    expect(next.allowedProviders).toEqual(["groq"]);
    expect(next.budgets).toEqual({ monthlyUnits: 500 });
    expect(next.updatedBy).toBe("u2");
    expect(next.updatedAt).not.toBe(current.updatedAt);
  });

  it("memory store: get/upsert por workspace, sem vazar entre workspaces", async () => {
    const store = new MemoryWorkspaceConfigStore();
    expect(await store.get("ws-a")).toBeUndefined();
    await store.upsert({ ...defaultWorkspaceConfig("ws-a", "u1"), allowedProviders: ["groq"], budgets: { dailyUnits: 5 } });
    await store.upsert({ ...defaultWorkspaceConfig("ws-b", "u1"), allowedProviders: ["gemini"] });
    expect((await store.get("ws-a"))?.allowedProviders).toEqual(["groq"]);
    expect((await store.get("ws-b"))?.allowedProviders).toEqual(["gemini"]);
    expect((await store.get("ws-a"))?.budgets).toEqual({ dailyUnits: 5 });
  });
});
