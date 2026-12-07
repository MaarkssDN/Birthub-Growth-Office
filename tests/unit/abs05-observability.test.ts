import { describe, expect, it } from "vitest";
import {
  OpsMetrics,
  buildOpsDashboard,
  evaluateAlerts,
  resolveWorkerPoolConfig,
  validateWorkerPoolConfig,
  withCorrelationId,
  extractCorrelationId,
  percentile,
} from "@bgo/commercial";

/** ABS05-T06 — Onda 27 (parcial): escala e observabilidade. */

describe("ABS05-T06 — workers dedicados por fila", () => {
  it("config padrão: import 2, IA 4, outreach 1; env sobrescreve; inválido é erro", () => {
    const def = resolveWorkerPoolConfig({});
    expect(def.queues).toEqual({ import: { concurrency: 2 }, ia: { concurrency: 4 }, outreach: { concurrency: 1 } });
    expect(validateWorkerPoolConfig(def)).toEqual([]);
    const custom = resolveWorkerPoolConfig({ BGO_WORKER_IMPORT_CONCURRENCY: "5", BGO_WORKER_OUTREACH_CONCURRENCY: "2" });
    expect(custom.queues.import.concurrency).toBe(5);
    expect(custom.queues.outreach.concurrency).toBe(2);
    expect(custom.queues.ia.concurrency).toBe(4);
    expect(validateWorkerPoolConfig({ queues: { import: { concurrency: 0 }, ia: { concurrency: 4 }, outreach: { concurrency: 1 } } })).toHaveLength(1);
    expect(validateWorkerPoolConfig({ queues: { import: { concurrency: 33 }, ia: { concurrency: 4 }, outreach: { concurrency: 1 } } })).toHaveLength(1);
  });

  it("correlationId propaga pelo payload e é extraível em qualquer estágio", () => {
    const payload = withCorrelationId({ type: "demo-flow" }, "corr-123");
    expect(payload.correlationId).toBe("corr-123");
    expect(extractCorrelationId(payload)).toBe("corr-123");
    expect(extractCorrelationId({})).toBeNull();
    expect(extractCorrelationId(null)).toBeNull();
  });
});

describe("ABS05-T06 — métricas e dashboard (só dados reais; sem amostra = null)", () => {
  it("p50/p95 de latência por fila; sem amostras, null (nunca 0 fingido)", () => {
    const m = new OpsMetrics();
    expect(m.latencyStats("import")).toEqual({ p50: null, p95: null, samples: 0 });
    for (const d of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) m.recordLatency("import", d);
    const s = m.latencyStats("import");
    expect(s.samples).toBe(10);
    expect(s.p50).toBe(50);
    expect(s.p95).toBe(100);
    expect(percentile([], 50)).toBeNull();
  });

  it("taxa de erro por provider e custo/dia derivam das amostras", () => {
    const m = new OpsMetrics();
    m.recordProviderOutcome("mock", true);
    m.recordProviderOutcome("mock", false);
    m.recordProviderOutcome("mock", false);
    m.recordProviderOutcome("ollama", true);
    const rates = m.errorRateByProvider();
    expect(rates["mock"]?.errorRate).toBeCloseTo(2 / 3);
    expect(rates["ollama"]?.errorRate).toBe(0);
    m.recordCost("mock", 10);
    m.recordCost("ollama", 5);
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    expect(m.costToday(dayStart.toISOString())).toEqual({ totalCostUnits: 15, byProvider: { mock: 10, ollama: 5 } });
  });

  it("dashboard agrega filas + latência + erro + custo", () => {
    const m = new OpsMetrics();
    m.recordLatency("ia", 120);
    m.recordLatency("ia", 240);
    const dash = buildOpsDashboard({
      snapshots: [
        { queue: "import", waiting: 2, active: 1, failed: 0, oldestWaitingAgeMs: 5000, oldestActiveAgeMs: null },
        { queue: "ia", waiting: 0, active: 1, failed: 1, oldestWaitingAgeMs: null, oldestActiveAgeMs: 1000 },
        { queue: "outreach", waiting: 0, active: 0, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: null },
      ],
      metrics: m,
      dayStartIso: new Date().toISOString(),
    });
    expect(dash.queues["import"].waiting).toBe(2);
    expect(dash.queues["ia"].latency.samples).toBe(2);
    expect(dash.queues["ia"].latency.p50).toBe(120);
    expect(dash.queues["outreach"].latency.p50).toBeNull();
    expect(dash.generatedAt).toBeTruthy();
  });
});

describe("ABS05-T06 — alertas disparam em teste (dados construídos)", () => {
  const baseSnapshots = [
    { queue: "import" as const, waiting: 0, active: 0, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: null },
    { queue: "ia" as const, waiting: 0, active: 0, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: null },
    { queue: "outreach" as const, waiting: 0, active: 0, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: null },
  ];

  it("sem sinais, nenhum alerta", () => {
    expect(evaluateAlerts({ budgetUsageRatio: 0.1, dailyBudgetUnits: 1000, providerErrorRates: {}, snapshots: baseSnapshots })).toEqual([]);
  });

  it("orçamento 80% dispara warning; 100% dispara critical", () => {
    const at80 = evaluateAlerts({ budgetUsageRatio: 0.8, dailyBudgetUnits: 1000, providerErrorRates: {}, snapshots: baseSnapshots });
    expect(at80.map((a) => a.kind)).toEqual(["budget_80"]);
    expect(at80[0]?.severity).toBe("warning");
    const at100 = evaluateAlerts({ budgetUsageRatio: 1.0, dailyBudgetUnits: 1000, providerErrorRates: {}, snapshots: baseSnapshots });
    expect(at100[0]?.severity).toBe("critical");
  });

  it("provider down: erro ≥50% com amostras suficientes dispara critical", () => {
    const alerts = evaluateAlerts({
      budgetUsageRatio: null, dailyBudgetUnits: null,
      providerErrorRates: { ollama: { errorRate: 1, total: 6 }, mock: { errorRate: 0, total: 10 } },
      snapshots: baseSnapshots,
    });
    expect(alerts.map((a) => a.kind)).toEqual(["provider_down"]);
    expect(alerts[0]?.detail).toMatchObject({ provider: "ollama" });
    // Poucas amostras não disparam (evita falso positivo).
    const few = evaluateAlerts({
      budgetUsageRatio: null, dailyBudgetUnits: null,
      providerErrorRates: { ollama: { errorRate: 1, total: 2 } },
      snapshots: baseSnapshots,
    });
    expect(few).toEqual([]);
  });

  it("fila travada e job stalled disparam por idade do job", () => {
    const stuck = evaluateAlerts({
      budgetUsageRatio: null, dailyBudgetUnits: null, providerErrorRates: {},
      snapshots: [{ queue: "import", waiting: 5, active: 0, failed: 0, oldestWaitingAgeMs: 11 * 60 * 1000, oldestActiveAgeMs: null }],
    });
    expect(stuck.map((a) => a.kind)).toEqual(["queue_stuck"]);
    const stalled = evaluateAlerts({
      budgetUsageRatio: null, dailyBudgetUnits: null, providerErrorRates: {},
      snapshots: [{ queue: "ia", waiting: 0, active: 1, failed: 0, oldestWaitingAgeMs: null, oldestActiveAgeMs: 31 * 60 * 1000 }],
    });
    expect(stalled.map((a) => a.kind)).toEqual(["job_stalled"]);
    expect(stalled[0]?.severity).toBe("critical");
  });
});
