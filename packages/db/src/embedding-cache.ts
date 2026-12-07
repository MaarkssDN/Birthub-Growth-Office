import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./client";

/** Mesmo valor de EMBEDDING_MODEL (@bgo/ai) — duplicado aqui p/ não criar dependência db→ai. */
export const EMBEDDING_MODEL = "bgo-hash-tfidf-v1";

/**
 * Cache de embeddings persistido em tabela própria (ABS02, Onda 17, ADR-001).
 * Implementa estruturalmente `EmbeddingCacheStore` de @bgo/ai (sem dependência
 * nova: packages/db não depende de @bgo/ai; a compatibilidade é provada em
 * teste por atribuição ao tipo da interface).
 */
export class PrismaEmbeddingCache {
  constructor(private client: PrismaClient = defaultPrisma()) {}

  async get(key: string): Promise<number[] | undefined> {
    const row = await this.client.embeddingCache.findUnique({ where: { key } });
    if (!row) return undefined;
    const v = row.vector as unknown;
    return Array.isArray(v) ? (v as number[]) : undefined;
  }

  async set(key: string, vector: number[], model: string = EMBEDDING_MODEL): Promise<void> {
    await this.client.embeddingCache.upsert({
      where: { key },
      create: { key, model, vector: vector as unknown as object },
      update: { model, vector: vector as unknown as object },
    });
  }

  async has(key: string): Promise<boolean> {
    return (await this.get(key)) !== undefined;
  }

  async size(): Promise<number> {
    return this.client.embeddingCache.count();
  }

  async exportJson(): Promise<string> {
    const rows = await this.client.embeddingCache.findMany();
    return JSON.stringify(rows.map((r) => [r.key, { vector: r.vector, model: r.model }]));
  }

  async importJson(json: string): Promise<number> {
    const entries = JSON.parse(json) as [string, { vector: number[]; model: string }][];
    for (const [key, v] of entries) await this.set(key, v.vector, v.model);
    return entries.length;
  }

  async delete(key: string): Promise<boolean> {
    const res = await this.client.embeddingCache.deleteMany({ where: { key } });
    return res.count > 0;
  }

  async listEntries(): Promise<{ key: string; model: string; updatedAt: string }[]> {
    const rows = await this.client.embeddingCache.findMany({ select: { key: true, model: true, updatedAt: true } });
    return rows.map((r) => ({ key: r.key, model: r.model, updatedAt: r.updatedAt.toISOString() }));
  }
}
