import { randomUUID } from "node:crypto";

/**
 * Consentimento do titular por canal — Onda 20 (ABSOLUTE ABS03).
 *
 * Cada registro carrega provenance completa (origem, ator, base legal,
 * instante). O histórico é append-only: revogar é registrar um novo
 * registro com `granted: false` — o último registro por canal vale.
 *
 * Gate: `requireConsentForChannel` deve ser consultado antes de qualquer
 * contato futuro; sem consentimento vigente o contato é bloqueado e o
 * bloqueio é registrado (timeline `followup_blocked` + audit denied).
 */

export const CONSENT_CHANNELS = ["email", "whatsapp", "phone"] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

export interface ConsentProvenance {
  /** ex.: "formulario-captura", "opt-in-whatsapp", "importacao-csv" */
  source: string;
  actor: string;
  /** ex.: "consentimento", "interesse-legitimo", "contrato" */
  legalBasis: string;
  at: string;
}

export interface ConsentRecord {
  id: string;
  workspaceId: string;
  leadId: string;
  channel: ConsentChannel;
  granted: boolean;
  provenance: ConsentProvenance;
  /** ordem de inserção (desempata createdAt) */
  seq: number;
  createdAt: string;
}

export interface ConsentStorePort {
  record(input: {
    workspaceId: string;
    leadId: string;
    channel: ConsentChannel;
    granted: boolean;
    provenance: ConsentProvenance;
  }): Promise<ConsentRecord>;
  latest(workspaceId: string, leadId: string, channel: ConsentChannel): Promise<ConsentRecord | undefined>;
  listByLead(workspaceId: string, leadId: string): Promise<ConsentRecord[]>;
}

/** Implementação em memória (testes + API sem Postgres; ver PrismaConsentStore em @bgo/db). */
export class MemoryConsentStore implements ConsentStorePort {
  private records: ConsentRecord[] = [];
  private seq = 0;

  async record(input: {
    workspaceId: string;
    leadId: string;
    channel: ConsentChannel;
    granted: boolean;
    provenance: ConsentProvenance;
  }): Promise<ConsentRecord> {
    this.seq += 1;
    const rec: ConsentRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      leadId: input.leadId,
      channel: input.channel,
      granted: input.granted,
      provenance: input.provenance,
      seq: this.seq,
      createdAt: new Date().toISOString(),
    };
    this.records.push(rec);
    return rec;
  }

  async latest(workspaceId: string, leadId: string, channel: ConsentChannel): Promise<ConsentRecord | undefined> {
    const rows = this.records
      .filter((r) => r.workspaceId === workspaceId && r.leadId === leadId && r.channel === channel)
      .sort((a, b) => b.seq - a.seq);
    return rows[0];
  }

  async listByLead(workspaceId: string, leadId: string): Promise<ConsentRecord[]> {
    return this.records
      .filter((r) => r.workspaceId === workspaceId && r.leadId === leadId)
      .sort((a, b) => a.seq - b.seq);
  }
}

/** true somente quando o último registro do canal é um consentimento vigente. */
export async function hasConsentForChannel(
  store: ConsentStorePort,
  workspaceId: string,
  leadId: string,
  channel: ConsentChannel,
): Promise<boolean> {
  const latest = await store.latest(workspaceId, leadId, channel);
  return latest?.granted === true;
}

export type ConsentGate =
  | { ok: true }
  | { ok: false; reason: string };

/** Gate de contato: sem consentimento vigente, o contato futuro é bloqueado. */
export async function requireConsentForChannel(
  store: ConsentStorePort,
  workspaceId: string,
  leadId: string,
  channel: ConsentChannel,
): Promise<ConsentGate> {
  const latest = await store.latest(workspaceId, leadId, channel);
  if (!latest) return { ok: false, reason: `sem registro de consentimento para o canal ${channel}` };
  if (!latest.granted) return { ok: false, reason: `consentimento revogado para o canal ${channel}` };
  return { ok: true };
}
