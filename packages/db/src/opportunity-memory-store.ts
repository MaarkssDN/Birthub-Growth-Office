import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./client";
import {
  buildMemoryPromptContext,
  condenseInteractions,
  sanitizeMemoryText,
  MEMORY_MAX_VERBATIM,
  type MemoryContext,
  type OpportunityMemory,
  type OpportunityMemoryStorePort,
} from "@bgo/commercial";

/**
 * Memória comercial persistida em tabela própria (ABS02, Onda 28).
 * Mesma semântica do MemoryOpportunityMemoryStore: últimas 8 interações
 * verbatim + condensado das antigas; PII redigida na entrada.
 */
export class PrismaOpportunityMemoryStore implements OpportunityMemoryStorePort {
  constructor(
    private client: PrismaClient = defaultPrisma(),
    private workspaceId: string = "birthub-growth",
  ) {}

  async get(opportunityId: string): Promise<OpportunityMemory | undefined> {
    const row = await this.client.opportunityMemory.findUnique({ where: { opportunityId } });
    // ABS04 (Onda 22): opportunityId é global; sem a checagem, leitura cross-tenant.
    if (!row || row.workspaceId !== this.workspaceId) return undefined;
    return {
      opportunityId: row.opportunityId,
      summary: row.summary,
      interactions: (row.interactions as unknown as OpportunityMemory["interactions"]) ?? [],
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async append(
    opportunityId: string,
    interaction: { agentId: string; kind: string; text: string; correlationId?: string },
  ): Promise<OpportunityMemory> {
    // ABS04: o upsert por opportunityId puro atualizaria a linha de outro
    // workspace se ela existisse — a checagem de dono vem antes.
    const raw = await this.client.opportunityMemory.findUnique({ where: { opportunityId } });
    if (raw && raw.workspaceId !== this.workspaceId) {
      throw new Error(`memória comercial pertence a outro workspace (opportunityId ${opportunityId})`);
    }
    const prev = await this.get(opportunityId);
    const clean = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      agentId: interaction.agentId,
      kind: interaction.kind,
      text: sanitizeMemoryText(interaction.text).slice(0, 2000),
      ...(interaction.correlationId !== undefined ? { correlationId: interaction.correlationId } : {}),
      at: new Date().toISOString(),
    };
    const all = [...(prev?.interactions ?? []), clean];
    let summary = prev?.summary ?? "";
    let verbatim = all;
    if (all.length > MEMORY_MAX_VERBATIM) {
      const overflow = all.slice(0, all.length - MEMORY_MAX_VERBATIM);
      const condensed = condenseInteractions(overflow);
      summary = summary ? `${summary} | ${condensed}` : condensed;
      verbatim = all.slice(all.length - MEMORY_MAX_VERBATIM);
    }
    const version = (prev?.version ?? 0) + 1;
    const row = await this.client.opportunityMemory.upsert({
      where: { opportunityId },
      create: {
        opportunityId,
        workspaceId: this.workspaceId,
        summary,
        interactions: verbatim as unknown as object,
        version,
      },
      update: { summary, interactions: verbatim as unknown as object, version },
    });
    return {
      opportunityId: row.opportunityId,
      summary: row.summary,
      interactions: (row.interactions as unknown as OpportunityMemory["interactions"]) ?? [],
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async getContext(opportunityId: string): Promise<MemoryContext> {
    return buildMemoryPromptContext(await this.get(opportunityId));
  }

  async exportJson(): Promise<string> {
    // ABS04: antes exportava as memórias de TODOS os workspaces (o purge
    // LGPD chegava a apagar memória alheia). Escopo: só este workspace.
    const rows = await this.client.opportunityMemory.findMany({ where: { workspaceId: this.workspaceId } });
    return JSON.stringify(
      rows.map((r) => ({
        opportunityId: r.opportunityId,
        summary: r.summary,
        interactions: r.interactions,
        version: r.version,
        updatedAt: r.updatedAt.toISOString(),
      })),
    );
  }

  async importJson(json: string): Promise<number> {
    const items = JSON.parse(json) as OpportunityMemory[];
    for (const m of items) {
      await this.client.opportunityMemory.upsert({
        where: { opportunityId: m.opportunityId },
        create: {
          opportunityId: m.opportunityId,
          workspaceId: this.workspaceId,
          summary: m.summary,
          interactions: m.interactions as unknown as object,
          version: m.version,
        },
        update: { summary: m.summary, interactions: m.interactions as unknown as object, version: m.version },
      });
    }
    return items.length;
  }

  async delete(opportunityId: string): Promise<boolean> {
    // ABS04: deleteMany por opportunityId puro apagaria a linha de outro workspace.
    const res = await this.client.opportunityMemory.deleteMany({
      where: { opportunityId, workspaceId: this.workspaceId },
    });
    return res.count > 0;
  }
}
