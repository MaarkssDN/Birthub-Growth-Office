import { createHash, randomUUID } from "node:crypto";
import type {
  ApprovalRequest,
  AuditEvent,
  Channel,
  CommercialDraft,
  CreateLeadInput,
  ExecutionRun,
  ExecutionStep,
  Lead,
  Mission,
  Task,
} from "@bgo/contracts";
import { WORKSPACE_SLUG } from "@bgo/contracts";
import type { LeadStatus } from "@bgo/contracts";
import { assertTransition } from "./lead-machine";
import { hashPasswordSync } from "./auth";
import type {
  AgentAssignmentRecord,
  ChannelPermissionRecord,
  NewSession,
  SessionRecord,
  StorePort,
  UserAccount,
  Workspace,
} from "./store-port";



/**
 * Persistência in-memory da Onda 01 (volátil, single-process).
 * Implementa StorePort — mesma superfície do PrismaStore (packages/db).
 * Usada em dev sem DATABASE_URL e em testes.
 */
export class Store implements StorePort {
  readonly workspace: Workspace;
  readonly users = new Map<string, UserAccount>();
  readonly leads = new Map<string, Lead>();
  readonly missions = new Map<string, Mission>();
  readonly tasks = new Map<string, Task>();
  readonly runs = new Map<string, ExecutionRun>();
  readonly steps: ExecutionStep[] = [];
  readonly approvals = new Map<string, ApprovalRequest>();
  readonly drafts = new Map<string, CommercialDraft>();
  readonly assignments = new Map<string, AgentAssignmentRecord>();
  readonly sessions = new Map<string, SessionRecord>(); // key: tokenHash
  readonly channelPermissions = new Map<Channel, ChannelPermissionRecord>();
  private auditLog: AuditEvent[] = [];

  constructor() {
    const now = new Date().toISOString();
    this.workspace = {
      id: "ws_birthub_growth",
      slug: WORKSPACE_SLUG,
      name: "Birthub Growth Office",
      ownerId: "user_owner",
      status: "active",
      createdAt: now,
    };
    // GENESIS G02: login em modo memória era impossível — o seed usava o
    // placeholder "seed-no-real-auth", que verifyPassword rejeita. Agora, se
    // BGO_SEED_OWNER_PASSWORD estiver definida, os usuários seed recebem hash
    // scrypt real dessa senha e o login local funciona em memória. Sem a
    // variável, o placeholder é mantido e o login falha com 401 (fail-closed;
    // nunca há senha padrão). A senha NUNCA é registrada em log.
    const seedPassword = process.env.BGO_SEED_OWNER_PASSWORD;
    const seedHash = seedPassword ? hashPasswordSync(seedPassword) : "seed-no-real-auth";
    this.users.set("user_owner", {
      id: "user_owner",
      email: "owner@bgo.local",
      name: "Proprietário BGO",
      role: "owner",
      passwordHash: seedHash,
    });
    this.users.set("user_approver", {
      id: "user_approver",
      email: "approver@bgo.local",
      name: "Aprovador BGO",
      role: "approver",
      passwordHash: seedHash,
    });
    // ABS04 (Onda 22): seeds dos demais papéis canônicos — operator opera,
    // auditor só lê. Mesma senha seed (BGO_SEED_OWNER_PASSWORD); sem ela, o
    // placeholder mantém o login bloqueado (fail-closed, como os demais).
    this.users.set("user_operator", {
      id: "user_operator",
      email: "operator@bgo.local",
      name: "Operador BGO",
      role: "operator",
      passwordHash: seedHash,
    });
    this.users.set("user_auditor", {
      id: "user_auditor",
      email: "auditor@bgo.local",
      name: "Auditor BGO",
      role: "auditor",
      passwordHash: seedHash,
    });
    for (const channel of ["email", "whatsapp", "phone", "internal_note"] as Channel[]) {
      this.channelPermissions.set(channel, {
        channel,
        optInRequired: channel !== "internal_note",
        templatesRequired: channel === "whatsapp",
        allowed: channel === "internal_note",
      });
    }
  }

  get workspaceSlug(): string {
    return this.workspace.slug;
  }

  // ---------- users & sessions ----------
  async findUserByEmail(email: string): Promise<UserAccount | undefined> {
    const normalized = email.trim().toLowerCase();
    return [...this.users.values()].find((u) => u.email.toLowerCase() === normalized);
  }

  async getUser(id: string): Promise<UserAccount | undefined> {
    return this.users.get(id);
  }

  async upsertUser(user: UserAccount): Promise<UserAccount> {
    this.users.set(user.id, user);
    return user;
  }

  async createSession(input: NewSession): Promise<SessionRecord> {
    const now = new Date().toISOString();
    const session: SessionRecord = {
      id: randomUUID(),
      tokenHash: input.tokenHash,
      userId: input.userId,
      workspaceId: input.workspaceId,
      role: input.role,
      createdAt: now,
      expiresAt: input.expiresAt,
      lastSeenAt: now,
    };
    this.sessions.set(input.tokenHash, session);
    return session;
  }

  async getSessionByTokenHash(tokenHash: string): Promise<SessionRecord | undefined> {
    const s = this.sessions.get(tokenHash);
    if (!s || s.revokedAt || s.expiresAt < new Date().toISOString()) return undefined;
    return s;
  }

  async revokeSession(tokenHash: string): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) this.sessions.set(tokenHash, { ...s, revokedAt: new Date().toISOString() });
  }

  async touchSession(tokenHash: string): Promise<void> {
    const s = this.sessions.get(tokenHash);
    if (s) this.sessions.set(tokenHash, { ...s, lastSeenAt: new Date().toISOString() });
  }

  // ---------- leads ----------
  async createLead(input: CreateLeadInput & Partial<Lead>, actor: string): Promise<Lead> {
    const now = new Date().toISOString();
    const lead: Lead = {
      id: randomUUID(),
      workspaceId: this.workspace.id,
      source: input.source,
      ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
      capturedAt: now,
      status: "new",
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.company !== undefined ? { company: input.company } : {}),
      ...(input.interest !== undefined ? { interest: input.interest } : {}),
      synthetic: input.synthetic,
      provenance: {
        source: input.source,
        at: now,
        legalBasis: input.synthetic ? "dado sintético de demonstração" : "a definir na captura real",
      },
      ...(input.consent !== undefined ? { consent: input.consent } : {}),
      ...(input.privacy !== undefined ? { privacy: input.privacy } : {}),
      ...(input.dedupKey !== undefined ? { dedupKey: input.dedupKey } : {}),
      createdBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    this.leads.set(lead.id, lead);
    return lead;
  }

  async getLead(id: string): Promise<Lead | undefined> {
    return this.leads.get(id);
  }

  async listLeads(): Promise<Lead[]> {
    return [...this.leads.values()];
  }

  async findLeadByDedupKey(dedupKey: string): Promise<Lead | undefined> {
    return [...this.leads.values()].find((l) => l.dedupKey === dedupKey);
  }

  async transitionLead(id: string, to: LeadStatus, actor: string): Promise<Lead> {
    const lead = this.leads.get(id);
    if (!lead) throw new Error(`lead não encontrado: ${id}`);
    assertTransition(lead.status, to);
    const updated: Lead = { ...lead, status: to, updatedAt: new Date().toISOString() };
    this.leads.set(id, updated);
    void actor;
    return updated;
  }

  async updateLead(id: string, patch: Partial<Lead>): Promise<Lead> {
    const lead = this.leads.get(id);
    if (!lead) throw new Error(`lead não encontrado: ${id}`);
    const updated: Lead = { ...lead, ...patch, id: lead.id, updatedAt: new Date().toISOString() };
    this.leads.set(id, updated);
    return updated;
  }

  // ---------- missions & tasks ----------
  async createMission(input: {
    goal: string;
    requester: string;
    leadId?: string;
    companyId?: string;
    opportunityId?: string;
    correlationId: string;
    createdBy: string;
  }): Promise<Mission> {
    const now = new Date().toISOString();
    const mission: Mission = {
      id: randomUUID(),
      workspaceId: this.workspace.id,
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      ...(input.companyId !== undefined ? { companyId: input.companyId } : {}),
      ...(input.opportunityId !== undefined ? { opportunityId: input.opportunityId } : {}),
      requester: input.requester,
      goal: input.goal,
      status: "draft",
      correlationId: input.correlationId,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.missions.set(mission.id, mission);
    return mission;
  }

  async getMission(id: string): Promise<Mission | undefined> {
    return this.missions.get(id);
  }

  async listMissions(): Promise<Mission[]> {
    return [...this.missions.values()];
  }

  async setMissionStatus(id: string, status: Mission["status"]): Promise<Mission> {
    const m = this.missions.get(id);
    if (!m) throw new Error(`missão não encontrada: ${id}`);
    const updated = { ...m, status, updatedAt: new Date().toISOString() };
    this.missions.set(id, updated);
    return updated;
  }

  async createTask(input: {
    missionId: string;
    assigneeId: string;
    title: string;
    correlationId: string;
    dueAt?: string;
    dependsOn?: string[];
  }): Promise<Task> {
    const task: Task = {
      id: randomUUID(),
      missionId: input.missionId,
      assigneeId: input.assigneeId,
      title: input.title,
      status: "assigned",
      ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
      dependsOn: input.dependsOn ?? [],
      correlationId: input.correlationId,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async listTasks(missionId?: string): Promise<Task[]> {
    const all = [...this.tasks.values()];
    return missionId ? all.filter((t) => t.missionId === missionId) : all;
  }

  async setTaskStatus(id: string, status: Task["status"]): Promise<Task> {
    const t = this.tasks.get(id);
    if (!t) throw new Error(`task não encontrada: ${id}`);
    const updated = { ...t, status };
    this.tasks.set(id, updated);
    return updated;
  }

  async assign(missionId: string, agentId: string, role: string, assignedBy: string): Promise<AgentAssignmentRecord> {
    const a: AgentAssignmentRecord = {
      id: randomUUID(),
      missionId,
      agentId,
      role,
      assignedBy,
      assignedAt: new Date().toISOString(),
    };
    this.assignments.set(a.id, a);
    return a;
  }

  async listAssignments(missionId?: string): Promise<AgentAssignmentRecord[]> {
    const all = [...this.assignments.values()];
    return missionId ? all.filter((a) => a.missionId === missionId) : all;
  }

  // ---------- runs & steps ----------
  async createRun(input: {
    missionId: string;
    agentId: string;
    correlationId: string;
    provider?: string;
    mock?: boolean;
    input?: Record<string, unknown>;
  }): Promise<ExecutionRun> {
    const now = new Date().toISOString();
    const run: ExecutionRun = {
      id: randomUUID(),
      missionId: input.missionId,
      agentId: input.agentId,
      provider: input.provider ?? "mock",
      mock: input.mock ?? true,
      status: "queued",
      costUnits: 0,
      durationMs: 0,
      ...(input.input !== undefined ? { input: input.input } : {}),
      correlationId: input.correlationId,
      createdAt: now,
      updatedAt: now,
    };
    this.runs.set(run.id, run);
    return run;
  }

  async getRun(id: string): Promise<ExecutionRun | undefined> {
    return this.runs.get(id);
  }

  async listRuns(missionId?: string): Promise<ExecutionRun[]> {
    const all = [...this.runs.values()];
    return missionId ? all.filter((r) => r.missionId === missionId) : all;
  }

  async setRunStatus(
    id: string,
    status: ExecutionRun["status"],
    error?: string,
    meta?: { durationMs?: number; costUnits?: number; output?: Record<string, unknown> },
  ): Promise<ExecutionRun> {
    const r = this.runs.get(id);
    if (!r) throw new Error(`run não encontrada: ${id}`);
    const updated: ExecutionRun = {
      ...r,
      status,
      updatedAt: new Date().toISOString(),
      ...(error !== undefined ? { error } : {}),
      ...(meta?.durationMs !== undefined ? { durationMs: meta.durationMs } : {}),
      ...(meta?.costUnits !== undefined ? { costUnits: meta.costUnits } : {}),
      ...(meta?.output !== undefined ? { output: meta.output } : {}),
    };
    this.runs.set(id, updated);
    return updated;
  }

  async addStep(input: {
    runId: string;
    tool: string;
    action: string;
    inputRef?: string;
    outputRef?: string;
    decision?: Record<string, unknown>;
  }): Promise<ExecutionStep> {
    const runSteps = this.steps.filter((s) => s.runId === input.runId);
    const step: ExecutionStep = {
      id: randomUUID(),
      runId: input.runId,
      seq: runSteps.length + 1,
      tool: input.tool,
      action: input.action,
      ...(input.inputRef !== undefined ? { inputRef: input.inputRef } : {}),
      ...(input.outputRef !== undefined ? { outputRef: input.outputRef } : {}),
      ...(input.decision !== undefined ? { decision: input.decision } : {}),
      createdAt: new Date().toISOString(),
    };
    this.steps.push(step);
    return step;
  }

  async listSteps(runId?: string): Promise<ExecutionStep[]> {
    return runId ? this.steps.filter((s) => s.runId === runId) : this.steps;
  }

  // ---------- approvals ----------
  async createApproval(input: {
    missionId: string;
    action: string;
    scope: string;
    reason: string;
    preview: Record<string, unknown>;
    requestedBy: string;
    approverRole: string;
    correlationId: string;
    expiresAt?: string;
  }): Promise<ApprovalRequest> {
    const now = new Date().toISOString();
    const approval: ApprovalRequest = {
      id: randomUUID(),
      missionId: input.missionId,
      action: input.action,
      scope: input.scope,
      reason: input.reason,
      preview: input.preview,
      requestedBy: input.requestedBy,
      approverRole: input.approverRole,
      status: "pending",
      correlationId: input.correlationId,
      createdAt: now,
      ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    };
    this.approvals.set(approval.id, approval);
    return approval;
  }

  async getApproval(id: string): Promise<ApprovalRequest | undefined> {
    return this.approvals.get(id);
  }

  async listApprovals(status?: ApprovalRequest["status"]): Promise<ApprovalRequest[]> {
    const all = [...this.approvals.values()];
    return status ? all.filter((a) => a.status === status) : all;
  }

  async decideApproval(
    id: string,
    decision: "approved" | "rejected",
    decidedBy: string,
    reason?: string,
  ): Promise<ApprovalRequest> {
    const a = this.approvals.get(id);
    if (!a) throw new Error(`approval não encontrada: ${id}`);
    if (a.status !== "pending") throw new Error(`approval ${id} já decidida (${a.status})`);
    if (a.expiresAt && a.expiresAt < new Date().toISOString()) {
      const expired = { ...a, status: "expired" as const };
      this.approvals.set(id, expired);
      throw new Error("approval expirada");
    }
    const updated: ApprovalRequest = {
      ...a,
      status: decision,
      decision,
      decidedBy,
      decidedAt: new Date().toISOString(),
      ...(reason !== undefined ? { decidedReason: reason } : {}),
    };
    this.approvals.set(id, updated);
    return updated;
  }

  // ---------- drafts ----------
  async createDraft(input: {
    missionId?: string;
    leadId?: string;
    companyId?: string;
    opportunityId?: string;
    channel: Channel;
    recipientPolicy: string;
    template?: string;
    claimRefs: string[];
    text: string;
    createdBy: string;
  }): Promise<CommercialDraft> {
    const now = new Date().toISOString();
    const draft: CommercialDraft = {
      id: randomUUID(),
      ...(input.missionId !== undefined ? { missionId: input.missionId } : {}),
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      ...(input.companyId !== undefined ? { companyId: input.companyId } : {}),
      ...(input.opportunityId !== undefined ? { opportunityId: input.opportunityId } : {}),
      channel: input.channel,
      recipientPolicy: input.recipientPolicy,
      ...(input.template !== undefined ? { template: input.template } : {}),
      claimRefs: input.claimRefs,
      text: input.text,
      version: 1,
      status: "draft",
      simulated: true,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    };
    this.drafts.set(draft.id, draft);
    return draft;
  }

  async getDraft(id: string): Promise<CommercialDraft | undefined> {
    return this.drafts.get(id);
  }

  async listDrafts(): Promise<CommercialDraft[]> {
    return [...this.drafts.values()];
  }

  async setDraftStatus(id: string, status: CommercialDraft["status"]): Promise<CommercialDraft> {
    const d = this.drafts.get(id);
    if (!d) throw new Error(`draft não encontrado: ${id}`);
    const updated = { ...d, status, updatedAt: new Date().toISOString() };
    this.drafts.set(id, updated);
    return updated;
  }

  // ---------- channel permissions ----------
  channelPermission(channel: Channel): ChannelPermissionRecord {
    const p = this.channelPermissions.get(channel);
    if (!p) throw new Error(`canal desconhecido: ${channel}`);
    return p;
  }

  // ---------- audit ----------
  async appendAudit(event: AuditEvent): Promise<void> {
    this.auditLog.push(event);
  }

  async listAudit(filter?: { correlationId?: string; outcome?: AuditEvent["outcome"]; limit?: number }): Promise<AuditEvent[]> {
    let out = this.auditLog;
    if (filter?.correlationId) out = out.filter((a) => a.correlationId === filter.correlationId);
    if (filter?.outcome) out = out.filter((a) => a.outcome === filter.outcome);
    return out.slice(-(filter?.limit ?? 500));
  }

  // ---------- backup / restore do estado in-memory (GENESIS G03) ----------
  // Envelope versionado com SHA-256 do JSON canônico do estado. O restore
  // verifica formato, workspace e hash ANTES de tocar no estado, e a troca é
  // atômica no processo (novos Maps montados primeiro, swap síncrono depois).
  // Sessões NÃO entram no backup por desenho: restaurar sessões ressuscitaria
  // sessões revogadas/expiradas. O backup contém hashes scrypt de senha —
  // trate o arquivo como segredo (0600, nunca vai para o pacote final).
  exportState(): StateBackupEnvelope {
    const byId = <T extends { id: string }>(rows: T[]): T[] =>
      [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const state: StateBackupEnvelope["state"] = {
      users: byId([...this.users.values()]),
      leads: byId([...this.leads.values()]),
      missions: byId([...this.missions.values()]),
      tasks: byId([...this.tasks.values()]),
      runs: byId([...this.runs.values()]),
      steps: [...this.steps].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
      approvals: byId([...this.approvals.values()]),
      drafts: byId([...this.drafts.values()]),
      assignments: [...this.assignments.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
      channelPermissions: [...this.channelPermissions.values()].sort((a, b) =>
        a.channel < b.channel ? -1 : 1,
      ),
      audit: [...this.auditLog],
    };
    return {
      format: "bgo-state-backup-v1",
      exportedAt: new Date().toISOString(),
      workspaceSlug: this.workspace.slug,
      sha256: createHash("sha256").update(stableStringify(state)).digest("hex"),
      state,
    };
  }

  importState(envelope: StateBackupEnvelope): StateBackupSummary {
    if (!envelope || envelope.format !== "bgo-state-backup-v1") {
      throw new Error("backup inválido: formato desconhecido (esperado bgo-state-backup-v1)");
    }
    if (envelope.workspaceSlug !== this.workspace.slug) {
      throw new Error(
        `backup de outro workspace (${envelope.workspaceSlug}); este é ${this.workspace.slug} — restore recusado`,
      );
    }
    if (!envelope.state || typeof envelope.state !== "object") {
      throw new Error("backup inválido: estado ausente");
    }
    const expect = createHash("sha256").update(stableStringify(envelope.state)).digest("hex");
    if (expect !== envelope.sha256) {
      throw new Error("backup CORROMPIDO: SHA-256 divergente — restore recusado");
    }
    const s = envelope.state;
    const req = (key: keyof StateBackupEnvelope["state"]): unknown[] => {
      const v = (s as Record<string, unknown>)[key];
      if (!Array.isArray(v)) throw new Error(`backup inválido: '${key}' ausente ou não é lista`);
      return v;
    };
    // Monta tudo antes de tocar no estado atual (falha aqui = nada muda).
    const users = new Map((req("users") as UserAccount[]).map((u) => [u.id, u]));
    const leads = new Map((req("leads") as Lead[]).map((l) => [l.id, l]));
    const missions = new Map((req("missions") as Mission[]).map((m) => [m.id, m]));
    const tasks = new Map((req("tasks") as Task[]).map((t) => [t.id, t]));
    const runs = new Map((req("runs") as ExecutionRun[]).map((r) => [r.id, r]));
    const steps = req("steps") as ExecutionStep[];
    const approvals = new Map((req("approvals") as ApprovalRequest[]).map((a) => [a.id, a]));
    const drafts = new Map((req("drafts") as CommercialDraft[]).map((d) => [d.id, d]));
    const assignments = new Map(
      (req("assignments") as AgentAssignmentRecord[]).map((a) => [a.id, a]),
    );
    const channelPermissions = new Map(
      (req("channelPermissions") as ChannelPermissionRecord[]).map((p) => [p.channel, p]),
    );
    const audit = req("audit") as AuditEvent[];
    // Swap atômico (síncrono, sem await no meio).
    this.users.clear();
    for (const [k, v] of users) this.users.set(k, v);
    this.leads.clear();
    for (const [k, v] of leads) this.leads.set(k, v);
    this.missions.clear();
    for (const [k, v] of missions) this.missions.set(k, v);
    this.tasks.clear();
    for (const [k, v] of tasks) this.tasks.set(k, v);
    this.runs.clear();
    for (const [k, v] of runs) this.runs.set(k, v);
    this.steps.length = 0;
    this.steps.push(...steps);
    this.approvals.clear();
    for (const [k, v] of approvals) this.approvals.set(k, v);
    this.drafts.clear();
    for (const [k, v] of drafts) this.drafts.set(k, v);
    this.assignments.clear();
    for (const [k, v] of assignments) this.assignments.set(k, v);
    this.channelPermissions.clear();
    for (const [k, v] of channelPermissions) this.channelPermissions.set(k, v);
    this.auditLog.length = 0;
    this.auditLog.push(...audit);
    return {
      users: users.size,
      leads: leads.size,
      missions: missions.size,
      tasks: tasks.size,
      runs: runs.size,
      steps: steps.length,
      approvals: approvals.size,
      drafts: drafts.size,
      assignments: assignments.size,
      audit: audit.length,
    };
  }
}

/** JSON canônico (chaves ordenadas) para o SHA-256 do backup. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export interface StateBackupEnvelope {
  format: "bgo-state-backup-v1";
  exportedAt: string;
  workspaceSlug: string;
  sha256: string;
  state: {
    users: UserAccount[];
    leads: Lead[];
    missions: Mission[];
    tasks: Task[];
    runs: ExecutionRun[];
    steps: ExecutionStep[];
    approvals: ApprovalRequest[];
    drafts: CommercialDraft[];
    assignments: AgentAssignmentRecord[];
    channelPermissions: ChannelPermissionRecord[];
    audit: AuditEvent[];
  };
}

export interface StateBackupSummary {
  users: number;
  leads: number;
  missions: number;
  tasks: number;
  runs: number;
  steps: number;
  approvals: number;
  drafts: number;
  assignments: number;
  audit: number;
}
