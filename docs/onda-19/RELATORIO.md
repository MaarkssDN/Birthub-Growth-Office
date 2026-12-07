# Onda 19 — Cadência comercial supervisionada

Data: 2026-12-06 (ABSOLUTE ABS03). Estado: **implementada e validada localmente**
(não é GO — G4/G7 pendentes).

## Objetivo

O Pledge deixa de sugerir e passa a operar cadências com gate humano:
agendador de follow-ups (BullMQ delayed jobs) com política de janela/quiet
hours, estados por oportunidade, supressão/opt-out e relatório semanal.

## Critérios de aceite

| # | Critério | Estado | Evidência |
|---|---|---|---|
| 19.1 | Estados `pending → drafted → approved → scheduled`; transições inválidas recusadas | ✅ | `tests/unit/abs03-cadence.test.ts` (11 testes) |
| 19.2 | Nenhum draft sai sem `approved` (gate humano) | ✅ | `tests/api/abs03-api.test.ts` — schedule sem `approved` → 409 |
| 19.3 | Follow-ups só vencem fora do quiet hours (padrão 20h–08h America/Sao_Paulo, só dias úteis) e a janela é configurável por cadência | ✅ | `nextAllowedTime` testado (incl. virada de dia e fim de semana); `windowPolicy` no enroll |
| 19.4 | Jobs BullMQ sobrevivem a restart (persistente) | ✅ | `tests/queue/abs03-cadence-restart.test.ts` — produtor+consumidor fechados antes do vencimento; novo consumidor dispara o job |
| 19.5 | Opt-out bloqueia até o rascunho (409 + `followup_blocked`) e cancela jobs agendados | ✅ | `tests/api/abs03-api.test.ts` + E2E T06 |
| 19.6 | Consentimento vigente exigido antes de agendar e revalidado ao vencer | ✅ | schedule sem consentimento → 409; revogação antes do vencimento → `followup_blocked` + `suppressed` |
| 19.7 | Relatório semanal do operador com números reconciliados com as fontes | ✅ | `GET /api/cadence/report` + teste de consistência (soma dos estados = total) |
| 19.8 | Nenhum envio externo real (o job só marca o vencimento) | ✅ | por desenho: o handler registra `followup_due` e devolve a cadência a `pending`; o policy engine segue bloqueando `channel.send` |

## Componentes

- Domínio: `packages/commercial/src/cadence.ts` (estados, janela, relatório,
  `CadenceQueuePort`).
- Fila: `apps/worker/src/cadence-jobs.ts` (fila `bgo-cadence`, handler
  `cadence-followup`), `apps/worker/src/persistent-queue.ts` (nome de fila
  configurável), `createCadenceQueue` no entrypoint do worker.
- Persistência: tabela `Cadence` (+ `PrismaCadenceStore`); migration
  `20261206010000_abs03_cadence_lgpd`.
- API: `POST /api/opportunities/:id/cadence`, `/draft`, `/approve`,
  `/schedule`, `/cancel-schedule`, `POST /api/leads/:id/opt-out`,
  `GET /api/cadence/report`.

## Decisões

- **Idempotência por vencimento**: a chave do job é
  `cadence-followup:<cadenceId>:<nextFollowUpAt>` — o mesmo vencimento
  reagendado deduplica, um novo ciclo cria job novo (achado do E2E T06).
- **Cancelamento pelo `jobId`** armazenado na cadência (a chave é o jobId).
- **Janela padrão**: 20h–08h America/Sao_Paulo, só dias úteis; configurável
  por cadência via `windowPolicy` no enroll.
- **Sem envio no vencimento**: o job é um lembrete auditável; o disparo real
  continua bloqueado pelo policy engine (AGENTS.md regra 2).

## Pendências (não bloqueiam a onda)

- UI do operador para cadência/relatório (sem superfície no web app; fluxos
  API-only nesta onda).
- `createCadenceQueue` usa stores em memória quando o worker roda sem
  Postgres; com Postgres usa os stores Prisma (implementado no entrypoint).
