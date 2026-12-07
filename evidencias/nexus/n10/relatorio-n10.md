# N10 — Relatório (Worker contínuo — GAP CENTRAL B6)

Data: 2026-12-06. Coordenador NEXUS. Status: **8/8 tarefas concluídas**.

## O que foi entregue

- `packages/commercial/src/queue-port.ts` (novo): `MISSION_JOB_TYPES`
  (`demo-flow`, `opportunity-mission`, `scout-import`, `agent-task`, `noop`),
  `MissionQueuePort`, `validateMissionPayload` (400 antes de enfileirar;
  CSV ≤ 2MB; `opportunity-mission` exige opportunityId+requester; `agent-task`
  exige agentId válido + input objeto).
- `apps/worker/src/mission-jobs.ts` (novo): handlers reais payload-first —
  `demo-flow` (idempotência de domínio por correlationId), `opportunity-mission`
  (`runOpportunityMission` SEM diagnoseHook → diagnóstico determinístico
  **SIMULADO**, visível), `scout-import` (import + lote + upsert + audit),
  `agent-task` (via `aiGateway`, mock por padrão, `simulated` no resultado).
- `apps/worker/src/persistent-queue.ts`: `processedCount`/`failedCount`,
  `stats()`, heartbeat Redis (`bgo:worker:heartbeat`, TTL 30 s, intervalo 5 s),
  `readHeartbeat()`, `startHeartbeat`/`stopHeartbeat`, `close()` para o heartbeat.
- `apps/worker/src/index.ts` (reescrito): `resolveWorkerStores()`,
  `createWorker()` registra os handlers reais; entrypoint standalone usa
  `storeBackend`; exporta `queuePort`, `registerMissionHandlers`,
  `toMissionQueuePort`.
- `apps/api/src/app.ts`: `POST /api/missions/enqueue` (202, idempotencyKey
  default `${type}:${correlationId}`, audita `mission.enqueue`; **503 honesto**
  sem fila — `queueConfigured:false`; auditor → 403) e
  `GET /api/queue/status` (configured/backend/counts/heartbeat/heartbeatAgeSec/workerAlive).
- `apps/api/src/index.ts`: fiação da fila via import dinâmico de `@bgo/worker`
  quando `BGO_REDIS_URL` ou `BGO_REDIS_EMBEDDED=1`; produtor BullMQ (sem worker);
  shutdown fecha o produtor.

## Topologia Redis (documentada)

- O **WORKER é dono do Redis embutido** (`BGO_REDIS_EMBEDDED=1`); a API conecta
  via `BGO_REDIS_URL` (nunca dois embutidos — o segundo falha no bind 6387 e a
  API cai para 503 com aviso).
- Em modo memória (sem Redis), API e worker **NÃO compartilham estado**:
  missões enfileiradas só são processáveis com persistência compartilhada
  (documentado em `apps/worker/src/index.ts`).

## Testes

- `tests/nexus/nexus-n10.test.ts`: **7 passed, 0 failed**
  (`evidencias/nexus/n10/test-nexus-n09-n10-n11.log`):
  503 honesto sem fila; `demo-flow` via enqueue → `awaiting_approval`,
  idempotência, **restart do worker** (w2 processa o job pendente);
  `opportunity-mission` via enqueue (promote retorna 201; missão roda e
  gera draft + approval); `scout-import` via enqueue (2 empresas persistidas);
  `agent-task` via enqueue (mock, `simulated=true`); validação 400 de payload.
- Stalled/recovery: já provado por `tests/worker/persistent.test.ts`
  (9 provas, citado — não duplicado).
- Correções aplicadas aos testes durante a N10 (não são defeitos de produto):
  asserção de heartbeat por instância, `try/finally` para fechar worker/produtor/app
  mesmo em falha (vazamento de worker competia pela fila entre testes),
  promote espera 201 (não 200), CNPJs sintéticos válidos do `SAMPLE_SCOUT_CSV`.

## Bloqueios / limites honestos

- `opportunity-mission` usa diagnóstico determinístico SIMULADO — inferência
  real segue BLOQUEADA (B3/G172, N11).
- Sem Redis configurado, enqueue responde 503 (não finge enfileirar).
- Modo memória: fila local volátil, sem compartilhamento entre processos.

## Evidências

- `test-nexus-n09-n10-n11.log` (25/25 PASS, incluindo os 7 da N10).
