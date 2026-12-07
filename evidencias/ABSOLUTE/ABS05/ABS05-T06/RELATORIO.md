# ABS05-T06 — Onda 27 (parcial): escala e observabilidade — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA (parcial)**.

## O que foi feito

- `packages/commercial/src/observability.ts`:
  - Workers dedicados por fila (`import`/`ia`/`outreach`) com concorrência configurável:
    `resolveWorkerPoolConfig` (env `BGO_WORKER_{IMPORT,IA,OUTREACH}_CONCURRENCY`; padrão 2/4/1)
    + `validateWorkerPoolConfig` (1–32).
  - Tracing leve com `correlationId` (`withCorrelationId`/`extractCorrelationId`).
  - `OpsMetrics`: latência p50/p95 por fila, taxa de erro por provider, custo/dia — derivados
    de amostras reais; sem amostras, `null` (nunca 0 fingido).
  - `buildOpsDashboard` + `GET /api/ops/dashboard`; `GET /api/ops/workers`.
  - `evaluateAlerts` (pura e testável) + `GET /api/ops/alerts`: orçamento 80% (warning) /
    100% (critical), provider down (erro ≥ 50% com ≥ 5 amostras), fila travada (espera > 10 min),
    job stalled (ativo > 30 min).
- `docs/onda-27/RUNBOOK.md`: runbook de incidente (fila travada, job stalled, provider down,
  orçamento, infra PG/Redis, o que nunca fazer).
- Infra: `scripts/infra-bgo-pg17.sh` (novo script vigente; o `infra-bgo.sh` da ABS01 usava
  `pg_ctlcluster 16` e está obsoleto — preservado como evidência histórica). Verificado:
  PG 17.5 em 127.0.0.1:5437 + Redis 7.4.0 em 127.0.0.1:6387 (PONG). **Incidente B-ABS04-01
  registrado: troca de versão 16.15 → 17.5** (cluster PG 16 sumiu na troca de VM).

## Limitações (parcial — vão para a ABS06)

- O dashboard agrega a fila de missões (`bgo-jobs`) como fila `import`; `ia`/`outreach` ainda
  não têm filas BullMQ próprias — os 3 consumidores dedicados entram com a homologação do
  Redis persistente (ABS06).
- Sem OpenTelemetry (sem dependência nova, R$ 0): tracing leve por `correlationId`.

## Testes

- `tests/unit/abs05-observability.test.ts` (9 testes) + API (dashboard/alerts/workers).
- Detalhe em `docs/onda-27/RELATORIO.md` + `docs/onda-27/RUNBOOK.md`.

## Commit

- `44541ed` (T06) + `6ec71a5` (fiação API + infra script).
