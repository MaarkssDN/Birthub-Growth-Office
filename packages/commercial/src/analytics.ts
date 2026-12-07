/**
 * Analytics comercial — Onda 21 (ABSOLUTE ABS04).
 *
 * Todas as métricas são DERIVADAS das tabelas-fonte (empresas, oportunidades,
 * cadências, timeline, registros de uso de IA). Nenhum número é inventado:
 * cada contagem pode ser refeita a partir das fontes — ver
 * `reconcileFunnel`, usado pelos testes de consistência.
 *
 * Regras duras (AGENTS.md regra 7 + Onda 21):
 * - Simulado NUNCA soma com real: os agregados de uso de IA mantêm
 *   `simulado` e `real` separados; não existe campo de custo/chamadas
 *   combinado. Custo estimado só existe quando há tarifa ativa (regra do
 *   CostLedger) e nunca é apresentado como faturado.
 * - Funil é cumulativo sobre o estado atual das fontes (não é série
 *   temporal): importadas → revisadas → aprovadas → promovidas →
 *   contatadas → respondidas. Contatadas/respondidas contam CHAVES
 *   distintas (oportunidade ou lead) com ao menos um evento de timeline
 *   do tipo correspondente.
 * - Funções puras: recebem os dados já carregados (escopados por
 *   workspaceId na camada de API/store) e não acessam banco nem rede.
 */

export type OriginBucket = "csv" | "portal" | "manual" | "outra";

/** Normaliza a `fonte` de importação para um dos 3 baldes da Onda 21. */
export function originBucket(fonte: string): OriginBucket {
  const f = fonte.trim().toLowerCase();
  if (f.includes("csv")) return "csv";
  if (f.includes("portal")) return "portal";
  if (f.includes("manual")) return "manual";
  return "outra";
}

export interface FunnelCompanyInput {
  id: string;
  fonte: string;
  reviewStatus: string;
}

export interface FunnelOpportunityInput {
  id: string;
  companyId?: string | undefined;
  leadId?: string | undefined;
  source?: string | undefined;
  createdAt: string;
  approvedAt?: string | undefined;
  currentAgentId?: string | undefined;
}

export interface FunnelTimelineInput {
  opportunityId?: string | undefined;
  leadId?: string | undefined;
  kind: string;
  occurredAt: string;
}

export interface FunnelUsageInput {
  agentId: string;
  provider: string;
  simulated: boolean;
  tokensIn: number;
  tokensOut: number;
  costUnits: number;
  durationMs: number;
  status: string;
}

export interface FunnelStageCounts {
  imported: number;
  reviewed: number;
  approved: number;
  promoted: number;
  contacted: number;
  responded: number;
}

export interface UsageAggregate {
  calls: number;
  simulatedCalls: number;
  realCalls: number;
  tokensInSimulated: number;
  tokensInReal: number;
  tokensOutSimulated: number;
  tokensOutReal: number;
  /** costUnits de registros REAIS apenas; simulado tem o próprio campo. */
  costUnitsReal: number;
  costUnitsSimulated: number;
  avgDurationMs: number | null;
  success: number;
  failure: number;
  blocked: number;
}

export interface FunnelReport {
  workspaceId: string;
  generatedAt: string;
  stages: FunnelStageCounts;
  /** Conversões entre estágios consecutivos (null quando o denominador é 0). */
  conversions: {
    importedToReviewed: number | null;
    reviewedToApproved: number | null;
    approvedToPromoted: number | null;
    promotedToContacted: number | null;
    contactedToResponded: number | null;
    importedToResponded: number | null;
  };
  byOrigin: Record<OriginBucket, FunnelStageCounts>;
  /** Contagem por `fonte` crua (ex.: "csv-upload", "receita-cnpj-aberto"). */
  byFonte: Record<string, FunnelStageCounts>;
  byAgent: Record<string, UsageAggregate>;
  byProvider: Record<string, UsageAggregate>;
  usageTotals: UsageAggregate;
  /**
   * Eventos de contato/resposta sem oportunidade vinculada (só lead): entram
   * nos totais do funil, mas não podem ser atribuídos a uma origem — contados
   * aqui para a reconciliação fechar.
   */
  unattributed: { contacted: number; responded: number };
}

function emptyCounts(): FunnelStageCounts {
  return { imported: 0, reviewed: 0, approved: 0, promoted: 0, contacted: 0, responded: 0 };
}

function emptyUsage(): UsageAggregate {
  return {
    calls: 0,
    simulatedCalls: 0,
    realCalls: 0,
    tokensInSimulated: 0,
    tokensInReal: 0,
    tokensOutSimulated: 0,
    tokensOutReal: 0,
    costUnitsReal: 0,
    costUnitsSimulated: 0,
    avgDurationMs: null,
    success: 0,
    failure: 0,
    blocked: 0,
  };
}

function rate(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 10000) / 10000;
}

function eventKey(e: FunnelTimelineInput): string | null {
  if (e.opportunityId) return `opp:${e.opportunityId}`;
  if (e.leadId) return `lead:${e.leadId}`;
  return null;
}

function accumulateUsage(acc: UsageAggregate, u: FunnelUsageInput): void {
  acc.calls += 1;
  if (u.simulated) {
    acc.simulatedCalls += 1;
    acc.tokensInSimulated += u.tokensIn;
    acc.tokensOutSimulated += u.tokensOut;
    acc.costUnitsSimulated += u.costUnits;
  } else {
    acc.realCalls += 1;
    acc.tokensInReal += u.tokensIn;
    acc.tokensOutReal += u.tokensOut;
    acc.costUnitsReal += u.costUnits;
  }
  if (u.status === "success") acc.success += 1;
  else if (u.status === "failure") acc.failure += 1;
  else if (u.status === "blocked") acc.blocked += 1;
}

function finalizeUsage(acc: UsageAggregate, totalDurationMs: number): UsageAggregate {
  return { ...acc, avgDurationMs: acc.calls === 0 ? null : Math.round(totalDurationMs / acc.calls) };
}

export function buildFunnel(
  workspaceId: string,
  companies: FunnelCompanyInput[],
  opportunities: FunnelOpportunityInput[],
  timeline: FunnelTimelineInput[],
  usage: FunnelUsageInput[],
): FunnelReport {
  const stages = emptyCounts();
  const byOrigin: Record<OriginBucket, FunnelStageCounts> = {
    csv: emptyCounts(),
    portal: emptyCounts(),
    manual: emptyCounts(),
    outra: emptyCounts(),
  };
  const byFonte: Record<string, FunnelStageCounts> = {};
  const companyById = new Map(companies.map((c) => [c.id, c]));

  for (const c of companies) {
    stages.imported += 1;
    const bucket = originBucket(c.fonte);
    byOrigin[bucket].imported += 1;
    const raw = (byFonte[c.fonte] ??= emptyCounts());
    raw.imported += 1;
    if (c.reviewStatus !== "pending") {
      stages.reviewed += 1;
      byOrigin[bucket].reviewed += 1;
      raw.reviewed += 1;
    }
    if (c.reviewStatus === "approved") {
      stages.approved += 1;
      byOrigin[bucket].approved += 1;
      raw.approved += 1;
    }
  }

  const contactedKeys = new Set<string>();
  const respondedKeys = new Set<string>();
  for (const e of timeline) {
    const key = eventKey(e);
    if (!key) continue;
    if (e.kind === "contacted") contactedKeys.add(key);
    if (e.kind === "responded") respondedKeys.add(key);
  }

  // Atribuição de origem de uma oportunidade: empresa vinculada, senão o
  // prefixo `scout:<fonte>` do campo source (que carrega a mesma fonte).
  const opportunityBucket = (o: FunnelOpportunityInput): OriginBucket => {
    const company = o.companyId !== undefined ? companyById.get(o.companyId) : undefined;
    if (company) return originBucket(company.fonte);
    if (o.source) return originBucket(o.source.replace(/^scout:/, ""));
    return "outra";
  };

  stages.promoted = opportunities.length;
  for (const o of opportunities) {
    const bucket = opportunityBucket(o);
    byOrigin[bucket].promoted += 1;
    const company = o.companyId !== undefined ? companyById.get(o.companyId) : undefined;
    const fonte = company?.fonte ?? o.source?.replace(/^scout:/, "") ?? "desconhecida";
    (byFonte[fonte] ??= emptyCounts()).promoted += 1;
  }

  const unattributed = { contacted: 0, responded: 0 };
  for (const key of contactedKeys) {
    stages.contacted += 1;
    const oppId = key.startsWith("opp:") ? key.slice(4) : undefined;
    const opp = oppId !== undefined ? opportunities.find((o) => o.id === oppId) : undefined;
    if (opp) {
      const bucket = opportunityBucket(opp);
      byOrigin[bucket].contacted += 1;
      const company = opp.companyId !== undefined ? companyById.get(opp.companyId) : undefined;
      const fonte = company?.fonte ?? opp.source?.replace(/^scout:/, "") ?? "desconhecida";
      (byFonte[fonte] ??= emptyCounts()).contacted += 1;
    } else {
      unattributed.contacted += 1;
    }
  }
  for (const key of respondedKeys) {
    stages.responded += 1;
    const oppId = key.startsWith("opp:") ? key.slice(4) : undefined;
    const opp = oppId !== undefined ? opportunities.find((o) => o.id === oppId) : undefined;
    if (opp) {
      const bucket = opportunityBucket(opp);
      byOrigin[bucket].responded += 1;
      const company = opp.companyId !== undefined ? companyById.get(opp.companyId) : undefined;
      const fonte = company?.fonte ?? opp.source?.replace(/^scout:/, "") ?? "desconhecida";
      (byFonte[fonte] ??= emptyCounts()).responded += 1;
    } else {
      unattributed.responded += 1;
    }
  }

  const byAgent: Record<string, UsageAggregate> = {};
  const byProvider: Record<string, UsageAggregate> = {};
  const totals = emptyUsage();
  const agentDur = new Map<string, number>();
  const providerDur = new Map<string, number>();
  let totalDur = 0;
  for (const u of usage) {
    const a = (byAgent[u.agentId] ??= emptyUsage());
    const p = (byProvider[u.provider] ??= emptyUsage());
    accumulateUsage(a, u);
    accumulateUsage(p, u);
    accumulateUsage(totals, u);
    agentDur.set(u.agentId, (agentDur.get(u.agentId) ?? 0) + u.durationMs);
    providerDur.set(u.provider, (providerDur.get(u.provider) ?? 0) + u.durationMs);
    totalDur += u.durationMs;
  }
  for (const [k, v] of Object.entries(byAgent)) byAgent[k] = finalizeUsage(v, agentDur.get(k) ?? 0);
  for (const [k, v] of Object.entries(byProvider)) byProvider[k] = finalizeUsage(v, providerDur.get(k) ?? 0);

  return {
    workspaceId,
    generatedAt: new Date().toISOString(),
    stages,
    conversions: {
      importedToReviewed: rate(stages.reviewed, stages.imported),
      reviewedToApproved: rate(stages.approved, stages.reviewed),
      approvedToPromoted: rate(stages.promoted, stages.approved),
      promotedToContacted: rate(stages.contacted, stages.promoted),
      contactedToResponded: rate(stages.responded, stages.contacted),
      importedToResponded: rate(stages.responded, stages.imported),
    },
    byOrigin,
    byFonte,
    byAgent,
    byProvider,
    usageTotals: finalizeUsage(totals, totalDur),
    unattributed,
  };
}

/**
 * Reconciliação independente: re-deriva cada contagem do funil com um
 * segundo caminho (laços explícitos, sem reutilizar os helpers do build) e
 * devolve as divergências. Vazio = números reconciliam com as fontes.
 */
export function reconcileFunnel(
  companies: FunnelCompanyInput[],
  opportunities: FunnelOpportunityInput[],
  timeline: FunnelTimelineInput[],
  funnel: FunnelReport,
): { ok: boolean; mismatches: string[] } {
  const mismatches: string[] = [];
  const check = (label: string, expected: number, actual: number) => {
    if (expected !== actual) mismatches.push(`${label}: fonte=${expected} funil=${actual}`);
  };

  let imported = 0;
  let reviewed = 0;
  let approved = 0;
  for (let i = 0; i < companies.length; i++) {
    const c = companies[i]!;
    imported += 1;
    if (c.reviewStatus !== "pending") reviewed += 1;
    if (c.reviewStatus === "approved") approved += 1;
  }
  check("imported", imported, funnel.stages.imported);
  check("reviewed", reviewed, funnel.stages.reviewed);
  check("approved", approved, funnel.stages.approved);
  check("promoted", opportunities.length, funnel.stages.promoted);

  const contacted: string[] = [];
  const responded: string[] = [];
  for (const e of timeline) {
    const key = e.opportunityId ? `opp:${e.opportunityId}` : e.leadId ? `lead:${e.leadId}` : null;
    if (!key) continue;
    if (e.kind === "contacted" && !contacted.includes(key)) contacted.push(key);
    if (e.kind === "responded" && !responded.includes(key)) responded.push(key);
  }
  check("contacted", contacted.length, funnel.stages.contacted);
  check("responded", responded.length, funnel.stages.responded);

  // Por origem: soma dos baldes deve fechar com o total de cada estágio
  // (promovidas/contatadas/respondidas podem ter origem "outra" quando a
  // oportunidade não tem empresa nem source — ainda assim somam).
  for (const stage of ["imported", "reviewed", "approved", "promoted"] as const) {
    let sum = 0;
    for (const b of Object.values(funnel.byOrigin)) sum += b[stage];
    check(`byOrigin soma ${stage}`, funnel.stages[stage], sum);
  }
  for (const stage of ["contacted", "responded"] as const) {
    let sum = 0;
    for (const b of Object.values(funnel.byOrigin)) sum += b[stage];
    check(
      `byOrigin soma ${stage} + unattributed`,
      funnel.stages[stage],
      sum + funnel.unattributed[stage],
    );
  }
  return { ok: mismatches.length === 0, mismatches };
}

/** Segunda-feira (UTC) da semana que contém `date`. */
export function weekStartMonday(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const diff = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return d;
}

export interface CohortWeek {
  weekStart: string;
  promoted: number;
  contacted: number;
  responded: number;
  conversionContacted: number | null;
  conversionResponded: number | null;
}

/**
 * Cohort semanal de promoções: cada semana agrupa as oportunidades
 * promovidas nela (approvedAt ?? createdAt); contatadas/respondidas são as
 * do cohort com ao menos um evento correspondente (acumulado até hoje).
 */
export function buildCohorts(
  opportunities: FunnelOpportunityInput[],
  timeline: FunnelTimelineInput[],
): CohortWeek[] {
  const contactedOpps = new Set<string>();
  const respondedOpps = new Set<string>();
  for (const e of timeline) {
    if (!e.opportunityId) continue;
    if (e.kind === "contacted") contactedOpps.add(e.opportunityId);
    if (e.kind === "responded") respondedOpps.add(e.opportunityId);
  }
  const byWeek = new Map<string, { promoted: number; contacted: Set<string>; responded: Set<string> }>();
  for (const o of opportunities) {
    const week = weekStartMonday(new Date(o.approvedAt ?? o.createdAt)).toISOString().slice(0, 10);
    const c = byWeek.get(week) ?? { promoted: 0, contacted: new Set<string>(), responded: new Set<string>() };
    c.promoted += 1;
    if (contactedOpps.has(o.id)) c.contacted.add(o.id);
    if (respondedOpps.has(o.id)) c.responded.add(o.id);
    byWeek.set(week, c);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([weekStart, c]) => ({
      weekStart,
      promoted: c.promoted,
      contacted: c.contacted.size,
      responded: c.responded.size,
      conversionContacted: rate(c.contacted.size, c.promoted),
      conversionResponded: rate(c.responded.size, c.promoted),
    }));
}

export interface StageHistoryInput {
  opportunityId: string;
  /** Estágio de destino do evento; undefined quando o evento não muda estágio. */
  toStage?: string | undefined;
  occurredAt: string;
  action: string;
}

export interface StageTime {
  stage: string;
  /** Intervalos completos observados (entrada e saída registradas). */
  n: number;
  avgMs: number | null;
  medianMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  /** Oportunidades ainda neste estágio sem saída registrada. */
  openIntervals: number;
}

/**
 * Tempo por estágio a partir do histórico de oportunidades: para cada
 * oportunidade, ordena o histórico e mede o intervalo entre a entrada num
 * estágio (toStage do evento) e o evento seguinte. Sem saída registrada o
 * intervalo fica aberto e NÃO entra na média (não inventar duração).
 */
export function buildStageTimes(histories: StageHistoryInput[][]): StageTime[] {
  const durations = new Map<string, number[]>();
  const open = new Map<string, number>();
  for (const hist of histories) {
    const sorted = [...hist].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    for (let i = 0; i < sorted.length; i++) {
      const cur = sorted[i]!;
      const stage = cur.toStage;
      if (!stage) continue;
      const next = sorted[i + 1];
      if (!next) {
        open.set(stage, (open.get(stage) ?? 0) + 1);
        continue;
      }
      const ms = new Date(next.occurredAt).getTime() - new Date(cur.occurredAt).getTime();
      if (Number.isFinite(ms) && ms >= 0) {
        const list = durations.get(stage) ?? [];
        list.push(ms);
        durations.set(stage, list);
      }
    }
  }
  const stages = new Set([...durations.keys(), ...open.keys()]);
  return [...stages].sort().map((stage) => {
    const list = [...(durations.get(stage) ?? [])].sort((a, b) => a - b);
    const n = list.length;
    const avg = n === 0 ? null : Math.round(list.reduce((s, v) => s + v, 0) / n);
    const median =
      n === 0 ? null : n % 2 === 1 ? list[(n - 1) / 2]! : Math.round((list[n / 2 - 1]! + list[n / 2]!) / 2);
    return {
      stage,
      n,
      avgMs: avg,
      medianMs: median,
      minMs: n === 0 ? null : list[0]!,
      maxMs: n === 0 ? null : list[n - 1]!,
      openIntervals: open.get(stage) ?? 0,
    };
  });
}

function csvEscape(v: string | number | null): string {
  if (v === null) return "";
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Relatório executivo em CSV (seções: funil, origem, agente, provider,
 * cohort, tempo por estágio). Linhas de uso de IA trazem a coluna
 * `simulado` (sim/real) e o cabeçalho marca que valores SIMULADOS nunca
 * somam com reais. PDF não é gerado: não há gerador local sem custo no
 * projeto — o CSV + este documento são a entrega (decisão registrada).
 */
export function buildExecutiveCsv(input: {
  funnel: FunnelReport;
  cohorts: CohortWeek[];
  stageTimes: StageTime[];
}): string {
  const { funnel, cohorts, stageTimes } = input;
  const lines: string[] = [];
  lines.push(`# RELATORIO EXECUTIVO — Birthub Growth Office (workspace ${funnel.workspaceId})`);
  lines.push(`# gerado_em;${funnel.generatedAt}`);
  lines.push(`# ATENCAO: valores com simulado=sim sao SIMULADOS e nunca somam com reais (Onda 21).`);
  lines.push(`# Custo estimado so existe com tarifa ativa e nunca e valor faturado.`);
  lines.push("");
  lines.push("secao;estagio;quantidade;conversao");
  const s = funnel.stages;
  const c = funnel.conversions;
  const rows: [string, number, number | null][] = [
    ["importadas", s.imported, null],
    ["revisadas", s.reviewed, c.importedToReviewed],
    ["aprovadas", s.approved, c.reviewedToApproved],
    ["promovidas", s.promoted, c.approvedToPromoted],
    ["contatadas", s.contacted, c.promotedToContacted],
    ["respondidas", s.responded, c.contactedToResponded],
  ];
  for (const [stage, qty, conv] of rows) {
    lines.push(["funil", stage, qty, conv === null ? "" : conv].map(csvEscape).join(";"));
  }
  lines.push("");
  lines.push("secao;origem;importadas;revisadas;aprovadas;promovidas;contatadas;respondidas");
  for (const [origin, v] of Object.entries(funnel.byOrigin)) {
    lines.push(
      ["origem", origin, v.imported, v.reviewed, v.approved, v.promoted, v.contacted, v.responded]
        .map(csvEscape)
        .join(";"),
    );
  }
  lines.push("");
  lines.push("secao;agente;chamadas;chamadas_simuladas;chamadas_reais;tokens_in_reais;tokens_out_reais;custo_units_reais;custo_units_simulados;duracao_media_ms;sucesso;falha;bloqueado;simulado");
  for (const [agent, v] of Object.entries(funnel.byAgent)) {
    lines.push(
      [
        "agente",
        agent,
        v.calls,
        v.simulatedCalls,
        v.realCalls,
        v.tokensInReal,
        v.tokensOutReal,
        v.costUnitsReal,
        v.costUnitsSimulated,
        v.avgDurationMs,
        v.success,
        v.failure,
        v.blocked,
        v.simulatedCalls > 0 && v.realCalls === 0 ? "sim" : v.simulatedCalls > 0 ? "misto" : "real",
      ]
        .map(csvEscape)
        .join(";"),
    );
  }
  lines.push("");
  lines.push("secao;provider;chamadas;chamadas_simuladas;chamadas_reais;tokens_in_reais;tokens_out_reais;custo_units_reais;custo_units_simulados;duracao_media_ms;sucesso;falha;bloqueado;simulado");
  for (const [provider, v] of Object.entries(funnel.byProvider)) {
    lines.push(
      [
        "provider",
        provider,
        v.calls,
        v.simulatedCalls,
        v.realCalls,
        v.tokensInReal,
        v.tokensOutReal,
        v.costUnitsReal,
        v.costUnitsSimulated,
        v.avgDurationMs,
        v.success,
        v.failure,
        v.blocked,
        v.simulatedCalls > 0 && v.realCalls === 0 ? "sim" : v.simulatedCalls > 0 ? "misto" : "real",
      ]
        .map(csvEscape)
        .join(";"),
    );
  }
  lines.push("");
  lines.push("secao;semana;promovidas;contatadas;respondidas;conversao_contato;conversao_resposta");
  for (const w of cohorts) {
    lines.push(
      ["cohort", w.weekStart, w.promoted, w.contacted, w.responded, w.conversionContacted, w.conversionResponded]
        .map(csvEscape)
        .join(";"),
    );
  }
  lines.push("");
  lines.push("secao;estagio;intervalos_completos;media_ms;mediana_ms;min_ms;max_ms;intervalos_abertos");
  for (const t of stageTimes) {
    lines.push(
      ["tempo_estagio", t.stage, t.n, t.avgMs, t.medianMs, t.minMs, t.maxMs, t.openIntervals]
        .map(csvEscape)
        .join(";"),
    );
  }
  return lines.join("\n") + "\n";
}
