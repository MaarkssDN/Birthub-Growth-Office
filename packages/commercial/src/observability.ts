/**
 * Onda 27 parcial (ABS05-T06) — Escala e observabilidade.
 *
 * - Workers dedicados por fila: import | ia | outreach, com concorrência
 *   configurável (`WorkerPoolConfig`). Cada fila tem seu próprio contador e
 *   sua própria concorrência; o pool nunca mistura tipos de job.
 * - Tracing leve com correlationId: `withCorrelationId` propaga o id pelo
 *   job; `extractCorrelationId` o recupera em qualquer estágio. Sem
 *   OpenTelemetry (sem dependência nova, R$ 0) — o formato é compatível
 *   com o `correlationId` já usado em missões/dispatches.
 * - Dashboards (dados + endpoint, sem inventar métricas): `buildOpsDashboard`
 *   agrega contagens de fila, latência p50/p95 por fila, taxa de erro por
 *   provider e custo/dia — tudo derivado de amostras reais registradas via
 *   `OpsMetrics.record*`; sem amostras, os campos vêm como `null` (nunca 0
 *   fingido).
 * - Alertas: `evaluateAlerts` é pura e testável — orçamento 80%, provider
 *   down, fila travada, job stalled. O disparo em teste usa dados
 *   construídos, não produção.
 * - Runbook de incidente: docs/onda-27/RUNBOOK.md.
 */

export type DedicatedQueueName = "import" | "ia" | "outreach";

export interface WorkerPoolConfig {
  queues: Record<DedicatedQueueName, { concurrency: number }>;
}

export const DEFAULT_WORKER_POOL_CONFIG: WorkerPoolConfig = {
  queues: {
    import: { concurrency: 2 },
    ia: { concurrency: 4 },
    outreach: { concurrency: 1 },
  },
};

export function resolveWorkerPoolConfig(env: Record<string, string | undefined>): WorkerPoolConfig {
  const read = (key: string, fallback: number): number => {
    const v = Number(env[key]);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
  };
  return {
    queues: {
      import: { concurrency: read("BGO_WORKER_IMPORT_CONCURRENCY", 2) },
      ia: { concurrency: read("BGO_WORKER_IA_CONCURRENCY", 4) },
      outreach: { concurrency: read("BGO_WORKER_OUTREACH_CONCURRENCY", 1) },
    },
  };
}

export function validateWorkerPoolConfig(cfg: WorkerPoolConfig): string[] {
  const errors: string[] = [];
  for (const [name, q] of Object.entries(cfg.queues) as [DedicatedQueueName, { concurrency: number }][]) {
    if (!Number.isInteger(q.concurrency) || q.concurrency < 1 || q.concurrency > 32) {
      errors.push(`fila ${name}: concurrency deve ser inteiro entre 1 e 32 (recebido: ${q.concurrency})`);
    }
  }
  return errors;
}

export function withCorrelationId<T extends Record<string, unknown>>(payload: T, correlationId: string): T & { correlationId: string } {
  return { ...payload, correlationId };
}

export function extractCorrelationId(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const c = (payload as Record<string, unknown>).correlationId;
  return typeof c === "string" && c ? c : null;
}

export interface LatencySample {
  queue: DedicatedQueueName;
  durationMs: number;
  at: string;
}

export interface ProviderOutcome {
  provider: string;
  ok: boolean;
  at: string;
}

export interface CostSample {
  provider: string;
  costUnits: number;
  at: string;
}

export function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? null;
}

export class OpsMetrics {
  private latencies: LatencySample[] = [];
  private outcomes: ProviderOutcome[] = [];
  private costs: CostSample[] = [];

  recordLatency(queue: DedicatedQueueName, durationMs: number): void {
    this.latencies.push({ queue, durationMs, at: new Date().toISOString() });
  }

  recordProviderOutcome(provider: string, ok: boolean): void {
    this.outcomes.push({ provider, ok, at: new Date().toISOString() });
  }

  recordCost(provider: string, costUnits: number): void {
    this.costs.push({ provider, costUnits, at: new Date().toISOString() });
  }

  latencyStats(queue: DedicatedQueueName): { p50: number | null; p95: number | null; samples: number } {
    const values = this.latencies
      .filter((s) => s.queue === queue)
      .map((s) => s.durationMs)
      .sort((a, b) => a - b);
    return { p50: percentile(values, 50), p95: percentile(values, 95), samples: values.length };
  }

  errorRateByProvider(): Record<string, { total: number; errors: number; errorRate: number | null }> {
    const byProvider = new Map<string, { total: number; errors: number }>();
    for (const o of this.outcomes) {
      const acc = byProvider.get(o.provider) ?? { total: 0, errors: 0 };
      acc.total += 1;
      if (!o.ok) acc.errors += 1;
      byProvider.set(o.provider, acc);
    }
    const out: Record<string, { total: number; errors: number; errorRate: number | null }> = {};
    for (const [provider, acc] of byProvider) {
      out[provider] = { ...acc, errorRate: acc.total > 0 ? acc.errors / acc.total : null };
    }
    return out;
  }

  costToday(dayStartIso: string): { totalCostUnits: number; byProvider: Record<string, number> } {
    let total = 0;
    const byProvider: Record<string, number> = {};
    for (const c of this.costs) {
      if (c.at < dayStartIso) continue;
      total += c.costUnits;
      byProvider[c.provider] = (byProvider[c.provider] ?? 0) + c.costUnits;
    }
    return { totalCostUnits: total, byProvider };
  }
}

export interface QueueSnapshot {
  queue: DedicatedQueueName;
  waiting: number;
  active: number;
  failed: number;
  /** Idade (ms) do job esperando há mais tempo; null quando a fila está vazia. */
  oldestWaitingAgeMs: number | null;
  /** Idade (ms) do job ativo há mais tempo; null quando nenhum ativo. */
  oldestActiveAgeMs: number | null;
}

export interface OpsDashboard {
  generatedAt: string;
  queues: Record<DedicatedQueueName, QueueSnapshot & { latency: { p50: number | null; p95: number | null; samples: number } }>;
  errorRateByProvider: Record<string, { total: number; errors: number; errorRate: number | null }>;
  costToday: { totalCostUnits: number; byProvider: Record<string, number> };
}

export function buildOpsDashboard(input: {
  snapshots: QueueSnapshot[];
  metrics: OpsMetrics;
  dayStartIso: string;
}): OpsDashboard {
  const queues = {} as OpsDashboard["queues"];
  for (const snap of input.snapshots) {
    queues[snap.queue] = { ...snap, latency: input.metrics.latencyStats(snap.queue) };
  }
  return {
    generatedAt: new Date().toISOString(),
    queues,
    errorRateByProvider: input.metrics.errorRateByProvider(),
    costToday: input.metrics.costToday(input.dayStartIso),
  };
}

export type AlertKind = "budget_80" | "provider_down" | "queue_stuck" | "job_stalled";

export interface OpsAlert {
  kind: AlertKind;
  severity: "warning" | "critical";
  message: string;
  at: string;
  detail: Record<string, unknown>;
}

export interface AlertInputs {
  /** Uso do orçamento diário (0–1+); dispara ≥ 0,80. */
  budgetUsageRatio: number | null;
  dailyBudgetUnits: number | null;
  /** Taxa de erro por provider (0–1) + total de amostras. */
  providerErrorRates: Record<string, { errorRate: number | null; total: number }>;
  snapshots: QueueSnapshot[];
  /** Limiares. */
  queueStuckAgeMs?: number;
  jobStalledAgeMs?: number;
  /** Amostras mínimas para declarar provider down (evita falso positivo). */
  providerDownMinSamples?: number;
}

export function evaluateAlerts(input: AlertInputs): OpsAlert[] {
  const alerts: OpsAlert[] = [];
  const at = new Date().toISOString();
  const queueStuckAgeMs = input.queueStuckAgeMs ?? 10 * 60 * 1000;
  const jobStalledAgeMs = input.jobStalledAgeMs ?? 30 * 60 * 1000;
  const minSamples = input.providerDownMinSamples ?? 5;

  if (input.budgetUsageRatio !== null && input.budgetUsageRatio >= 0.8) {
    alerts.push({
      kind: "budget_80",
      severity: input.budgetUsageRatio >= 1 ? "critical" : "warning",
      message: `Orçamento diário em ${Math.round(input.budgetUsageRatio * 100)}% (${input.dailyBudgetUnits ?? "?"} units/dia)`,
      at,
      detail: { budgetUsageRatio: input.budgetUsageRatio, dailyBudgetUnits: input.dailyBudgetUnits },
    });
  }
  for (const [provider, stats] of Object.entries(input.providerErrorRates)) {
    if (stats.total >= minSamples && stats.errorRate !== null && stats.errorRate >= 0.5) {
      alerts.push({
        kind: "provider_down",
        severity: "critical",
        message: `Provider ${provider} com taxa de erro ${Math.round(stats.errorRate * 100)}% em ${stats.total} amostras`,
        at,
        detail: { provider, errorRate: stats.errorRate, total: stats.total },
      });
    }
  }
  for (const snap of input.snapshots) {
    if (snap.oldestWaitingAgeMs !== null && snap.oldestWaitingAgeMs > queueStuckAgeMs) {
      alerts.push({
        kind: "queue_stuck",
        severity: "warning",
        message: `Fila ${snap.queue} travada: job esperando há ${Math.round(snap.oldestWaitingAgeMs / 1000)}s (${snap.waiting} aguardando)`,
        at,
        detail: { queue: snap.queue, oldestWaitingAgeMs: snap.oldestWaitingAgeMs, waiting: snap.waiting },
      });
    }
    if (snap.oldestActiveAgeMs !== null && snap.oldestActiveAgeMs > jobStalledAgeMs) {
      alerts.push({
        kind: "job_stalled",
        severity: "critical",
        message: `Job stalled na fila ${snap.queue}: ativo há ${Math.round(snap.oldestActiveAgeMs / 1000)}s`,
        at,
        detail: { queue: snap.queue, oldestActiveAgeMs: snap.oldestActiveAgeMs },
      });
    }
  }
  return alerts;
}
