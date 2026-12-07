# ABS03-T02 — Supressão/opt-out e relatório de cadência (Onda 19)

Data: 2026-12-06. Executor-coordenador ABS03.

## Objetivo

Opt-out propagado para qualquer rascunho futuro (bloqueia até o rascunho) e
relatório de cadência por semana para o operador (endpoint + teste de
consistência com os dados).

## Implementado

- **`POST /api/leads/:id/opt-out`**: marca o lead `suppressed` +
  `suppressedAt`, revoga o consentimento nos 3 canais (email/whatsapp/phone,
  provenance `opt-out`), cancela jobs agendados e transiciona as cadências
  do titular para `suppressed`, registra timeline `opt-out` + audit
  `privacy.opt_out`. Retorna `{ lead, suppressedCadences }`.
- **Bloqueio de rascunho**: `POST /api/opportunities/:id/cadence/draft`
  retorna **409** quando o titular está suprimido ou a cadência está
  `suppressed`, registrando timeline `followup_blocked` + audit `denied`.
- **Gate de consentimento no agendamento**: `/cadence/schedule` exige
  consentimento vigente para email (`requireConsentForChannel`); sem ele,
  **409** + `followup_blocked`.
- **`GET /api/cadence/report?week=YYYY-MM-DD`**: `buildWeeklyCadenceReport`
  derivado das fontes (cadências + timeline): total, por estado, agendados
  e vencimentos da semana, suprimidos e `draftsBlockedByOptOut`.
- **`packages/commercial/src/cadence.ts`**: `buildWeeklyCadenceReport`
  (puro, testado contra contagem direta).

## Testes (números reais)

- `tests/unit/abs03-cadence.test.ts` — relatório semanal: contagens batem
  com a fonte; soma dos estados = total; `draftsBlockedByOptOut` conta só
  eventos da semana.
- `tests/api/abs03-api.test.ts`:
  - agendamento sem consentimento → **409** + `followup_blocked` na timeline;
  - opt-out → draft **409**, cadência `suppressed`, consentimentos revogados
    nos 3 canais, relatório semanal com `enrolled=1`, `byState.suppressed=1`,
    `draftsBlockedByOptOut=1`;
  - opt-out com cadência `scheduled` cancela o job BullMQ (delayed volta a
    0 — provado no E2E da T06).

## Estado

**VALIDADA.**
