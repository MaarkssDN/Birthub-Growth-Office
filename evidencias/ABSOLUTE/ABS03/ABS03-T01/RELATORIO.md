# ABS03-T01 — Agendador de follow-ups (Onda 19)

Data: 2026-12-06. Executor-coordenador ABS03 (única frente de edição).

## Objetivo

Agendador de follow-ups com BullMQ delayed jobs, política de janela/quiet
hours, estados de cadência por oportunidade (`pending → drafted → approved
→ scheduled`) e prova de que os jobs sobrevivem a restart. Nenhum draft sai
sem `approved`.

## Implementado

- **Migração** `prisma/migrations/20261206010000_abs03_cadence_lgpd/migration.sql`
  (tabelas `Cadence`, `TimelineEvent`, `ConsentRecord`, `RetentionPolicy`,
  `PurgeRecord`) + modelos no `prisma/schema.prisma`; Prisma Client
  regenerado offline (`pnpm db:generate:offline`, Prisma 6.19.3).
- **`packages/commercial/src/cadence.ts`**: máquina de estados com transições
  validadas (`assertCadenceTransition`), `CadenceWindowPolicy` (padrão
  20h–08h America/Sao_Paulo, só dias úteis), `isWithinQuietHours` e
  `nextAllowedTime` (puras, passo de 5 min, teto 7 dias), `MemoryCadenceStore`,
  `CadenceQueuePort` (chave de idempotência
  `cadence-followup:<cadenceId>:<nextFollowUpAt>` — o mesmo vencimento
  reagendado deduplica, um novo ciclo cria job novo) e
  `buildWeeklyCadenceReport`.
- **`apps/worker/src/cadence-jobs.ts`**: fila `bgo-cadence`,
  `registerCadenceHandlers` + `toCadenceQueuePort`. O handler de
  `cadence-followup` NÃO envia nada: ao vencer, revalida os gates (cadência
  ainda `scheduled`, titular não suprimido, consentimento vigente) e registra
  `followup_due` na timeline, devolvendo a cadência a `pending`; se um gate
  falha, registra `followup_blocked` e a cadência vai para `suppressed`.
- **`apps/worker/src/persistent-queue.ts`**: `PersistentQueue` aceita
  `queueName` opcional (padrão `bgo-jobs`; DLQ deriva do nome).
- **`apps/worker/src/index.ts`**: `createCadenceQueue` + fiação no entrypoint
  (URL do Redis resolvida uma vez e compartilhada; com Postgres o handler usa
  os stores Prisma, para que um restart não perca o estado revalidado).
- **API**: `POST /api/opportunities/:id/cadence` (com `windowPolicy`
  opcional), `/draft`, `/approve`, `/schedule` (calcula o vencimento com
  `nextAllowedTime`, exige `approved` + consentimento vigente, 503 honesto
  sem Redis), `/cancel-schedule`; fiação do produtor em
  `apps/api/src/index.ts`.
- **Correção de gap pré-existente** (necessária à LGPD): `promoteCompany` /
  `onboardVoluntaryLead` não vinculavam a oportunidade ao lead de origem.
  `PromoteCompanyInput` ganhou `leadId?` (memória + Prisma) e o onboarding
  passa `leadId`. Sem isso, `opportunitiesOfLead` retornava vazio e os
  gates de opt-out/consentimento não alcançavam a cadência.

## Testes (números reais)

| Arquivo | Resultado |
|---|---|
| `tests/unit/abs03-cadence.test.ts` | **11/11 PASS** (estados, transições inválidas, idempotência do enroll, quiet hours, `nextAllowedTime`, relatório semanal) |
| `tests/queue/abs03-cadence-restart.test.ts` | **3/3 PASS** — prova de persistência BullMQ: job agendado com delay de 2 s, produtor+consumidor fechados ANTES do vencimento, novo consumidor no mesmo Redis dispara o job (`followup_due` + cadência → `pending`); job órfão ignorado; revogação de consentimento antes do vencimento bloqueia (`followup_blocked` + `suppressed`) |
| `tests/api/abs03-api.test.ts` (parte T01) | agendamento via API com `jobId` + `nextFollowUpAt` fora do quiet hours; vencimento real no worker via API |

## Achado corrigido durante a onda

A idempotência inicial usava a chave `cadence-followup:<cadenceId>`: após o
primeiro ciclo completar, o segundo agendamento da mesma cadência era
deduplicado (job "fantasma"). Corrigido com a chave por vencimento (ver
`CadenceQueuePort`) e cancelamento pelo `jobId` armazenado — provado pelo
E2E da T06 (dois ciclos da mesma cadência).

## Estado

**VALIDADA.**
