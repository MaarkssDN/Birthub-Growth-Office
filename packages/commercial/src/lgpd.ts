import { randomUUID } from "node:crypto";
import type { Lead, Opportunity } from "@bgo/contracts";
import type { EmbeddingCacheStore } from "@bgo/ai";
import type { OpportunityMemory, OpportunityMemoryStorePort } from "./opportunity-memory";
import type { ConsentRecord } from "./consent";
import type { TimelineEvent } from "./timeline";

/**
 * Direitos do titular (LGPD) — Onda 20 (ABSOLUTE ABS03).
 *
 * - Exportação: agrega TODOS os dados do titular (contato, oportunidades,
 *   OpportunityMemory, EmbeddingCache, consentimentos, timeline) num JSON
 *   legível. A completude é provada em teste contra as tabelas-fonte.
 * - Correção: patch de campos do lead, com timeline `correction` + audit.
 * - Exclusão: ANONIMIZAÇÃO, não apagamento físico — o lead perde os
 *   identificadores (nome/e-mail/telefone/empresa/interesse), a memória e
 *   os embeddings do titular são apagados, e a timeline/auditoria
 *   append-only é PRESERVADA (com PII redigida), como exige a base legal
 *   de cumprimento de obrigação e o desenho de auditoria do projeto.
 * - Retenção: configurável por tipo de dado; `null` = retenção legal
 *   (timeline, consentimento e auditoria nunca são purgados
 *   automaticamente). O purge é auditado (PurgeRecord).
 */

// ---------------------------------------------------------------------------
// Exportação
// ---------------------------------------------------------------------------

export interface SubjectExport {
  version: "lgpd-export-v1";
  exportedAt: string;
  lead: Lead;
  opportunities: Opportunity[];
  opportunityMemory: OpportunityMemory[];
  embeddings: { key: string; model: string }[];
  consents: ConsentRecord[];
  timeline: TimelineEvent[];
  /** contadores de origem, para conferência de completude */
  counts: {
    opportunities: number;
    opportunityMemory: number;
    embeddings: number;
    consents: number;
    timeline: number;
  };
}

export function buildSubjectExport(input: {
  lead: Lead;
  opportunities: Opportunity[];
  opportunityMemory: OpportunityMemory[];
  embeddings: { key: string; model: string }[];
  consents: ConsentRecord[];
  timeline: TimelineEvent[];
}): SubjectExport {
  return {
    version: "lgpd-export-v1",
    exportedAt: new Date().toISOString(),
    lead: input.lead,
    opportunities: input.opportunities,
    opportunityMemory: input.opportunityMemory,
    embeddings: input.embeddings,
    consents: input.consents,
    timeline: input.timeline,
    counts: {
      opportunities: input.opportunities.length,
      opportunityMemory: input.opportunityMemory.length,
      embeddings: input.embeddings.length,
      consents: input.consents.length,
      timeline: input.timeline.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Exclusão (anonimização)
// ---------------------------------------------------------------------------

export const ANONYMIZED_NAME = "[titular anonimizado]";
export const ANONYMIZED_COMPANY = "[empresa anonimizada]";

/** Patch de anonimização do lead — preserva id/workspace/provenance/status. */
export function anonymizeLeadPatch(): Partial<Lead> {
  return {
    name: ANONYMIZED_NAME,
    email: undefined,
    phone: undefined,
    company: ANONYMIZED_COMPANY,
    interest: undefined,
    suppressedAt: new Date().toISOString(),
    status: "suppressed",
    dedupKey: undefined,
  };
}

/** Campos que a correção do titular pode alterar (whitelist explícita). */
export const CORRECTABLE_LEAD_FIELDS = ["name", "email", "phone", "company", "interest"] as const;
export type CorrectableLeadField = (typeof CORRECTABLE_LEAD_FIELDS)[number];

export function validateCorrectionPatch(patch: Record<string, unknown>): { ok: true; patch: Partial<Lead> } | { ok: false; error: string } {
  const keys = Object.keys(patch);
  if (keys.length === 0) return { ok: false, error: "correção vazia" };
  for (const k of keys) {
    if (!(CORRECTABLE_LEAD_FIELDS as readonly string[]).includes(k)) {
      return { ok: false, error: `campo não corrigível pelo titular: ${k}` };
    }
    if (typeof patch[k] !== "string" || !(patch[k] as string).trim()) {
      return { ok: false, error: `campo ${k} deve ser string não vazia` };
    }
  }
  if (typeof patch.email === "string" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email)) {
    return { ok: false, error: "e-mail inválido" };
  }
  return { ok: true, patch: patch as Partial<Lead> };
}

// ---------------------------------------------------------------------------
// Retenção + purge auditado
// ---------------------------------------------------------------------------

export const RETENTION_DATA_TYPES = ["lead", "opportunity-memory", "embedding", "timeline", "consent"] as const;
export type RetentionDataType = (typeof RETENTION_DATA_TYPES)[number];

/** Padrões (dias). timeline/consent = null (retenção legal, nunca purgados). */
export const DEFAULT_RETENTION_DAYS: Record<RetentionDataType, number | null> = {
  lead: 730,
  "opportunity-memory": 365,
  embedding: 180,
  timeline: null,
  consent: null,
};

export interface RetentionPolicy {
  workspaceId: string;
  dataType: RetentionDataType;
  /** null = retenção legal (nunca purgado automaticamente) */
  retentionDays: number | null;
  updatedAt: string;
}

export interface RetentionStorePort {
  get(workspaceId: string, dataType: RetentionDataType): Promise<RetentionPolicy>;
  set(workspaceId: string, dataType: RetentionDataType, retentionDays: number | null): Promise<RetentionPolicy>;
  list(workspaceId: string): Promise<RetentionPolicy[]>;
}

export class MemoryRetentionStore implements RetentionStorePort {
  private map = new Map<string, RetentionPolicy>();

  async get(workspaceId: string, dataType: RetentionDataType): Promise<RetentionPolicy> {
    const found = this.map.get(`${workspaceId}:${dataType}`);
    if (found) return found;
    return { workspaceId, dataType, retentionDays: DEFAULT_RETENTION_DAYS[dataType], updatedAt: new Date().toISOString() };
  }

  async set(workspaceId: string, dataType: RetentionDataType, retentionDays: number | null): Promise<RetentionPolicy> {
    if (retentionDays !== null && (!Number.isInteger(retentionDays) || retentionDays < 0)) {
      throw new Error("retentionDays deve ser inteiro >= 0 ou null (retenção legal)");
    }
    const policy: RetentionPolicy = { workspaceId, dataType, retentionDays, updatedAt: new Date().toISOString() };
    this.map.set(`${workspaceId}:${dataType}`, policy);
    return policy;
  }

  async list(workspaceId: string): Promise<RetentionPolicy[]> {
    return RETENTION_DATA_TYPES.map((dataType) => {
      const found = this.map.get(`${workspaceId}:${dataType}`);
      return found ?? { workspaceId, dataType, retentionDays: DEFAULT_RETENTION_DAYS[dataType], updatedAt: new Date().toISOString() };
    });
  }
}

export interface PurgeRecord {
  id: string;
  workspaceId: string;
  dataType: RetentionDataType;
  subjectRef?: string;
  purgedCount: number;
  actor: string;
  reason: string;
  occurredAt: string;
}

export interface PurgeStorePort {
  record(input: {
    workspaceId: string;
    dataType: RetentionDataType;
    subjectRef?: string;
    purgedCount: number;
    actor: string;
    reason: string;
  }): Promise<PurgeRecord>;
  list(workspaceId: string): Promise<PurgeRecord[]>;
}

export class MemoryPurgeStore implements PurgeStorePort {
  private records: PurgeRecord[] = [];

  async record(input: {
    workspaceId: string;
    dataType: RetentionDataType;
    subjectRef?: string;
    purgedCount: number;
    actor: string;
    reason: string;
  }): Promise<PurgeRecord> {
    const rec: PurgeRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      dataType: input.dataType,
      ...(input.subjectRef !== undefined ? { subjectRef: input.subjectRef } : {}),
      purgedCount: input.purgedCount,
      actor: input.actor,
      reason: input.reason,
      occurredAt: new Date().toISOString(),
    };
    this.records.push(rec);
    return rec;
  }

  async list(workspaceId: string): Promise<PurgeRecord[]> {
    return this.records.filter((r) => r.workspaceId === workspaceId);
  }
}

export interface PurgeResult {
  purged: { dataType: RetentionDataType; count: number }[];
  skippedLegalHold: RetentionDataType[];
  records: PurgeRecord[];
}

/**
 * Purge por retenção: apaga/anomiza o que expirou e REGISTRA cada lote
 * em PurgeRecord (auditado). Timeline e consentimento têm retenção legal
 * (null) e são sempre pulados — nunca apagados automaticamente.
 *
 * `leadAnonymizer` é a função que anonimiza um lead expirado (a API passa
 * `store.updateLead` com `anonymizeLeadPatch`); `listLeads` vem do StorePort.
 */
export async function purgeExpired(input: {
  workspaceId: string;
  actor: string;
  now?: Date;
  retention: RetentionStorePort;
  purgeStore: PurgeStorePort;
  memoryStore: OpportunityMemoryStorePort;
  embeddingCache: EmbeddingCacheStore;
  listLeads: () => Promise<Lead[]>;
  anonymizeLead: (leadId: string) => Promise<void>;
  reason?: string;
}): Promise<PurgeResult> {
  const now = input.now ?? new Date();
  const reason = input.reason ?? "retencao-expirada";
  const purged: { dataType: RetentionDataType; count: number }[] = [];
  const skippedLegalHold: RetentionDataType[] = [];
  const records: PurgeRecord[] = [];

  const expired = (retentionDays: number | null, updatedAt: string): boolean => {
    if (retentionDays === null) return false;
    const ageMs = now.getTime() - new Date(updatedAt).getTime();
    return ageMs > retentionDays * 24 * 60 * 60 * 1000;
  };

  for (const dataType of RETENTION_DATA_TYPES) {
    const policy = await input.retention.get(input.workspaceId, dataType);
    if (policy.retentionDays === null) {
      skippedLegalHold.push(dataType);
      continue;
    }
    let count = 0;
    if (dataType === "lead") {
      for (const lead of await input.listLeads()) {
        if (lead.status === "suppressed" && lead.suppressedAt !== undefined) continue;
        if (expired(policy.retentionDays, lead.createdAt)) {
          await input.anonymizeLead(lead.id);
          count += 1;
        }
      }
    } else if (dataType === "opportunity-memory") {
      const rows = JSON.parse(await input.memoryStore.exportJson()) as OpportunityMemory[];
      for (const row of rows) {
        if (expired(policy.retentionDays, row.updatedAt)) {
          await input.memoryStore.delete(row.opportunityId);
          count += 1;
        }
      }
    } else if (dataType === "embedding") {
      for (const entry of await input.embeddingCache.listEntries()) {
        if (expired(policy.retentionDays, entry.updatedAt)) {
          await input.embeddingCache.delete(entry.key);
          count += 1;
        }
      }
    }
    if (count > 0) {
      purged.push({ dataType, count });
      records.push(
        await input.purgeStore.record({
          workspaceId: input.workspaceId,
          dataType,
          purgedCount: count,
          actor: input.actor,
          reason,
        }),
      );
    }
  }
  return { purged, skippedLegalHold, records };
}
