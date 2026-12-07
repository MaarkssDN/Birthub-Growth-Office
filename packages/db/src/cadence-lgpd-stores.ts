import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./client";
import {
  DEFAULT_CADENCE_POLICY,
  assertCadenceTransition,
  type Cadence,
  type CadenceState,
  type CadenceStorePort,
  type CadenceWindowPolicy,
  type TimelineEvent,
  type TimelineKind,
  type TimelineStorePort,
  type ConsentChannel,
  type ConsentProvenance,
  type ConsentRecord,
  type ConsentStorePort,
  DEFAULT_RETENTION_DAYS,
  type PurgeRecord,
  type PurgeStorePort,
  type RetentionDataType,
  type RetentionPolicy,
  type RetentionStorePort,
} from "@bgo/commercial";

/**
 * Stores Prisma da Onda 19/20 (ABS03): cadência, timeline, consentimento,
 * retenção e purge. Mesma semântica das implementações em memória de
 * @bgo/commercial; a equivalência é provada em teste (PGlite).
 */

function toCadence(row: {
  id: string;
  workspaceId: string;
  opportunityId: string;
  leadId: string | null;
  state: string;
  windowPolicy: unknown;
  nextFollowUpAt: Date | null;
  jobId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Cadence {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    opportunityId: row.opportunityId,
    ...(row.leadId !== null ? { leadId: row.leadId } : {}),
    state: row.state as CadenceState,
    windowPolicy: row.windowPolicy as CadenceWindowPolicy,
    ...(row.nextFollowUpAt !== null ? { nextFollowUpAt: row.nextFollowUpAt.toISOString() } : {}),
    ...(row.jobId !== null ? { jobId: row.jobId } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaCadenceStore implements CadenceStorePort {
  constructor(
    private client: PrismaClient = defaultPrisma(),
    private workspaceId: string = "birthub-growth",
  ) {}

  async enroll(input: {
    workspaceId: string;
    opportunityId: string;
    leadId?: string;
    windowPolicy?: CadenceWindowPolicy;
  }): Promise<Cadence> {
    // ABS04 (Onda 22): o lookup por opportunityId é global — sem a checagem,
    // uma cadência do workspace A seria devolvida ao workspace B.
    const existing = await this.client.cadence.findUnique({ where: { opportunityId: input.opportunityId } });
    if (existing) {
      if (existing.workspaceId !== this.workspaceId) {
        throw new Error(`cadência pertence a outro workspace (opportunityId ${input.opportunityId})`);
      }
      return toCadence(existing);
    }
    const row = await this.client.cadence.create({
      data: {
        workspaceId: input.workspaceId,
        opportunityId: input.opportunityId,
        ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
        state: "pending",
        windowPolicy: (input.windowPolicy ?? DEFAULT_CADENCE_POLICY) as unknown as object,
      },
    });
    return toCadence(row);
  }

  async get(id: string): Promise<Cadence | undefined> {
    const row = await this.client.cadence.findUnique({ where: { id } });
    // ABS04 (Onda 22): id é global; sem a checagem, leitura cross-tenant.
    if (!row || row.workspaceId !== this.workspaceId) return undefined;
    return toCadence(row);
  }

  async getByOpportunity(opportunityId: string): Promise<Cadence | undefined> {
    const row = await this.client.cadence.findUnique({ where: { opportunityId } });
    if (!row || row.workspaceId !== this.workspaceId) return undefined;
    return toCadence(row);
  }

  async transition(id: string, to: CadenceState, opts?: { nextFollowUpAt?: string; jobId?: string }): Promise<Cadence> {
    const cur = await this.get(id);
    if (!cur) throw new Error(`cadência não encontrada: ${id}`);
    assertCadenceTransition(cur.state, to);
    // ABS04: updateMany com filtro de workspace — update por id puro
    // escreveria numa cadência de outro workspace.
    const res = await this.client.cadence.updateMany({
      where: { id, workspaceId: this.workspaceId },
      data: {
        state: to,
        ...(opts?.nextFollowUpAt !== undefined ? { nextFollowUpAt: new Date(opts.nextFollowUpAt) } : {}),
        ...(opts?.jobId !== undefined ? { jobId: opts.jobId } : {}),
      },
    });
    if (res.count !== 1) throw new Error(`cadência não encontrada: ${id}`);
    const row = await this.client.cadence.findUnique({ where: { id } });
    if (!row) throw new Error(`cadência não encontrada: ${id}`);
    return toCadence(row);
  }

  async setSchedule(id: string, nextFollowUpAt: string, jobId?: string): Promise<Cadence> {
    // ABS04: mesma disciplina de workspace do transition.
    const res = await this.client.cadence.updateMany({
      where: { id, workspaceId: this.workspaceId },
      data: {
        nextFollowUpAt: new Date(nextFollowUpAt),
        ...(jobId !== undefined ? { jobId } : {}),
      },
    });
    if (res.count !== 1) throw new Error(`cadência não encontrada: ${id}`);
    const row = await this.client.cadence.findUnique({ where: { id } });
    if (!row) throw new Error(`cadência não encontrada: ${id}`);
    return toCadence(row);
  }

  async list(workspaceId: string): Promise<Cadence[]> {
    const rows = await this.client.cadence.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } });
    return rows.map(toCadence);
  }

  async listByState(workspaceId: string, state: CadenceState): Promise<Cadence[]> {
    const rows = await this.client.cadence.findMany({ where: { workspaceId, state }, orderBy: { createdAt: "asc" } });
    return rows.map(toCadence);
  }
}

function toTimeline(row: {
  id: string;
  workspaceId: string;
  opportunityId: string | null;
  leadId: string | null;
  kind: string;
  actor: string;
  details: unknown;
  correlationId: string;
  occurredAt: Date;
}): TimelineEvent {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    ...(row.opportunityId !== null ? { opportunityId: row.opportunityId } : {}),
    ...(row.leadId !== null ? { leadId: row.leadId } : {}),
    kind: row.kind as TimelineKind,
    actor: row.actor,
    ...(row.details !== null && row.details !== undefined
      ? { details: row.details as Record<string, unknown> }
      : {}),
    correlationId: row.correlationId,
    occurredAt: row.occurredAt.toISOString(),
  };
}

export class PrismaTimelineStore implements TimelineStorePort {
  constructor(private client: PrismaClient = defaultPrisma()) {}

  async append(input: {
    workspaceId: string;
    opportunityId?: string;
    leadId?: string;
    kind: TimelineKind;
    actor: string;
    details?: Record<string, unknown>;
    correlationId: string;
  }): Promise<TimelineEvent> {
    const row = await this.client.timelineEvent.create({
      data: {
        workspaceId: input.workspaceId,
        ...(input.opportunityId !== undefined ? { opportunityId: input.opportunityId } : {}),
        ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
        kind: input.kind,
        actor: input.actor,
        ...(input.details !== undefined ? { details: input.details as unknown as object } : {}),
        correlationId: input.correlationId,
      },
    });
    return toTimeline(row);
  }

  async listByLead(workspaceId: string, leadId: string): Promise<TimelineEvent[]> {
    const rows = await this.client.timelineEvent.findMany({
      where: { workspaceId, leadId },
      orderBy: { occurredAt: "asc" },
    });
    return rows.map(toTimeline);
  }

  async listByOpportunity(workspaceId: string, opportunityId: string): Promise<TimelineEvent[]> {
    const rows = await this.client.timelineEvent.findMany({
      where: { workspaceId, opportunityId },
      orderBy: { occurredAt: "asc" },
    });
    return rows.map(toTimeline);
  }

  async listAll(workspaceId: string): Promise<TimelineEvent[]> {
    const rows = await this.client.timelineEvent.findMany({
      where: { workspaceId },
      orderBy: { occurredAt: "asc" },
    });
    return rows.map(toTimeline);
  }
}

function toConsent(row: {
  id: string;
  workspaceId: string;
  leadId: string;
  channel: string;
  granted: boolean;
  provenance: unknown;
  seq: number;
  createdAt: Date;
}): ConsentRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    leadId: row.leadId,
    channel: row.channel as ConsentChannel,
    granted: row.granted,
    provenance: row.provenance as ConsentProvenance,
    seq: row.seq,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaConsentStore implements ConsentStorePort {
  constructor(private client: PrismaClient = defaultPrisma()) {}

  async record(input: {
    workspaceId: string;
    leadId: string;
    channel: ConsentChannel;
    granted: boolean;
    provenance: ConsentProvenance;
  }): Promise<ConsentRecord> {
    const row = await this.client.consentRecord.create({
      data: {
        workspaceId: input.workspaceId,
        leadId: input.leadId,
        channel: input.channel,
        granted: input.granted,
        provenance: input.provenance as unknown as object,
      },
    });
    return toConsent(row);
  }

  async latest(workspaceId: string, leadId: string, channel: ConsentChannel): Promise<ConsentRecord | undefined> {
    const row = await this.client.consentRecord.findFirst({
      where: { workspaceId, leadId, channel },
      orderBy: { seq: "desc" },
    });
    return row ? toConsent(row) : undefined;
  }

  async listByLead(workspaceId: string, leadId: string): Promise<ConsentRecord[]> {
    const rows = await this.client.consentRecord.findMany({
      where: { workspaceId, leadId },
      orderBy: { seq: "asc" },
    });
    return rows.map(toConsent);
  }
}

export class PrismaRetentionStore implements RetentionStorePort {
  constructor(
    private client: PrismaClient = defaultPrisma(),
    private workspaceId: string = "birthub-growth",
  ) {}

  async get(workspaceId: string, dataType: RetentionDataType): Promise<RetentionPolicy> {
    const row = await this.client.retentionPolicy.findUnique({ where: { workspaceId_dataType: { workspaceId, dataType } } });
    if (row) return { workspaceId, dataType, retentionDays: row.retentionDays, updatedAt: row.updatedAt.toISOString() };
    return { workspaceId, dataType, retentionDays: DEFAULT_RETENTION_DAYS[dataType], updatedAt: new Date().toISOString() };
  }

  async set(workspaceId: string, dataType: RetentionDataType, retentionDays: number | null): Promise<RetentionPolicy> {
    if (retentionDays !== null && (!Number.isInteger(retentionDays) || retentionDays < 0)) {
      throw new Error("retentionDays deve ser inteiro >= 0 ou null (retenção legal)");
    }
    const row = await this.client.retentionPolicy.upsert({
      where: { workspaceId_dataType: { workspaceId, dataType } },
      create: { workspaceId, dataType, retentionDays },
      update: { retentionDays },
    });
    return { workspaceId, dataType, retentionDays: row.retentionDays, updatedAt: row.updatedAt.toISOString() };
  }

  async list(workspaceId: string): Promise<RetentionPolicy[]> {
    const rows = await this.client.retentionPolicy.findMany({ where: { workspaceId } });
    const byType = new Map(rows.map((r) => [r.dataType, r]));
    return (Object.keys(DEFAULT_RETENTION_DAYS) as RetentionDataType[]).map((dataType) => {
      const row = byType.get(dataType);
      return row
        ? { workspaceId, dataType, retentionDays: row.retentionDays, updatedAt: row.updatedAt.toISOString() }
        : { workspaceId, dataType, retentionDays: DEFAULT_RETENTION_DAYS[dataType], updatedAt: new Date().toISOString() };
    });
  }
}

export class PrismaPurgeStore implements PurgeStorePort {
  constructor(private client: PrismaClient = defaultPrisma()) {}

  async record(input: {
    workspaceId: string;
    dataType: RetentionDataType;
    subjectRef?: string;
    purgedCount: number;
    actor: string;
    reason: string;
  }): Promise<PurgeRecord> {
    const row = await this.client.purgeRecord.create({
      data: {
        workspaceId: input.workspaceId,
        dataType: input.dataType,
        ...(input.subjectRef !== undefined ? { subjectRef: input.subjectRef } : {}),
        purgedCount: input.purgedCount,
        actor: input.actor,
        reason: input.reason,
      },
    });
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      dataType: row.dataType as RetentionDataType,
      ...(row.subjectRef !== null ? { subjectRef: row.subjectRef } : {}),
      purgedCount: row.purgedCount,
      actor: row.actor,
      reason: row.reason,
      occurredAt: row.occurredAt.toISOString(),
    };
  }

  async list(workspaceId: string): Promise<PurgeRecord[]> {
    const rows = await this.client.purgeRecord.findMany({ where: { workspaceId }, orderBy: { occurredAt: "asc" } });
    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspaceId,
      dataType: row.dataType as RetentionDataType,
      ...(row.subjectRef !== null ? { subjectRef: row.subjectRef } : {}),
      purgedCount: row.purgedCount,
      actor: row.actor,
      reason: row.reason,
      occurredAt: row.occurredAt.toISOString(),
    }));
  }
}
