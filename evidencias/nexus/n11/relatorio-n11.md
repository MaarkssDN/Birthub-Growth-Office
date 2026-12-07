# N11 — Relatório (Integração real autorizada + monitoramento)

Data: 2026-12-06. Coordenador NEXUS. Status: **8/8 tarefas concluídas**.

## G172 — BLOQUEADO (evidência, não alegação)

- Sem credencial externa autorizada, **nenhuma chamada real foi feita**.
  Evidência em `tests/nexus/nexus-n11.test.ts` (10/10 PASS):
  `AiGateway` em modo `simulated`, `realCallsEnabled:false`;
  groq/gemini/openrouter/cloudflare → `blocked_no_credential`;
  xAI → `blocked_unauthorized_expense`; `activeProviderId` = `mock`;
  `GET /api/ops/health` declara `g172: {status:"BLOQUEADO", reason:"sem
  credencial externa autorizada…"}`.
- `opportunity-mission` no worker segue com diagnóstico determinístico
  SIMULADO (rubrica `mock/deterministic-rubric-v1`).

## Hardening (roadmap onda 18) — implementado

- **Métricas de host** — `GET /api/ops/host` (auth): CPU cores/modelo/loadavg,
  memória total/livre/usada, processo RSS/heap, uptime, node, platform,
  Ollama `{reachable, latencyMs, models?, error?}` (probe com timeout 2 s,
  nunca trava a rota).
- **Rate-limit por agente** — `packages/ai/src/router.ts`: `agentCalls`
  (bucket por agente, janela 1h), `maxCallsPerAgentPerHour` (default 60 em
  `DEFAULT_LIMITS`); `complete()` verifica o limite por agente ANTES do
  limite global; bloqueado retorna `ok:false, simulated:true`,
  erro `rate limit por agente atingido: <id> (<limite>/hora)` e log
  `status:"blocked"`.
- **Alertas de orçamento proativos + budget cap** — `GET /api/costs/alerts`
  (auth): warning ≥80%, critical ≥100% do teto diário/mensal; sem teto →
  alerta `info` honesto; simulado nunca soma no orçamento real
  (`CostLedger.assertBudget` / `budget.blocked`).
- **Saúde da API/worker** — `GET /api/ops/health` (auth): api
  uptime/persistence/mode/simulated; queue configured/backend/counts/dlqDepth;
  worker heartbeat/heartbeatAgeSec/alive (`null` sem fila, `false` com
  heartbeat velho/ausente — nunca "vivo" por suposição); ai
  mode/activeProviderId/agentRateLimits; budget; g172 BLOQUEADO.

## Testes

- `tests/nexus/nexus-n11.test.ts`: **10 passed, 0 failed**
  (`evidencias/nexus/n11/test-nexus-n09-n10-n11.log`):
  G172 bloqueado; rate-limit por agente (limite 3: 3 ok, 4º bloqueado,
  beacon segue ok, `agentRateLimitStatus` used 3/limit 3); alertas (sem teto →
  info; 9/10 → warning 90%; 10/10 → critical + `budget.blocked:true`); host
  (cores, loadavg[3], memória, ollama booleano + latencyMs); health sem fila
  (worker.alive null); health com worker BullMQ (alive true, heartbeatAgeSec
  ≤30, dlqDepth 0); rotas `/api/ops/*` exigem auth (401 sem sessão).

## Arquivos alterados (cópia evoluída)

`packages/ai/src/types.ts` + `packages/ai/src/router.ts` (rate-limit por
agente), `apps/api/src/app.ts` (`/api/ops/host`, `/api/ops/health`,
`/api/costs/alerts`, `probeOllama`).

## Evidências

- `test-nexus-n09-n10-n11.log` (25/25 PASS, incluindo os 10 da N11).
