# Onda 21 — Analytics comercial (ABS04)

Data: 2026-12-06. Executor: ABS04-coordenador. Estado: **VALIDADA**.

## Objetivo

O operador enxerga o funil inteiro, não só filas.

## Critérios de aceite (roadmap) e evidências

| Critério | Estado | Evidência |
|---|---|---|
| Dashboard de funil: importadas → revisadas → aprovadas → promovidas → contatadas → respondidas | VALIDADA | `GET /api/analytics/funnel`; `apps/web/src/onda21-views.tsx` (`AnalyticsView`, aba `#/analytics`); Playwright 18/18 |
| Métricas por origem (CSV, portal, manual), por agente, por provider de IA | VALIDADA | `byOrigin` (baldes csv/portal/manual/outra + `byFonte` crua), `byAgent`, `byProvider` no funil; testes unitários + API |
| Cohort semanal de promoções; tempo médio por estágio | VALIDADA | `GET /api/analytics/cohort`, `GET /api/analytics/stage-times`; `buildCohorts`, `buildStageTimes` |
| Exportação de relatório executivo (PDF/CSV) com marca SIMULADO onde aplicável | VALIDADA (CSV) | `GET /api/analytics/export?format=csv`; **PDF não produzido** — não há gerador local sem custo no projeto; CSV + documento são a entrega, sem inventar PDF |
| Números reconciliam com tabelas-fonte (teste de consistência) | VALIDADA | `reconcileFunnel` (segundo caminho independente) devolvido junto com o funil; teste unitário detecta número adulterado; `export` responde 500 se não reconciliar |
| Nenhuma métrica inventada; simulado nunca soma com real | VALIDADA | Tudo deriva das fontes; agregados de uso mantêm `simulado` e `real` separados (não existe campo combinado); custo estimado só com tarifa ativa, nunca como faturado |

## Definições (para não haver ambiguidade)

- Revisada = `reviewStatus != pending`; promovida = oportunidade criada.
- Contatada/respondida = chaves distintas (oportunidade ou lead) com ao menos
  um evento de timeline do tipo; contato duplicado não duplica.
- Cohort: semana = segunda-feira UTC de `approvedAt ?? createdAt`; contato/
  resposta acumulados até hoje.
- Tempo por estágio: só intervalos completos entram na média/mediana;
  intervalos abertos são contados à parte e não entram na média.

## Arquivos

- `packages/commercial/src/analytics.ts` (puro)
- `apps/api/src/app.ts` (rotas `/api/analytics/*`)
- `apps/web/src/onda21-views.tsx`, `apps/web/src/api.ts`, `apps/web/src/App.tsx`
- Testes: `tests/unit/abs04-analytics.test.ts` (8),
  `tests/api/abs04-api.test.ts` (analytics + export),
  `tests/e2e-mock/abs04-journey.test.ts` (1),
  `scripts/pw-abs04-journey.mjs` (18/18)
- Evidências: `evidencias/ABSOLUTE/ABS04/ABS04-T01/`, `ABS04-T02/`, `ABS04-T06/`

## Pendências / fora de escopo

- PDF do relatório executivo (sem gerador local sem custo).
- Séries temporais do funil (o funil é cumulativo sobre o estado atual).
- Enforcement de `allowedProviders` no gateway (Onda 29).
