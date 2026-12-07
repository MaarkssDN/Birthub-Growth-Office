/**
 * Birthub Growth Office — Adaptador Prisma para canais supervisionados (ABS07-T06(c)).
 *
 * Antes desta onda, API e worker instanciavam cada um seu
 * `MemoryChannelsStore` (packages/commercial/src/channels.ts): os dry-runs
 * do worker nunca eram visíveis pela API e nada sobrevivia a um restart.
 * Este store persiste dry-runs, aprovações de mensagem e supressões globais
 * nas tabelas ChannelDryRun / ChannelMessageApproval / ChannelSuppression,
 * na mesma base dos demais stores Prisma — API e worker passam a enxergar o
 * mesmo estado. Nada aqui envia nada: `sent` é sempre false, `transport`
 * sempre "none" (o store só registra o que o dry-run construiu).
 */

import { type PrismaClient, Prisma } from "@prisma/client";
import type {
  ChannelsStorePort,
  DryRunRecord,
  EmailPayload,
  MessageApproval,
  WhatsappPayload,
} from "@bgo/commercial";
import { prisma as defaultPrisma } from "./client";

const iso = (d: Date): string => d.toISOString();
const asJson = (v: unknown): Prisma.InputJsonValue => v as Prisma.InputJsonValue;
const normalizeRecipient = (r: string): string => r.trim().toLowerCase();

type DryRunRow = {
  id: string;
  workspaceId: string;
  channel: string;
  recipient: string;
  payload: unknown;
  sent: boolean;
  transport: string;
  mode: string;
  approvalId: string | null;
  correlationId: string;
  createdAt: Date;
  status: string;
  blockedReason: string | null;
};

type ApprovalRow = {
  id: string;
  workspaceId: string;
  channel: string;
  recipient: string;
  preview: string;
  subject: string | null;
  templateKey: string;
  templateVersion: number;
  claimKeys: string[];
  status: string;
  requestedBy: string;
  decidedBy: string | null;
  decisionReason: string | null;
  createdAt: Date;
  decidedAt: Date | null;
};

function toDryRun(row: DryRunRow): DryRunRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    channel: row.channel as DryRunRecord["channel"],
    recipient: row.recipient,
    payload: row.payload as EmailPayload | WhatsappPayload,
    sent: false,
    transport: "none",
    mode: "dry-run",
    ...(row.approvalId ? { approvalId: row.approvalId } : {}),
    correlationId: row.correlationId,
    createdAt: iso(row.createdAt),
    status: row.status as DryRunRecord["status"],
    ...(row.blockedReason ? { blockedReason: row.blockedReason } : {}),
  };
}

function toApproval(row: ApprovalRow): MessageApproval {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    channel: row.channel as MessageApproval["channel"],
    recipient: row.recipient,
    preview: row.preview,
    ...(row.subject ? { subject: row.subject } : {}),
    templateKey: row.templateKey,
    templateVersion: row.templateVersion,
    claimKeys: row.claimKeys,
    status: row.status as MessageApproval["status"],
    requestedBy: row.requestedBy,
    ...(row.decidedBy ? { decidedBy: row.decidedBy } : {}),
    ...(row.decisionReason ? { decisionReason: row.decisionReason } : {}),
    createdAt: iso(row.createdAt),
    ...(row.decidedAt ? { decidedAt: iso(row.decidedAt) } : {}),
  };
}

export class PrismaChannelsStore implements ChannelsStorePort {
  constructor(private readonly prisma: PrismaClient = defaultPrisma()) {}

  async saveDryRun(record: DryRunRecord): Promise<void> {
    await this.prisma.channelDryRun.upsert({
      where: { id: record.id },
      update: {
        workspaceId: record.workspaceId,
        channel: record.channel,
        recipient: record.recipient,
        payload: asJson(record.payload),
        approvalId: record.approvalId ?? null,
        correlationId: record.correlationId,
        status: record.status,
        blockedReason: record.blockedReason ?? null,
      },
      create: {
        id: record.id,
        workspaceId: record.workspaceId,
        channel: record.channel,
        recipient: record.recipient,
        payload: asJson(record.payload),
        approvalId: record.approvalId ?? null,
        correlationId: record.correlationId,
        status: record.status,
        blockedReason: record.blockedReason ?? null,
        createdAt: new Date(record.createdAt),
      },
    });
  }

  async listDryRuns(workspaceId: string): Promise<DryRunRecord[]> {
    const rows = await this.prisma.channelDryRun.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => toDryRun(r as unknown as DryRunRow));
  }

  async saveApproval(a: MessageApproval): Promise<void> {
    await this.prisma.channelMessageApproval.upsert({
      where: { id: a.id },
      update: {
        workspaceId: a.workspaceId,
        channel: a.channel,
        recipient: a.recipient,
        preview: a.preview,
        subject: a.subject ?? null,
        templateKey: a.templateKey,
        templateVersion: a.templateVersion,
        claimKeys: a.claimKeys,
        status: a.status,
        requestedBy: a.requestedBy,
        decidedBy: a.decidedBy ?? null,
        decisionReason: a.decisionReason ?? null,
        decidedAt: a.decidedAt ? new Date(a.decidedAt) : null,
      },
      create: {
        id: a.id,
        workspaceId: a.workspaceId,
        channel: a.channel,
        recipient: a.recipient,
        preview: a.preview,
        subject: a.subject ?? null,
        templateKey: a.templateKey,
        templateVersion: a.templateVersion,
        claimKeys: a.claimKeys,
        status: a.status,
        requestedBy: a.requestedBy,
        decidedBy: a.decidedBy ?? null,
        decisionReason: a.decisionReason ?? null,
        createdAt: new Date(a.createdAt),
        decidedAt: a.decidedAt ? new Date(a.decidedAt) : null,
      },
    });
  }

  async getApproval(workspaceId: string, id: string): Promise<MessageApproval | null> {
    const row = await this.prisma.channelMessageApproval.findFirst({
      where: { id, workspaceId },
    });
    return row ? toApproval(row as unknown as ApprovalRow) : null;
  }

  async listApprovals(
    workspaceId: string,
    status?: MessageApproval["status"],
  ): Promise<MessageApproval[]> {
    const rows = await this.prisma.channelMessageApproval.findMany({
      where: { workspaceId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => toApproval(r as unknown as ApprovalRow));
  }

  async isGloballySuppressed(recipient: string): Promise<boolean> {
    const row = await this.prisma.channelSuppression.findUnique({
      where: { recipient: normalizeRecipient(recipient) },
    });
    return row !== null;
  }

  async addGlobalSuppression(recipient: string): Promise<void> {
    await this.prisma.channelSuppression.upsert({
      where: { recipient: normalizeRecipient(recipient) },
      update: {},
      create: { recipient: normalizeRecipient(recipient) },
    });
  }
}
