# Onda 27 (parcial) — Escala e observabilidade — RELATÓRIO (ABS05-T06)

Data: 2026-12-06. Estado: **VALIDADA (parcial — dados + endpoint + alertas; sem worker dedicado em produção ainda)**.

## Critérios de aceite

| Critério | Estado | Evidência |
|---|---|---|
| Workers dedicados por fila (import, IA, outreach) com concorrência configurável | ✅ (config) | `resolveWorkerPoolConfig` (env `BGO_WORKER_{IMPORT,IA,OUTREACH}_CONCURRENCY`; padrão 2/4/1) + `validateWorkerPoolConfig` + `GET /api/ops/workers`. O pool dedicado em produção (3 consumidores BullMQ) fica para a ABS06, com a homologação do Redis persistente. |
| Tracing com correlationId | ✅ | `withCorrelationId` / `extractCorrelationId` (mesmo formato já usado em missões/dispatches) |
| Dashboards: fila, latência p50/p95, taxa de erro por provider, custo/dia | ✅ (dados + endpoint) | `OpsMetrics` + `buildOpsDashboard` + `GET /api/ops/dashboard`; sem amostras os campos são `null` (nunca 0 fingido) |
| Alertas: orçamento 80%, provider down, fila travada, job stalled | ✅ | `evaluateAlerts` (pura e testável) + `GET /api/ops/alerts` |
| Runbook de incidente | ✅ | `docs/onda-27/RUNBOOK.md` |

## Alertas — limiares

- Orçamento diário ≥ 80% → `warning`; ≥ 100% → `critical`.
- Provider down: taxa de erro ≥ 50% com ≥ 5 amostras → `critical` (menos amostras não dispara).
- Fila travada: job esperando > 10 min → `warning`. Job stalled: ativo > 30 min → `critical`.

## Testes

- `tests/unit/abs05-observability.test.ts` (9 testes: config, correlationId, p50/p95, erro por
  provider, custo/dia, dashboard, 4 alertas) + API (dashboard/alerts/workers).

## Limitações registradas

- O dashboard agrega a fila de missões (`bgo-jobs`) como fila `import`; `ia`/`outreach` ainda
  não têm filas BullMQ próprias — os consumidores dedicados entram com a ABS06 (persistência).
- Sem OpenTelemetry (sem dependência nova, R$ 0): tracing leve por `correlationId`.
