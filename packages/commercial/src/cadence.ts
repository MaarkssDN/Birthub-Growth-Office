import { randomUUID } from "node:crypto";

/**
 * Cadência comercial supervisionada — Onda 19 (ABSOLUTE ABS03).
 *
 * Estados por oportunidade: pending → drafted → approved → scheduled
 * (suppressed/completed são terminais de bloqueio/conclusão).
 *
 * Regras invioláveis:
 * - Nenhum rascunho sai sem `approved` (gate humano); o envio real segue
 *   bloqueado pelo policy engine (AGENTS.md regra 2) — a cadência agenda
 *   apenas o *vencimento* do follow-up, nunca o disparo.
 * - Opt-out/supressão bloqueia até o rascunho: `canDraft` retorna false e
 *   `transition` para `drafted` é recusada quando suprimido.
 * - Janela/quiet hours: follow-ups só vencem fora da janela de silêncio
 *   (padrão 20h–08h America/Sao_Paulo); `nextAllowedTime` é pura e testada.
 */

export const CADENCE_STATES = ["pending", "drafted", "approved", "scheduled", "suppressed", "completed"] as const;
export type CadenceState = (typeof CADENCE_STATES)[number];

export const CADENCE_TRANSITIONS: Record<CadenceState, CadenceState[]> = {
  pending: ["drafted", "suppressed"],
  drafted: ["approved", "pending", "suppressed"],
  approved: ["scheduled", "drafted", "suppressed"],
  scheduled: ["completed", "pending", "suppressed"],
  suppressed: [],
  completed: ["pending"],
};

export function assertCadenceTransition(from: CadenceState, to: CadenceState): void {
  if (!CADENCE_TRANSITIONS[from].includes(to)) {
    throw new Error(`transição de cadência inválida: ${from} → ${to}`);
  }
}

export interface CadenceWindowPolicy {
  timezone: string;
  /** hora local de início do silêncio (0–23, inclusiva) */
  quietStartHour: number;
  /** hora local de fim do silêncio (0–23, exclusiva) */
  quietEndHour: number;
  /** quando true, follow-ups não vencem em sábado/domingo */
  businessDaysOnly?: boolean;
}

export const DEFAULT_CADENCE_POLICY: CadenceWindowPolicy = {
  timezone: "America/Sao_Paulo",
  quietStartHour: 20,
  quietEndHour: 8,
  businessDaysOnly: true,
};

function partsInTimezone(date: Date, timezone: string): { hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    hour12: false,
    weekday: "short",
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const weekdayName = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekdayName);
  return { hour, weekday };
}

export function isWithinQuietHours(date: Date, policy: CadenceWindowPolicy): boolean {
  const { hour, weekday } = partsInTimezone(date, policy.timezone);
  if (policy.businessDaysOnly === true && (weekday === 0 || weekday === 6)) return true;
  const { quietStartHour: start, quietEndHour: end } = policy;
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

/**
 * Próximo instante permitido para o vencimento de um follow-up.
 * Varre de 5 em 5 minutos a partir de `from` (teto: 7 dias). Pura.
 */
export function nextAllowedTime(from: Date, policy: CadenceWindowPolicy): Date {
  const stepMs = 5 * 60 * 1000;
  const deadline = from.getTime() + 7 * 24 * 60 * 60 * 1000;
  let t = from.getTime() + stepMs;
  while (t <= deadline) {
    const d = new Date(t);
    if (!isWithinQuietHours(d, policy)) return d;
    t += stepMs;
  }
  throw new Error("nenhum horário permitido nos próximos 7 dias (política de janela inválida?)");
}

export interface Cadence {
  id: string;
  workspaceId: string;
  opportunityId: string;
  leadId?: string;
  state: CadenceState;
  windowPolicy: CadenceWindowPolicy;
  nextFollowUpAt?: string;
  jobId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CadenceStorePort {
  enroll(input: { workspaceId: string; opportunityId: string; leadId?: string; windowPolicy?: CadenceWindowPolicy }): Promise<Cadence>;
  get(id: string): Promise<Cadence | undefined>;
  getByOpportunity(opportunityId: string): Promise<Cadence | undefined>;
  transition(id: string, to: CadenceState, opts?: { nextFollowUpAt?: string; jobId?: string }): Promise<Cadence>;
  setSchedule(id: string, nextFollowUpAt: string, jobId?: string): Promise<Cadence>;
  list(workspaceId: string): Promise<Cadence[]>;
  listByState(workspaceId: string, state: CadenceState): Promise<Cadence[]>;
}

/** Implementação em memória (testes + API sem Postgres; ver PrismaCadenceStore em @bgo/db). */
export class MemoryCadenceStore implements CadenceStorePort {
  private map = new Map<string, Cadence>();

  async enroll(input: {
    workspaceId: string;
    opportunityId: string;
    leadId?: string;
    windowPolicy?: CadenceWindowPolicy;
  }): Promise<Cadence> {
    const existing = [...this.map.values()].find((c) => c.opportunityId === input.opportunityId);
    if (existing) return existing;
    const now = new Date().toISOString();
    const cadence: Cadence = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      opportunityId: input.opportunityId,
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      state: "pending",
      windowPolicy: input.windowPolicy ?? DEFAULT_CADENCE_POLICY,
      createdAt: now,
      updatedAt: now,
    };
    this.map.set(cadence.id, cadence);
    return cadence;
  }

  async get(id: string): Promise<Cadence | undefined> {
    return this.map.get(id);
  }

  async getByOpportunity(opportunityId: string): Promise<Cadence | undefined> {
    return [...this.map.values()].find((c) => c.opportunityId === opportunityId);
  }

  async transition(id: string, to: CadenceState, opts?: { nextFollowUpAt?: string; jobId?: string }): Promise<Cadence> {
    const cur = this.map.get(id);
    if (!cur) throw new Error(`cadência não encontrada: ${id}`);
    assertCadenceTransition(cur.state, to);
    const next: Cadence = {
      ...cur,
      state: to,
      ...(opts?.nextFollowUpAt !== undefined ? { nextFollowUpAt: opts.nextFollowUpAt } : {}),
      ...(opts?.jobId !== undefined ? { jobId: opts.jobId } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.map.set(id, next);
    return next;
  }

  async setSchedule(id: string, nextFollowUpAt: string, jobId?: string): Promise<Cadence> {
    const cur = this.map.get(id);
    if (!cur) throw new Error(`cadência não encontrada: ${id}`);
    const next: Cadence = {
      ...cur,
      nextFollowUpAt,
      ...(jobId !== undefined ? { jobId } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.map.set(id, next);
    return next;
  }

  async list(workspaceId: string): Promise<Cadence[]> {
    return [...this.map.values()].filter((c) => c.workspaceId === workspaceId);
  }

  async listByState(workspaceId: string, state: CadenceState): Promise<Cadence[]> {
    return (await this.list(workspaceId)).filter((c) => c.state === state);
  }
}

/**
 * Porta da fila de follow-ups (contrato API ↔ worker; nunca BullMQ direto).
 *
 * Idempotência: a chave do job é `cadence-followup:<cadenceId>:<nextFollowUpAt>` —
 * o MESMO vencimento reagendado deduplica, mas um novo ciclo (outro
 * vencimento) cria um job novo. O `jobId` devolvido É a chave e é o que o
 * cancelamento usa (a cadência o persiste).
 */
export interface CadenceQueuePort {
  scheduleFollowUp(
    input: { cadenceId: string; opportunityId: string; leadId?: string; correlationId: string; nextFollowUpAt: string },
    delayMs: number,
  ): Promise<{ jobId: string }>;
  cancelScheduled(jobId: string): Promise<boolean>;
}

export interface WeeklyCadenceReport {
  weekStart: string;
  weekEnd: string;
  enrolled: number;
  byState: Record<CadenceState, number>;
  scheduledThisWeek: number;
  dueThisWeek: number;
  suppressed: number;
  /** rascunhos que NÃO foram criados porque o titular estava suprimido */
  draftsBlockedByOptOut: number;
}

/**
 * Relatório semanal de cadência para o operador. Os números são derivados
 * das tabelas-fonte (cadências + timeline) — a consistência é provada em
 * teste (relatório vs. contagem direta das fontes).
 */
export function buildWeeklyCadenceReport(
  cadences: Cadence[],
  timelineKinds: { kind: string; occurredAt: string }[],
  weekStart: Date,
): WeeklyCadenceReport {
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);
  const inWeek = (iso: string): boolean => {
    const t = new Date(iso).getTime();
    return t >= weekStart.getTime() && t < weekEnd.getTime();
  };
  const byState = Object.fromEntries(CADENCE_STATES.map((s) => [s, 0])) as Record<CadenceState, number>;
  for (const c of cadences) byState[c.state] += 1;
  const scheduledThisWeek = cadences.filter(
    (c) => c.state === "scheduled" && c.nextFollowUpAt !== undefined && inWeek(c.nextFollowUpAt),
  ).length;
  const dueThisWeek = cadences.filter(
    (c) => c.nextFollowUpAt !== undefined && inWeek(c.nextFollowUpAt),
  ).length;
  return {
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    enrolled: cadences.length,
    byState,
    scheduledThisWeek,
    dueThisWeek,
    suppressed: byState.suppressed,
    draftsBlockedByOptOut: timelineKinds.filter((e) => e.kind === "followup_blocked" && inWeek(e.occurredAt)).length,
  };
}
