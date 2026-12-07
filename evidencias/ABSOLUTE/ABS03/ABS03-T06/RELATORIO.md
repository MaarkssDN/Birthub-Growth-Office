# ABS03-T06 — E2E: jornada completa (Ondas 19+20)

Data: 2026-12-06. Executor-coordenador ABS03.

## Objetivo

Jornada completa — oportunidade entra em cadência → follow-up agendado →
opt-out → rascunhos bloqueados → exportação → exclusão → auditoria
preservada. Teste E2E (vitest) + Playwright se aplicável à UI existente.

## Executado

`tests/e2e-mock/abs03-journey.test.ts` — **1/1 PASS** (BullMQ real via
redis-memory-server + API via inject + worker real com os mesmos stores):

1. Lead sintético + oportunidade vinculada (`onboard-opportunity`,
   `leadId` conferido na resposta).
2. Consentimento email + memória comercial + embedding do titular.
3. Cadência: enroll → draft → approve → schedule (vencimento imediato) →
   job vence no worker: timeline `followup_due`, cadência volta a `pending`.
4. Segundo ciclo agendado (futuro, job delayed ≥ 1) → **opt-out**: job
   cancelado (delayed = 0), cadência `suppressed`, consentimentos revogados.
5. Rascunho futuro → **409**.
6. Exportação: `{ opportunities: 1, opportunityMemory: 1, embeddings: 1,
   consents: 4, timeline: 10 }` (contagem conferida evento a evento).
7. Exclusão (owner): `{ opportunities: 1, memory: 1, embeddings: 1 }`;
   lead anonimizado; memória e embedding apagados.
8. Auditoria preservada: timeline contém `consent_granted`,
   `draft_created`, `draft_approved`, `followup_scheduled`, `followup_due`,
   `followup_blocked`, `opt-out`, `export`, `deletion`; audit contém
   `privacy.opt_out`, `privacy.export` e `privacy.deletion` (allowed).

## Playwright: não aplicável (decisão registrada)

Não existe UI de cadência/LGPD no web app (`apps/web`) nesta onda — os
fluxos são API-only. Não há página, botão ou formulário a automatizar, e
criar uma UI só para o teste estaria fora do escopo da onda. A jornada é
coberta de ponta a ponta pelo teste vitest acima (API + fila real). A UI do
operador (cadência/relatório/LGPD) fica como pendência para ondas futuras.

## Achado da jornada (corrigido)

O segundo ciclo da mesma cadência era deduplicado pela idempotência
(`cadence-followup:<cadenceId>`): o job do primeiro ciclo já havia
completado e a chave era reutilizada. Corrigido: chave por vencimento
(`cadence-followup:<cadenceId>:<nextFollowUpAt>`) e cancelamento pelo
`jobId` armazenado na cadência. O E2E prova os dois ciclos.

## Estado

**VALIDADA.**
