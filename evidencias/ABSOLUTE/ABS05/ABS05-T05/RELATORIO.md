# ABS05-T05 — Rate limiting centralizado + identidade em tarefas enfileiradas — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi feito

### Rate limiting centralizado (`packages/commercial/src/central-rate-limit.ts`)

- **Política única** (`CENTRAL_RATE_LIMIT_POLICIES`): login 5/IP/5min, capture 10/IP/1h,
  ai-diagnose 20/ator/1h, ai-task 20/ator/1h, outreach-recipient 3/h, outreach-domain 20/h,
  mission-enqueue 60/ator/1h.
- **Correção de briefing**: a onda citava "60/h por agente"; o código real tinha 20/h por ator
  em `ai-task`/`ai-diagnose`. A política preserva os limites **reais** do código.
- O `RateLimiter` por instância da API foi substituído pelo `CentralRateLimiter` nas 4 rotas
  (login, capture, ai-diagnose, ai-task) + `mission-enqueue` (novo).
- Backend compartilhado: `RedisRateLimitBackend` (cliente RESP mínimo sobre `node:net`, INCR +
  PEXPIRE, sem nova dependência) em **127.0.0.1:6387**, prefixo `bgo:ratelimit:` — API e worker
  instanciam o mesmo backend. `apps/api/src/index.ts` fia o backend quando há `BGO_REDIS_URL`.
- Fallback honesto: se o Redis cair, degrada para memória e reporta `backend: "memory-fallback"`
  + o erro; `GET /api/ops/rate-limit` expõe política + backend + último erro.

### Identidade em jobs (`packages/commercial/src/job-identity.ts`)

- `envelopeJobIdentity`: carimba `__identity {userId, workspaceId, enqueuedAt}` na origem
  (API, a partir da sessão do ator — nunca do corpo). A rota `/api/missions/enqueue` carimba.
- `validateJobIdentity` (worker): rejeita `missing_identity`, `invalid_identity`,
  `forged_identity` (workspace diferente) e `stale_identity` (> 24h).
- Gate em `apps/worker/src/mission-jobs.ts` (`registerMissionHandlers`): o handler **nunca**
  roda sem identidade válida; a rejeição é auditada (`mission.job_rejected`, `denied`) e o
  job falha com o motivo explícito.
- `tests/worker/persistent.test.ts`: os 3 enqueues diretos de `demo-flow` passaram a carregar
  identidade (novo contrato); os demais testes da fila não usam handlers de missão.

## Testes

- `tests/unit/abs05-rate-limit-identity.test.ts` (9 testes): política, contadores por sujeito,
  **Redis real 6387 com duas instâncias compartilhando o contador** (API + worker: 3 + 1 = 4,
  4º bloqueado), envelope/origem, 4 motivos de rejeição e **falsificação no worker via
  LocalQueue** (forjado e sem identidade → `dead` com `lastError`; válido → `done` + missão
  criada; forjado/sem identidade → nenhuma missão).

## Commit

- `db03741` (T05) + `6ec71a5` (fiação API).
