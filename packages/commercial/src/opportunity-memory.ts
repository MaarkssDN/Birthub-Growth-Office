import { randomUUID } from "node:crypto";

/**
 * Memória comercial por oportunidade — Onda 28 (ABSOLUTE ABS02).
 *
 * Resumo rolante de interações alimenta os prompts dos agentes; exemplos
 * few-shot aprovados entram no prompt versionado (prompts.ts).
 *
 * Regras invioláveis:
 * - NUNCA inclui PII real: e-mail, telefone e CPF são redigidos na entrada
 *   (só dados sintéticos entram na memória).
 * - Toda inferência registra qual memória/versão usou (memoryVersion no
 *   AgentTaskResult e no step da missão).
 * - Resumo rolante: últimas 8 interações verbatim + condensado das antigas.
 */

export interface MemoryInteraction {
  id: string;
  agentId: string;
  kind: string;
  text: string;
  correlationId?: string;
  at: string;
}

export interface OpportunityMemory {
  opportunityId: string;
  summary: string;
  interactions: MemoryInteraction[];
  version: number;
  updatedAt: string;
}

export interface MemoryContext {
  text: string;
  version: number;
  interactionCount: number;
}

export const MEMORY_MAX_VERBATIM = 8;
export const MEMORY_SUMMARY_CHARS = 120;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(\+?55\s?)?(\(?\d{2}\)?\s?)?\d{4,5}[-.\s]?\d{4}/g;
const CPF_RE = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{11}\b/g;

/** Redige PII antes de persistir qualquer texto na memória. */
export function sanitizeMemoryText(text: string): string {
  return text.replace(EMAIL_RE, "[e-mail redigido]").replace(CPF_RE, "[documento redigido]").replace(PHONE_RE, "[telefone redigido]");
}

export interface OpportunityMemoryStorePort {
  get(opportunityId: string): Promise<OpportunityMemory | undefined>;
  append(
    opportunityId: string,
    interaction: { agentId: string; kind: string; text: string; correlationId?: string },
  ): Promise<OpportunityMemory>;
  getContext(opportunityId: string): Promise<MemoryContext>;
  exportJson(): Promise<string>;
  importJson(json: string): Promise<number>;
  /** LGPD (Onda 20): apaga a memória da oportunidade (exclusão do titular / purge). */
  delete(opportunityId: string): Promise<boolean>;
}

/** Condena interações antigas num resumo de uma linha cada (cap 120 chars). */
export function condenseInteractions(interactions: MemoryInteraction[]): string {
  return interactions
    .map((i) => `[${i.agentId}/${i.kind}] ${i.text.slice(0, MEMORY_SUMMARY_CHARS)}`)
    .join(" | ");
}

export function buildMemoryPromptContext(memory: OpportunityMemory | undefined): MemoryContext {
  if (!memory || memory.interactions.length === 0) {
    return { text: "(sem memória prévia desta oportunidade)", version: memory?.version ?? 0, interactionCount: 0 };
  }
  const recent = memory.interactions
    .slice(-MEMORY_MAX_VERBATIM)
    .map((i) => `- [${i.agentId}] ${i.text}`)
    .join("\n");
  const text =
    `Memória comercial (versão ${memory.version}):\n` +
    (memory.summary ? `Resumo anterior: ${memory.summary}\n` : "") +
    `Interações recentes:\n${recent}`;
  return { text, version: memory.version, interactionCount: memory.interactions.length };
}

/** Implementação em memória (testes + API sem Postgres; ver PrismaOpportunityMemoryStore em @bgo/db). */
export class MemoryOpportunityMemoryStore implements OpportunityMemoryStorePort {
  private map = new Map<string, OpportunityMemory>();

  async get(opportunityId: string): Promise<OpportunityMemory | undefined> {
    return this.map.get(opportunityId);
  }

  async append(
    opportunityId: string,
    interaction: { agentId: string; kind: string; text: string; correlationId?: string },
  ): Promise<OpportunityMemory> {
    const clean: MemoryInteraction = {
      id: randomUUID(),
      agentId: interaction.agentId,
      kind: interaction.kind,
      text: sanitizeMemoryText(interaction.text).slice(0, 2000),
      ...(interaction.correlationId !== undefined ? { correlationId: interaction.correlationId } : {}),
      at: new Date().toISOString(),
    };
    const prev = this.map.get(opportunityId);
    const all = [...(prev?.interactions ?? []), clean];
    let summary = prev?.summary ?? "";
    let verbatim = all;
    if (all.length > MEMORY_MAX_VERBATIM) {
      const overflow = all.slice(0, all.length - MEMORY_MAX_VERBATIM);
      const condensed = condenseInteractions(overflow);
      summary = summary ? `${summary} | ${condensed}` : condensed;
      verbatim = all.slice(all.length - MEMORY_MAX_VERBATIM);
    }
    const next: OpportunityMemory = {
      opportunityId,
      summary,
      interactions: verbatim,
      version: (prev?.version ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    this.map.set(opportunityId, next);
    return next;
  }

  async getContext(opportunityId: string): Promise<MemoryContext> {
    return buildMemoryPromptContext(await this.get(opportunityId));
  }

  async exportJson(): Promise<string> {
    return JSON.stringify([...this.map.values()]);
  }

  async importJson(json: string): Promise<number> {
    const items = JSON.parse(json) as OpportunityMemory[];
    for (const m of items) this.map.set(m.opportunityId, m);
    return items.length;
  }

  async delete(opportunityId: string): Promise<boolean> {
    return this.map.delete(opportunityId);
  }
}
