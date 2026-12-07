import { describe, expect, it, beforeAll, afterAll } from "vitest";
import {
  startTestPostgres,
  stopTestPostgres,
} from "../helpers/pglite-test-db";
import {
  PrismaEmbeddingCache,
  PrismaOpportunityMemoryStore,
  prisma,
} from "@bgo/db";
import {
  embedText,
  embeddingCacheKey,
  type EmbeddingCacheStore,
} from "@bgo/ai";

/**
 * ABS02-T03/T05 — persistência real das tabelas próprias (PGlite):
 * EmbeddingCache e OpportunityMemory sobrevivem a nova instância do store.
 * Porta dedicada 5445 (vitest roda arquivos em paralelo).
 */
beforeAll(async () => {
  await startTestPostgres(5445);
}, 120000);

afterAll(async () => {
  await stopTestPostgres();
});

describe("ABS02 — PrismaEmbeddingCache (tabela própria, ADR-001)", () => {
  it("set/get round-trip; compatível com a interface EmbeddingCacheStore", async () => {
    const cache: EmbeddingCacheStore = new PrismaEmbeddingCache(prisma());
    const key = embeddingCacheKey("software gestao comercial");
    expect(await cache.get(key)).toBeUndefined();
    const vec = embedText("software gestao comercial");
    await cache.set(key, vec);
    expect(await cache.has(key)).toBe(true);
    const back = await cache.get(key);
    expect(back).toHaveLength(256);
    expect(back!.map((v) => Math.round(v * 1e6))).toEqual(vec.map((v) => Math.round(v * 1e6)));
    expect(await cache.size()).toBeGreaterThanOrEqual(1);
  });

  it("export/import JSON entre instâncias preserva o vetor", async () => {
    const cache = new PrismaEmbeddingCache(prisma());
    const key = embeddingCacheKey("logistica transporte frota");
    await cache.set(key, embedText("logistica transporte frota"));
    const json = await cache.exportJson();
    const cache2 = new PrismaEmbeddingCache(prisma());
    const n = await cache2.importJson(json);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(await cache2.get(key)).toBeDefined();
  });
});

describe("ABS02 — PrismaOpportunityMemoryStore (tabela própria)", () => {
  it("append versiona e persiste; nova instância lê a mesma memória", async () => {
    const store = new PrismaOpportunityMemoryStore(prisma(), "birthub-growth");
    const m1 = await store.append("opp-pg-1", { agentId: "scout", kind: "agent-task", text: "dossiê coletado" });
    expect(m1.version).toBe(1);
    await store.append("opp-pg-1", { agentId: "beacon", kind: "agent-task", text: "rascunho criado" });
    const store2 = new PrismaOpportunityMemoryStore(prisma(), "birthub-growth");
    const back = await store2.get("opp-pg-1");
    expect(back!.version).toBe(2);
    expect(back!.interactions).toHaveLength(2);
    const ctx = await store2.getContext("opp-pg-1");
    expect(ctx.version).toBe(2);
    expect(ctx.text).toContain("dossiê coletado");
  });

  it("PII é redigida antes de persistir", async () => {
    const store = new PrismaOpportunityMemoryStore(prisma(), "birthub-growth");
    await store.append("opp-pg-2", { agentId: "scout", kind: "note", text: "contato joao@empresa.com.br anotado" });
    const back = await store.get("opp-pg-2");
    expect(back!.interactions[0]!.text).not.toContain("joao@empresa.com.br");
    expect(back!.interactions[0]!.text).toContain("[e-mail redigido]");
  });
});
