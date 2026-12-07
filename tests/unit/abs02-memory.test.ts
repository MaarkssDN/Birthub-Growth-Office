import { describe, expect, it } from "vitest";
import {
  MemoryOpportunityMemoryStore,
  sanitizeMemoryText,
  buildMemoryPromptContext,
  MEMORY_MAX_VERBATIM,
} from "@bgo/commercial";

describe("ABS02-T05 — memória comercial por oportunidade", () => {
  it("append versiona e getContext alimenta o prompt", async () => {
    const store = new MemoryOpportunityMemoryStore();
    const m1 = await store.append("opp-1", { agentId: "scout", kind: "agent-task", text: "dossiê coletado: Alfa ativa" });
    expect(m1.version).toBe(1);
    const m2 = await store.append("opp-1", { agentId: "beacon", kind: "agent-task", text: "rascunho criado" });
    expect(m2.version).toBe(2);
    const ctx = await store.getContext("opp-1");
    expect(ctx.version).toBe(2);
    expect(ctx.interactionCount).toBe(2);
    expect(ctx.text).toContain("Memória comercial (versão 2)");
    expect(ctx.text).toContain("dossiê coletado");
  });

  it("resumo rolante: além de 8 interações, antigas vão p/ summary e recentes ficam verbatim", async () => {
    const store = new MemoryOpportunityMemoryStore();
    for (let i = 1; i <= 10; i++) {
      await store.append("opp-2", { agentId: "scout", kind: "note", text: `interação ${i}` });
    }
    const mem = (await store.get("opp-2"))!;
    expect(mem.version).toBe(10);
    expect(mem.interactions).toHaveLength(MEMORY_MAX_VERBATIM);
    expect(mem.interactions[0]!.text).toBe("interação 3");
    expect(mem.summary).toContain("interação 1");
    expect(mem.summary).toContain("interação 2");
    expect(buildMemoryPromptContext(mem).text).toContain("Resumo anterior");
  });

  it("PII real NUNCA entra na memória: e-mail/telefone/CPF redigidos", async () => {
    const store = new MemoryOpportunityMemoryStore();
    await store.append("opp-3", {
      agentId: "scout",
      kind: "note",
      text: "contato joao@empresa.com.br tel 11987654321 cpf 123.456.789-09 anotado",
    });
    const mem = (await store.get("opp-3"))!;
    const joined = mem.interactions.map((i) => i.text).join(" ");
    expect(joined).not.toContain("joao@empresa.com.br");
    expect(joined).not.toContain("11987654321");
    expect(joined).not.toContain("123.456.789-09");
    expect(joined).toMatch(/\[e-mail redigido\]/);
    expect(joined).toMatch(/\[documento redigido\]/);
  });

  it("sanitizeMemoryText redige os três padrões", () => {
    const clean = sanitizeMemoryText("a@b.com e 11999998888 e 111.222.333-44");
    expect(clean).not.toMatch(/a@b\.com|11999998888|111\.222\.333-44/);
  });

  it("oportunidade sem memória retorna contexto vazio com versão 0", async () => {
    const store = new MemoryOpportunityMemoryStore();
    const ctx = await store.getContext("opp-inexistente");
    expect(ctx.version).toBe(0);
    expect(ctx.text).toContain("sem memória prévia");
  });

  it("export/import JSON preserva versões e interações", async () => {
    const store = new MemoryOpportunityMemoryStore();
    await store.append("opp-4", { agentId: "pledge", kind: "followup", text: "lembrete 24h" });
    const json = await store.exportJson();
    const store2 = new MemoryOpportunityMemoryStore();
    expect(await store2.importJson(json)).toBe(1);
    expect((await store2.get("opp-4"))!.version).toBe(1);
  });
});
