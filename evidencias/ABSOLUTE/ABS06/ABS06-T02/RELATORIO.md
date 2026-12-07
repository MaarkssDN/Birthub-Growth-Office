# ABS06-T02 — Homologação Redis real + filas dedicadas BullMQ

Data: 2026-12-06. Executor-coordenador ABS06 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Veredito

**VALIDADA** — filas dedicadas `bgo-import`, `bgo-ia` e `bgo-outreach`
criadas e ativas sobre o Redis **7.4.0 real** (127.0.0.1:6387), com workers
dedicados e concorrência configurável; persistência após restart do worker
provada com instâncias distintas de produtor/consumidor; rate limiting
centralizado e gate de identidade provados sobre o mesmo Redis. Fecha a
pendência da Onda 27 (dashboard mostrava zeros honestos em `ia`/`outreach`
e atribuía a `import` as contagens de todos os jobs).

## O que foi implementado

| Arquivo | Mudança |
|---|---|
| `apps/worker/src/dedicated-queues.ts` (novo) | `DedicatedQueueSet` (implementa `MissionQueuePort`): 4 filas BullMQ (`bgo-jobs`, `bgo-import`, `bgo-ia`, `bgo-outreach`), roteamento por tipo (`QUEUE_ROUTING`), `counts()` agregado, `countsByQueue()` por fila, heartbeat agregado (uma chave `bgo:worker:heartbeat`, soma das 4 filas), `startWorkers()` com concorrência por fila |
| `packages/commercial/src/queue-port.ts` | Novo tipo `outreach-dispatch` + validação de payload; `MissionQueuePort.countsByQueue?()` opcional; `QueueCountsByQueue` |
| `apps/worker/src/mission-jobs.ts` | Handler `outreach-dispatch` (dry-run via `SupervisedChannels`, `sent: false` sempre; bloqueios são desfecho, não falha); dep opcional `channels`; `registerMissionHandlers(queue, deps, types?)` registra subconjunto por fila |
| `apps/worker/src/persistent-queue.ts` | `writeHeartbeat(store, override?)` para o heartbeat agregado |
| `apps/worker/src/index.ts` | Entrypoint standalone usa `DedicatedQueueSet` + `startWorkers()` quando há Redis; `createWorker` (LocalQueue) preservado como fallback sem Redis e para os testes existentes |
| `apps/api/src/index.ts` | Produtor passa a ser `DedicatedQueueSet` (mesmo Redis do worker — estado compartilhado API↔worker) |
| `apps/api/src/app.ts` | `/api/ops/dashboard` usa contagens REAIS por fila via `countsByQueue()`; mensagem de erro de `/api/missions/enqueue` inclui `outreach-dispatch` |
| `docs/onda-27/RUNBOOK.md` | Seção 6: tabela das filas, envs de concorrência, diagnóstico por fila |
| `tests/worker/abs06-dedicated-queues.test.ts` (novo) | 7 testes (ver abaixo) |

## Roteamento e concorrência

| Fila BullMQ | Tipos | Concorrência padrão (env) |
|---|---|---|
| `bgo-jobs` | demo-flow, opportunity-mission, noop | 2 (fixa) |
| `bgo-import` | scout-import | 2 (`BGO_WORKER_IMPORT_CONCURRENCY`) |
| `bgo-ia` | agent-task | 4 (`BGO_WORKER_IA_CONCURRENCY`) |
| `bgo-outreach` | outreach-dispatch (dry-run only) | 1 (`BGO_WORKER_OUTREACH_CONCURRENCY`) |

A fila de cadência (`bgo-cadence`) continua separada (ABS03).

## Provas (Redis real 6387, sem modo memória entre processos)

Log bruto: `test-dedicated-queues.log` — **7/7 testes passaram**.

1. **Roteamento**: enfileirar os 6 tipos incrementa `waiting` SÓ da sua fila
   (mission +3, import +1, ia +1, outreach +1); drenagem posterior com
   consumidor real.
2. **Persistência após restart + estado compartilhado**: produtor (papel da
   API) enfileira scout-import + agent-task + outreach-dispatch SEM worker
   rodando (jobs `waiting` no Redis); produtor fechado; consumidor NOVO
   (outra instância, mesmo Redis) processa os 3 — lote importado com
   `imported: 2`, dry-run registrado (`status: dry_run_recorded`,
   `sent: false`), agent-task `ok=true simulated=true`.
3. **Gate de identidade nas filas dedicadas**: agent-task SEM envelope
   `__identity` falha e vai para a DLQ (`bgo-ia-dlq`); um job válido
   enfileirado depois completa normalmente.
4. **Rate limiting centralizado compartilhado**: duas instâncias
   `CentralRateLimiter` (API + worker) sobre o mesmo Redis — 3 checks da API
   + 1 do worker = `count: 4`, 4º bloqueado (limite 3/h por destinatário),
   `backend: redis`.
5. **Heartbeat agregado**: `bgo:worker:heartbeat` lido via
   `readHeartbeat()` com `backend: bullmq`.

## Limitação honesta registrada

Dry-runs de outreach processados pelo worker vivem na memória do processo
do worker (`MemoryChannelsStore`); a API lista só os seus próprios
(`GET /api/channels/dry-runs`). Não existe `PrismaChannelsStore` — a
visibilidade cross-processo dos dry-runs fica como backlog (ABS07+).
O processamento, o roteamento, a persistência e o gate de identidade NÃO
dependem disso e estão provados.

## Regressão

Suíte completa re-rodada após a T02 (`test-full-after-t02.log`): **412
passed / 0 failed / 39 skipped (451)** — os 39 skipped são as 7 suites
BullMQ que dependem de `redis-memory-server` e falharam no hook
`beforeAll` (timeout 60 s) **porque a variável `REDISMS_SYSTEM_BINARY`
não estava exportada nesta shell** (o README exige o binário local; o
`redis-memory-server` tentou baixar o Redis e travou no proxy — bloqueio
conhecido B-ABS02-03, não regressão da T02: nenhum desses arquivos foi
tocado por esta onda).

Re-rodados isolados COM `REDISMS_SYSTEM_BINARY=$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server`
(`test-failing-isolated-redisms.log`): **39/39 passaram** (abs03-api 9/9,
abs03-journey 1/1, nexus-n10 7/7, nexus-n11 10/10, abs03-cadence-restart
3/3, bullmq 5/5, persistent 4/4). **Efetivo da onda: 451/451, 0 falha,
0 skip.** Lição registrada: a suíte completa SÓ roda com
`REDISMS_SYSTEM_BINARY` exportado (o script de gates da T06 exporta).
