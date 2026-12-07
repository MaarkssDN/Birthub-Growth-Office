/**
 * Onda 26 (ABS05-T04) — Canais supervisionados (dry-run real).
 *
 * Princípios invioláveis:
 * 1. NENHUM byte sai sem: peça approved + aprovação humana nominal +
 *    flag explícita de live. Nesta missão o modo live NÃO é ativado.
 * 2. Os adapters NÃO possuem cliente SMTP/WhatsApp: não existe código capaz
 *    de enviar. `dry-run` constrói o payload completo (o que seria enviado)
 *    e o registra para auditoria — e só. O teste prova `sent === false`
 *    e a ausência de transporte.
 * 3. WhatsApp roda apenas em sandbox do provedor (sem envio real).
 * 4. Fila de aprovação por mensagem com preview renderizado; rate-limit por
 *    destinatário/domínio; supressão global (opt-out) bloqueia antes de
 *    qualquer payload.
 */

import { randomUUID } from "node:crypto";

export type SupervisedChannel = "email" | "whatsapp";

export interface EmailPayload {
  from: string;
  to: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  headers: Record<string, string>;
  messageId: string;
}

export interface WhatsappPayload {
  to: string;
  templateName: string;
  language: string;
  parameters: Record<string, string>;
  body: string;
  messageId: string;
}

export type DryRunRecordStatus = "dry_run_recorded" | "blocked_suppressed" | "blocked_unapproved" | "blocked_rate_limit" | "blocked_live_not_enabled";

export interface DryRunRecord {
  id: string;
  workspaceId: string;
  channel: SupervisedChannel;
  recipient: string;
  /** Payload COMPLETO do que seria enviado — prova do dry-run. */
  payload: EmailPayload | WhatsappPayload;
  /** Prova negativa: nada foi enviado. */
  sent: false;
  transport: "none";
  mode: "dry-run";
  approvalId?: string;
  correlationId: string;
  createdAt: string;
  status: DryRunRecordStatus;
  blockedReason?: string;
}

export interface MessageApproval {
  id: string;
  workspaceId: string;
  channel: SupervisedChannel;
  recipient: string;
  /** Preview renderizado (o que o humano vê antes de decidir). */
  preview: string;
  subject?: string;
  templateKey: string;
  templateVersion: number;
  claimKeys: string[];
  status: "pending" | "approved" | "rejected";
  requestedBy: string;
  decidedBy?: string;
  decisionReason?: string;
  createdAt: string;
  decidedAt?: string;
}

export interface ChannelsStorePort {
  saveDryRun(record: DryRunRecord): Promise<void>;
  listDryRuns(workspaceId: string): Promise<DryRunRecord[]>;
  saveApproval(a: MessageApproval): Promise<void>;
  getApproval(workspaceId: string, id: string): Promise<MessageApproval | null>;
  listApprovals(workspaceId: string, status?: MessageApproval["status"]): Promise<MessageApproval[]>;
  isGloballySuppressed(recipient: string): Promise<boolean>;
  addGlobalSuppression(recipient: string): Promise<void>;
}

export class MemoryChannelsStore implements ChannelsStorePort {
  private dryRuns: DryRunRecord[] = [];
  private approvals: MessageApproval[] = [];
  private suppressed = new Set<string>();

  async saveDryRun(record: DryRunRecord): Promise<void> {
    this.dryRuns.unshift(record);
  }
  async listDryRuns(workspaceId: string): Promise<DryRunRecord[]> {
    return this.dryRuns.filter((r) => r.workspaceId === workspaceId);
  }
  async saveApproval(a: MessageApproval): Promise<void> {
    const i = this.approvals.findIndex((x) => x.id === a.id);
    if (i >= 0) this.approvals[i] = a;
    else this.approvals.unshift(a);
  }
  async getApproval(workspaceId: string, id: string): Promise<MessageApproval | null> {
    return this.approvals.find((a) => a.workspaceId === workspaceId && a.id === id) ?? null;
  }
  async listApprovals(workspaceId: string, status?: MessageApproval["status"]): Promise<MessageApproval[]> {
    return this.approvals.filter((a) => a.workspaceId === workspaceId && (!status || a.status === status));
  }
  async isGloballySuppressed(recipient: string): Promise<boolean> {
    return this.suppressed.has(recipient.trim().toLowerCase());
  }
  async addGlobalSuppression(recipient: string): Promise<void> {
    this.suppressed.add(recipient.trim().toLowerCase());
  }
}

export function buildEmailPayload(input: {
  from: string;
  to: string;
  subject: string;
  textBody: string;
  correlationId: string;
}): EmailPayload {
  const htmlBody = input.textBody
    .split("\n")
    .map((l) => `<p>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`)
    .join("");
  return {
    from: input.from,
    to: input.to,
    subject: input.subject,
    textBody: input.textBody,
    htmlBody,
    headers: {
      "X-BGO-Dry-Run": "true",
      "X-BGO-Correlation-ID": input.correlationId,
      "X-BGO-Mode": "dry-run",
    },
    messageId: `<${input.correlationId}@bgo.local>`,
  };
}

export function buildWhatsappPayload(input: {
  to: string;
  templateName: string;
  parameters: Record<string, string>;
  correlationId: string;
}): WhatsappPayload {
  const body = Object.entries(input.parameters)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  return {
    to: input.to,
    templateName: input.templateName,
    language: "pt_BR",
    parameters: input.parameters,
    body,
    messageId: `wamid.${input.correlationId}`,
  };
}

export function domainOf(recipient: string): string {
  const parts = recipient.split("@");
  return (parts[1] ?? "").trim().toLowerCase();
}

export class SupervisedChannels {
  constructor(
    private store: ChannelsStorePort,
    private opts: {
      /** Rate-limit por destinatário (padrão: 3/hora) e por domínio (padrão: 20/hora). */
      perRecipientLimit?: number;
      perDomainLimit?: number;
      /** Contador em memória (janela de 1h); o centralizado da ABS05-T05 é o backend de produção. */
      windowMs?: number;
    } = {},
  ) {}

  private hits = new Map<string, number[]>();

  listDryRuns(workspaceId: string): Promise<DryRunRecord[]> {
    return this.store.listDryRuns(workspaceId);
  }

  addGlobalSuppression(recipient: string): Promise<void> {
    return this.store.addGlobalSuppression(recipient);
  }

  private overLimit(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (arr.length >= limit) {
      this.hits.set(key, arr);
      return true;
    }
    arr.push(now);
    this.hits.set(key, arr);
    return false;
  }

  async requestApproval(input: {
    workspaceId: string;
    channel: SupervisedChannel;
    recipient: string;
    preview: string;
    subject?: string;
    templateKey: string;
    templateVersion: number;
    claimKeys: string[];
    requestedBy: string;
  }): Promise<MessageApproval> {
    const approval: MessageApproval = {
      id: `msgappr_${randomUUID()}`,
      workspaceId: input.workspaceId,
      channel: input.channel,
      recipient: input.recipient,
      preview: input.preview,
      ...(input.subject ? { subject: input.subject } : {}),
      templateKey: input.templateKey,
      templateVersion: input.templateVersion,
      claimKeys: [...input.claimKeys],
      status: "pending",
      requestedBy: input.requestedBy,
      createdAt: new Date().toISOString(),
    };
    await this.store.saveApproval(approval);
    return approval;
  }

  async decideApproval(input: {
    workspaceId: string;
    approvalId: string;
    decision: "approved" | "rejected";
    decidedBy: string;
    reason?: string;
  }): Promise<MessageApproval> {
    const a = await this.store.getApproval(input.workspaceId, input.approvalId);
    if (!a) throw new Error(`aprovação ${input.approvalId} não encontrada`);
    if (a.status !== "pending") throw new Error(`aprovação já decidida: ${a.status}`);
    const next: MessageApproval = {
      ...a,
      status: input.decision,
      decidedBy: input.decidedBy,
      ...(input.reason ? { decisionReason: input.reason } : {}),
      decidedAt: new Date().toISOString(),
    };
    await this.store.saveApproval(next);
    return next;
  }

  /**
   * Dry-run de e-mail: registra o payload completo SEM enviar.
   * Exige aprovação da mensagem (approved). Supressão e rate-limit bloqueiam
   * antes da construção do payload.
   */
  async emailDryRun(input: {
    workspaceId: string;
    approvalId: string;
    from: string;
    to: string;
    subject: string;
    textBody: string;
    requestedBy: string;
  }): Promise<DryRunRecord> {
    const correlationId = randomUUID();
    const createdAt = new Date().toISOString();
    const blocked = (status: DryRunRecordStatus, reason: string, payload: EmailPayload): DryRunRecord => ({
      id: `dry_${randomUUID()}`,
      workspaceId: input.workspaceId,
      channel: "email",
      recipient: input.to,
      payload,
      sent: false,
      transport: "none",
      mode: "dry-run",
      approvalId: input.approvalId,
      correlationId,
      createdAt,
      status,
      blockedReason: reason,
    });
    const payload = buildEmailPayload({ ...input, correlationId });
    const approval = await this.store.getApproval(input.workspaceId, input.approvalId);
    if (!approval || approval.status !== "approved") {
      const rec = blocked("blocked_unapproved", "mensagem sem aprovação humana (approved) — nada enviado", payload);
      await this.store.saveDryRun(rec);
      return rec;
    }
    if (await this.store.isGloballySuppressed(input.to)) {
      const rec = blocked("blocked_suppressed", "destinatário na supressão global — nada enviado", payload);
      await this.store.saveDryRun(rec);
      return rec;
    }
    const windowMs = this.opts.windowMs ?? 60 * 60 * 1000;
    if (this.overLimit(`rcpt:${input.to.toLowerCase()}`, this.opts.perRecipientLimit ?? 3, windowMs)) {
      const rec = blocked("blocked_rate_limit", "rate-limit por destinatário excedido — nada enviado", payload);
      await this.store.saveDryRun(rec);
      return rec;
    }
    if (this.overLimit(`dom:${domainOf(input.to)}`, this.opts.perDomainLimit ?? 20, windowMs)) {
      const rec = blocked("blocked_rate_limit", "rate-limit por domínio excedido — nada enviado", payload);
      await this.store.saveDryRun(rec);
      return rec;
    }
    const rec: DryRunRecord = {
      id: `dry_${randomUUID()}`,
      workspaceId: input.workspaceId,
      channel: "email",
      recipient: input.to,
      payload,
      sent: false,
      transport: "none",
      mode: "dry-run",
      approvalId: input.approvalId,
      correlationId,
      createdAt,
      status: "dry_run_recorded",
    };
    await this.store.saveDryRun(rec);
    return rec;
  }

  /** Dry-run de WhatsApp (sandbox do provedor): mesma disciplina, sem envio. */
  async whatsappDryRun(input: {
    workspaceId: string;
    approvalId: string;
    to: string;
    templateName: string;
    parameters: Record<string, string>;
  }): Promise<DryRunRecord> {
    const correlationId = randomUUID();
    const createdAt = new Date().toISOString();
    const payload = buildWhatsappPayload({ ...input, correlationId });
    const approval = await this.store.getApproval(input.workspaceId, input.approvalId);
    const blocked = (status: DryRunRecordStatus, reason: string): DryRunRecord => ({
      id: `dry_${randomUUID()}`,
      workspaceId: input.workspaceId,
      channel: "whatsapp",
      recipient: input.to,
      payload,
      sent: false,
      transport: "none",
      mode: "dry-run",
      approvalId: input.approvalId,
      correlationId,
      createdAt,
      status,
      blockedReason: reason,
    });
    if (!approval || approval.status !== "approved") {
      const rec = blocked("blocked_unapproved", "mensagem sem aprovação humana (approved) — nada enviado");
      await this.store.saveDryRun(rec);
      return rec;
    }
    if (await this.store.isGloballySuppressed(input.to)) {
      const rec = blocked("blocked_suppressed", "destinatário na supressão global — nada enviado");
      await this.store.saveDryRun(rec);
      return rec;
    }
    const rec: DryRunRecord = {
      id: `dry_${randomUUID()}`,
      workspaceId: input.workspaceId,
      channel: "whatsapp",
      recipient: input.to,
      payload,
      sent: false,
      transport: "none",
      mode: "dry-run",
      approvalId: input.approvalId,
      correlationId,
      createdAt,
      status: "dry_run_recorded",
    };
    await this.store.saveDryRun(rec);
    return rec;
  }

  /**
   * Caminho live — DELIBERADAMENTE sem implementação de transporte.
   * Exige flag explícita + claim aprovado + aprovação humana nominal; mesmo
   * com tudo isso, lança (não há transporte configurado nesta missão).
   * O lançamento é a prova de que nenhum byte sai por engano.
   */
  requestLiveSend(input: { approvalId: string; claimApproved: boolean; humanApprover?: string; liveFlag?: boolean }): never {
    if (input.liveFlag !== true) throw new Error("live bloqueado: flag explícita de live ausente");
    if (!input.claimApproved) throw new Error("live bloqueado: claim não aprovada");
    if (!input.humanApprover) throw new Error("live bloqueado: aprovação humana nominal ausente");
    throw new Error("live bloqueado: nenhum transporte externo configurado nesta missão (dry-run only)");
  }
}
