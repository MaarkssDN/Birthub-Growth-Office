# ABS04-T02 — Cohort, tempo por estágio e exportação (Onda 21) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi implementado

- `packages/commercial/src/analytics.ts`:
  - `buildCohorts(opportunities, timeline)` — cohort semanal de promoções:
    semana = segunda-feira UTC de `approvedAt ?? createdAt`; por semana,
    promovidas, contatadas e respondidas (acumulado até hoje) e conversões.
  - `buildStageTimes(histories)` — tempo por estágio a partir de
    `OpportunityHistory`: intervalo entre a entrada num estágio (`toStage`)
    e o evento seguinte; só intervalos completos entram na média/mediana
    (mín/máx); intervalos sem saída são `openIntervals` e NÃO entram na média.
  - `buildExecutiveCsv({ funnel, cohorts, stageTimes })` — relatório executivo
    em CSV com seções funil / origem / agente / provider / cohort / tempo por
    estágio; linhas de uso de IA com coluna `simulado` (sim/misto/real) e
    cabeçalho `# ATENCAO: valores SIMULADOS nunca somam com reais`.
- Rotas (autenticadas):
  - `GET /api/analytics/cohort`, `GET /api/analytics/stage-times`.
  - `GET /api/analytics/export?format=csv` — CSV com `Content-Disposition`
    attachment; se a reconciliação falhar, responde 500 com os mismatches em
    vez de exportar números errados; `format=pdf` → 400.
- **PDF NÃO produzido**: não há gerador de PDF local sem custo no projeto —
  conforme a tarefa, a entrega é CSV + documento (este relatório e
  `docs/onda-21/RELATORIO.md`). Nenhum PDF foi inventado.

## Testes (evidência)

- `tests/unit/abs04-analytics.test.ts` — cohort (2 semanas, conversões 1 e 0,5),
  tempo por estágio (média/mediana 3h, n=2, aberto=1, estágio sem intervalo
  com avg null), CSV (todas as seções, marca SIMULADO, números conferem).
- `tests/api/abs04-api.test.ts` — cohort 1 semana (2 promovidas / 2 contatadas /
  1 respondida); stage-times `approved_target` n=1, avgMs ≥ 0 (histórico real
  criado por promote + transition); export 200 com `funil;importadas;4;`,
  `origem;csv;2;2;2;2;2;1`, `agente;aegis;2;1;1;` e `cohort;`; pdf → 400.
- Vitest: `tests/api/abs04-api.test.ts` 52/52 (arquivo todo).
