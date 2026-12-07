# Runbook de incidente — Onda 27 (ABS05-T06)

Data: 2026-12-06. Escopo: Birthub Growth Office local (loopback, dados sintéticos).

## 1. Como saber que há um incidente

- `GET /api/ops/alerts` lista alertas ativos (`budget_80`, `provider_down`, `queue_stuck`,
  `job_stalled`) com severidade e detalhe.
- `GET /api/ops/dashboard` mostra filas, latência p50/p95, erro por provider e custo/dia.
- `GET /api/ops/health` mostra uptime do worker (heartbeat ≤ 30 s = vivo).

## 2. Fila travada (`queue_stuck` — job esperando > 10 min)

1. Confirmar: `GET /api/queue/status` (counts + heartbeat).
2. Verificar o worker: `ps aux | grep -i worker` e os logs do processo.
3. Verificar o Redis: `scripts/infra-bgo-pg17.sh status` (PONG em 6387).
4. Se o worker caiu: reiniciar o worker no mesmo Redis — os jobs persistem no BullMQ
   (G31: reinício não perde jobs; provado em `tests/worker/persistent.test.ts`).
5. Se a fila segue travada, pausar a ingestão (`/api/missions/enqueue` passa a responder
   429 pelo rate-limit central) e escalar ao Marcelo.

## 3. Job stalled (`job_stalled` — ativo > 30 min)

1. Identificar o job (correlationId) no dashboard/auditoria.
2. O BullMQ detecta stalled e reexecuta (at-least-once, G32); não re-enfileirar à mão.
3. Se o mesmo job falha repetidamente, ele vai para a DLQ — investigar o `lastError`
   antes de qualquer reprocessamento manual.

## 4. Provider down (`provider_down` — erro ≥ 50% em ≥ 5 amostras)

1. Confirmar em `GET /api/ai/providers` e no custo/ledger.
2. O gateway usa fallback determinístico SIMULADO (honesto: `simulated: true` no resultado);
   inferência real continua bloqueada sem credencial (B3/G172).
3. Não trocar provider em produção sem decisão do Marcelo.

## 6. Filas dedicadas (ABS06-T02 — Onda 27 completa)

Roteamento BullMQ no Redis real 6387 (`apps/worker/src/dedicated-queues.ts`):

| Fila BullMQ | Tipos | Concorrência padrão (env) |
|---|---|---|
| `bgo-jobs` | demo-flow, opportunity-mission, noop | 2 (fixa) |
| `bgo-import` | scout-import | 2 (`BGO_WORKER_IMPORT_CONCURRENCY`) |
| `bgo-ia` | agent-task | 4 (`BGO_WORKER_IA_CONCURRENCY`) |
| `bgo-outreach` | outreach-dispatch (dry-run only) | 1 (`BGO_WORKER_OUTREACH_CONCURRENCY`) |
| `bgo-cadence` | follow-up de cadência (separada) | 2 |

- `GET /api/ops/dashboard` mostra contagens REAIS por fila (`import`/`ia`/`outreach`).
- `GET /api/ops/workers` mostra a concorrência efetiva e erros de validação (1..32).
- O heartbeat `bgo:worker:heartbeat` é agregado (soma das 4 filas), uma chave.
- Dry-runs de outreach do worker vivem na memória do processo do worker
  (`MemoryChannelsStore`); a API lista só os seus próprios (`GET
  /api/channels/dry-runs`). Visibilidade cross-processo exige um
  `PrismaChannelsStore` (backlog, não existe nesta onda).
- Diagnóstico por fila: `GET /api/queue/status` agrega as 4 filas; para uma
  fila específica, inspecionar as chaves `bull:bgo-<fila>:*` no Redis 6387.

## 7. Orçamento 80%+ (`budget_80`)

1. Confirmar em `GET /api/costs` e `GET /api/ops/alerts?budgetUsageRatio=...`.
2. Acima de 100% o ledger bloqueia novas inferências (`blocked`, costUnits 0).
3. Ajuste de orçamento é decisão do Marcelo (config por workspace, Onda 22).

## 6. Infra caída (Postgres 17.5 / Redis 6387)

1. `scripts/infra-bgo-pg17.sh status` — mostra PG 17.5 (5437) e Redis 7.4.0 (6387).
2. `scripts/infra-bgo-pg17.sh start` — sobe o que estiver parado (o script antigo
   `infra-bgo.sh` usa `pg_ctlcluster 16` e está obsoleto — não usar).
3. Incidente conhecido B-ABS04-01: o cluster PG 16 sumiu numa troca de VM; o atual é o
   17.5 (`/home/bgo/pg17`, `/home/bgo/bgo-pgdata`). Se o data dir sumir de novo, NÃO
   recriar por conta própria: registrar o incidente e avisar o Marcelo (os dados são
   sintéticos, mas a base de homologação precisa ser reconstruída com o seed).

## 7. O que NUNCA fazer num incidente

- Nunca ativar modo `live` de canais sem flag explícita + claim aprovada + aprovação
  humana nominal (nesta missão, o transporte nem existe — o código lança).
- Nunca apagar auditoria append-only nem purges (LGPD: purge preserva a trilha).
- Nunca rodar `push`/`deploy` nem editar fora da árvore de trabalho.
