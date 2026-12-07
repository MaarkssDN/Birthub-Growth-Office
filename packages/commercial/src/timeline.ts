import { randomUUID } from "node:crypto";
import { sanitizeMemoryText } from "./opportunity-memory";

/**
 * Timeline de relacionamento — Onda 20 (ABSOLUTE ABS03).
 *
 * Uma linha por interação do lead/oportunidade (importado, contatado,
 * respondeu, opt-out, ...). Persistida e auditável.
 *
 * Append-only por desenho: o store NÃO expõe update/delete — a exclusão
 * LGPD anonimiza o titular e redige PII nos detalhes, sem apagar eventos.
 * PII é redigida na entrada (sanitizeMemoryText) como na memória comercial.
 */

export const TIMELINE_KINDS = [
  "imported",
  "contacted",
  "responded",
  "opt-out",
  "draft_created",
  "draft_approved",
  "followup_scheduled",
  "followup_due",
  "followup_blocked",
  "export",
  "correction",
  "deletion",
  "consent_granted",
  "consent_revoked",
  "purge",
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

export interface TimelineEvent {
  id: string;
  workspaceId: string;
  opportunityId?: string;
  leadId?: string;
  kind: TimelineKind;
  actor: string;
  details?: Record<string, unknown>;
  correlationId: string;
  occurredAt: string;
}

export interface TimelineStorePort {
  append(input: {
    workspaceId: string;
    opportunityId?: string;
    leadId?: string;
    kind: TimelineKind;
    actor: string;
    details?: Record<string, unknown>;
    correlationId: string;
  }): Promise<TimelineEvent>;
  listByLead(workspaceId: string, leadId: string): Promise<TimelineEvent[]>;
  listByOpportunity(workspaceId: string, opportunityId: string): Promise<TimelineEvent[]>;
  listAll(workspaceId: string): Promise<TimelineEvent[]>;
}

function redactDetails(details: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!details) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(details)) {
    out[k] = typeof v === "string" ? sanitizeMemoryText(v) : v;
  }
  return out;
}

/** Implementação em memória (testes + API sem Postgres; ver PrismaTimelineStore em @bgo/db). */
export class MemoryTimelineStore implements TimelineStorePort {
  private events: TimelineEvent[] = [];

  async append(input: {
    workspaceId: string;
    opportunityId?: string;
    leadId?: string;
    kind: TimelineKind;
    actor: string;
    details?: Record<string, unknown>;
    correlationId: string;
  }): Promise<TimelineEvent> {
    const redacted = redactDetails(input.details);
    const ev: TimelineEvent = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      ...(input.opportunityId !== undefined ? { opportunityId: input.opportunityId } : {}),
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      kind: input.kind,
      actor: input.actor,
      ...(redacted !== undefined ? { details: redacted } : {}),
      correlationId: input.correlationId,
      occurredAt: new Date().toISOString(),
    };
    this.events.push(ev);
    return ev;
  }

  async listByLead(workspaceId: string, leadId: string): Promise<TimelineEvent[]> {
    return this.events
      .filter((e) => e.workspaceId === workspaceId && e.leadId === leadId)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }

  async listByOpportunity(workspaceId: string, opportunityId: string): Promise<TimelineEvent[]> {
    return this.events
      .filter((e) => e.workspaceId === workspaceId && e.opportunityId === opportunityId)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }

  async listAll(workspaceId: string): Promise<TimelineEvent[]> {
    return this.events
      .filter((e) => e.workspaceId === workspaceId)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }
}
