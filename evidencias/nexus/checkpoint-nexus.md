# CHECKPOINT NEXUS — Birthub Growth Office (N09–N12)

Data: 2026-12-06. Coordenador NEXUS (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.

## Lock

- Original: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-main/` —
  **intocado, verificado ao fim do NEXUS**: 434/434 SHA-256 idênticos ao
  manifesto da G01 (`evidencias/genesis/g01/manifesto-original-sha256.txt`),
  re-conferido em 2026-12-06 (`evidencias/nexus/n12/original-434-check.log`).
  Nenhum arquivo do original foi apagado ou alterado (0 arquivos mais novos
  que o relatório N09).
- Cópia de trabalho: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`
- Arquivos alterados pelo NEXUS (fontes; fora evidências/scripts):
  `apps/web/src/styles.css` (@font-face + grids 320px),
  `apps/web/src/App.tsx` (hash routing, breadcrumbs, 404/401/403, prefs, O-02),
  `apps/web/src/api.ts` (401, AgentState),
  `apps/web/src/views.tsx` (O-03),
  `apps/web/src/onda14-views.tsx` (N09-T07),
  `apps/web/src/prefs.ts` (novo),
  `packages/ui/src/index.ts` (`blocked`, `providerVisualStateForStatus`),
  `packages/agents/src/policy.ts` (`isPolicyDenialReason`),
  `packages/ai/src/types.ts` + `packages/ai/src/router.ts` (rate-limit por agente),
  `packages/commercial/src/index.ts` + `packages/commercial/src/queue-port.ts` (novo),
  `apps/worker/src/index.ts` (reescrito; guarda `isWorkerEntrypoint` — D-N12-01),
  `apps/worker/src/persistent-queue.ts` (stats/heartbeat),
  `apps/worker/src/mission-jobs.ts` (novo),
  `apps/worker/package.json`, `apps/api/src/app.ts` (enqueue, queue/status,
  ops/host, ops/health, costs/alerts, O-02), `apps/api/src/index.ts` (fiação
  da fila), `apps/api/package.json`,
  `tests/nexus/nexus-n09.test.ts`, `tests/nexus/nexus-n10.test.ts`,
  `tests/nexus/nexus-n11.test.ts`, `tests/nexus/nexus-n12.test.ts` (novos).

## Gates finais (logs em `evidencias/nexus/n12/`)

| Gate | Resultado |
|---|---|
| typecheck | exit 0 (`typecheck-nexus.log`) |
| lint | exit 0, 0 errors, 100 linhas "warning" — idêntico ao baseline GENESIS/AURORA (`lint-nexus.log`) |
| testes (vitest, com `REDISMS_SYSTEM_BINARY`) | **209 passed, 0 failed, 0 skipped — 42 arquivos** (`test-nexus-full.log`); baseline 181/181 em 38 arquivos (`test-baseline.log`); +28 novos (N09 8, N10 7, N11 10, N12 3) |
| build | exit 0 (`build-nexus.log`) |
| E2E Playwright (Chromium headless) | **21/21 PASS** (`pw-nexus.log`); 8 screenshots em `n12/*.png` |
| Smoke do bundle de produção (worker + API, BullMQ) | 2/2 jobs completados, heartbeat estável pós-correção (`smoke2-resumo.log`) |

## Status por onda

- **N09 Consolidação AURORA + inventário de módulos — CONCLUÍDA (8/8).**
  Itens A01–A04 rebased: fontes woff2 ligadas ao CSS e verificadas via
  `document.fonts` (Sora/Inter/Plex Mono loaded); hash routing (`#/<tab>`,
  `#/pipeline/<id>`, âncoras do portal preservadas); breadcrumbs; 404/401/403;
  overflow 320px — reproduzido (dashboard scrollWidth 352, causa raiz
  `.grid.cols-2` com `minmax(340px, 1fr)`), corrigido em 8 grids com
  `minmax(min(Xpx, 100%), 1fr)`, verificado 7/7 a 320px; preferências
  persistidas (`bgo-prefs-v1`); cards de provedores com estados honestos
  (assistido/configurado/desconectado/bloqueado), handoff copiável/baixável,
  capacidades "não verificadas" até teste com sucesso; xAI "bloqueado" na UI.
  Inventário: `n09/inventario-modulos.md` — ondas 09–12 + 13–15 + roadmap
  16–30 confrontados com o código (81 rotas contadas); divergências
  D-N09-01..04 registradas. Tema claro segue **NÃO implementado** (decisão
  pendente do Marcelo).
- **N10 Worker contínuo (GAP CENTRAL B6) — CONCLUÍDA (8/8).**
  API enfileira de verdade (`POST /api/missions/enqueue`, 202; 503 honesto
  sem fila; 400 em payload inválido); worker processa os tipos reais
  (`demo-flow`, `opportunity-mission`, `scout-import`, `agent-task`, `noop`)
  via BullMQ/Redis persistente, com at-least-once (idempotência por jobId),
  recuperação de stalled (provada em `tests/worker/persistent.test.ts`) e
  persistência após restart (provada em `tests/nexus/nexus-n10.test.ts`,
  7/7). `opportunity-mission` usa diagnóstico determinístico **SIMULADO**
  (inferência real bloqueada, B3/G172). Topologia documentada: o WORKER é
  dono do Redis embutido; a API conecta via `BGO_REDIS_URL`; modo memória
  não compartilha estado entre processos.
- **N11 Integração real autorizada + monitoramento — CONCLUÍDA (8/8).**
  G172 **BLOQUEADO** com evidência (nenhuma chamada real; `simulated: true`;
  groq/gemini/openrouter/cloudflare `blocked_no_credential`; xAI
  `blocked_unauthorized_expense`; `activeProviderId: mock`;
  `/api/ops/health` declara o bloqueio). Hardening da onda 18 implementado:
  métricas de host (`GET /api/ops/host`, inclui probe Ollama com timeout 2 s),
  rate-limit por agente (default 60/hora, verificado antes do limite global),
  alertas de orçamento proativos (`GET /api/costs/alerts`: warning ≥80%,
  critical ≥100%), saúde da API/worker (`GET /api/ops/health`, heartbeat com
  TTL 30 s, `alive: null` sem fila — nunca "vivo" por suposição).
  Testes: 10/10 (`tests/nexus/nexus-n11.test.ts`).
- **N12 E2E e gates NEXUS — CONCLUÍDA (8/8).**
  Jornada CSV sintético → qualificação → rascunho → aprovação humana → fila
  de revisão: 21/21 PASS no navegador (`pw-nexus.mjs`, duas execuções — a
  segunda prova idempotência). O-02 e O-03 verificados no navegador (ver
  § Defeitos). Gates finais verdes (tabela acima). Smoke do bundle de
  produção com a fila: validado antes e depois da correção D-N12-01.

## Defeitos encontrados e corrigidos (resumo)

| # | Defeito | Onda |
|---|---|---|
| D-N09-01 | Dashboard com overflow horizontal a 320px (scrollWidth 352; `.grid.cols-2` com `minmax(340px, 1fr)` + outros 7 grids com mínimo fixo) | N09 |
| D-N09-02 | O-02: Beacon exibido como "erro" no dashboard após fluxos demo (fail por negação de política apresentado como erro de produto) — corrigido na apresentação (`deriveVisualState` → "blocked" + badge "bloqueio esperado"); o fluxo segue negando `channel.send` (exigido por `flow.test.ts`) | N09 |
| D-N09-03 | O-03: copy do portal público com alegações não auditadas ("100% Auditabilidade e LGPD", "privacidade absoluta", "conformidade estrita" etc.) — reescrito com "(em validação)" onde cabível | N09 |
| D-N10-01 | (testes) worker vazando entre testes N10 competia pela fila `bgo-jobs` e consumia jobs do teste seguinte com stores errados — corrigido com `try/finally` nos testes; asserção de heartbeat por instância; promote espera 201 (não 200); CNPJs sintéticos válidos | N10 |
| D-N12-01 | **Entrypoint do worker disparava dentro da API**: o guarda `endsWith("index.cjs")` casava o bundle da API, então o import dinâmico de `@bgo/worker` bootava um segundo consumidor BullMQ no processo da API (stores de memória próprios, resultados invisíveis) e disputava o heartbeat (`processed`/`uptimeSec` alternavam). Corrigido com `isWorkerEntrypoint()` (caminho do worker) + teste de regressão (3 testes). Verificado no smoke2: API com 0 linhas `[bgo-worker]`, heartbeat estável | N12 |

## Bloqueios (com evidência; nada simulado)

- **B1 (herdado):** `prisma migrate deploy/validate` bloqueado neste VM (P1001) — sem alteração.
- **B2 (herdado):** Windows real não homologado — sem alteração.
- **B3/G172:** inferência real bloqueada por credencial — **re-confirmado na
  N11** com evidência (`tests/nexus/nexus-n11.test.ts` + `/api/ops/health`
  declarando `g172: BLOQUEADO`). Nenhuma chamada real foi feita.
- **B4 (herdado):** sem Docker/auditor independente/credenciais externas —
  sem alteração. **G4/G7 seguem pendentes** (auditor independente e aprovação
  humana do Marcelo).
- **B5 (herdado):** sem CI — sem alteração.
- **B6 (GAP CENTRAL): FECHADO na N10** — API enfileira e worker processa os
  tipos reais via BullMQ; provas: `tests/nexus/nexus-n10.test.ts` (7/7,
  incluindo restart) + smoke do bundle (`smoke2-resumo.log`). Restrição
  documentada: sem Redis configurado, enqueue responde 503; modo memória não
  compartilha estado entre processos.
- **Sem Windows real / sem Docker:** o que depender disso segue bloqueado
  (nada foi alegado como homologado).

## Incidentes de ambiente durante o NEXUS (registro)

- **I-N12-01 (runtime):** o runtime reiniciou no meio da rodada de gates
  (`proc_aa9a87478b24`, sem resultado confirmado). Efeito verificado antes de
  retomar: typecheck parcial (19 linhas, sem EXIT), lint/test/build
  intocados — a rodada foi refeita integralmente.
- **I-N12-02 (PATH):** após o restart, `pnpm` sumiu do PATH (binário não
  estava em `~/.local/share/pnpm/`, só o store). Recuperado com
  `npm install --global --prefix ~/.local pnpm@12.18.0` (versão pinada do
  `packageManager`). Nenhum arquivo do projeto foi alterado por isso.

## Riscos residuais para a ASCENSION

- **R-N12-01:** o bundle da API ignora SIGTERM para encerramento (o handler
  só fecha a fila; foi preciso SIGKILL no smoke test). O worker encerra
  graciosamente. Alinhar o shutdown da API (O-N12-01).
- **R-N12-02:** badge de status de aprovação exibe o valor bruto em inglês
  (`pending`) — cosmético; considerar traduzir.
- **R-N12-03:** modo memória: API e worker em processos separados NÃO
  compartilham estado — missões enfileiradas só são processáveis com
  persistência compartilhada (PGlite/Postgres + Redis). A topologia de
  produção local precisa documentar isso no guia de operação.
- **R-N12-04:** 49 controles sem nome acessível em scout/onda12/13/14
  (P-A07-01, herdado da AURORA) — não tocado pelo NEXUS.
- **R-N12-05:** tema claro pendente de decisão do Marcelo (A02-T04) — não
  implementado pelo NEXUS por decisão expressa.
- **R-N12-06:** números de testes nos docs das ondas 11/12 (110, 128) são
  snapshots históricos desatualizados; a suíte atual tem 209 testes em 42
  arquivos.

## Handoff para a ASCENSION

1. **G4/G7 pendentes:** auditor independente + aprovação humana do Marcelo —
   nada no NEXUS substitui isso.
2. **Fechado pelo NEXUS:** B6 (worker contínuo); itens A01–A04 abertos
   (fontes, hash routing, breadcrumbs, 401/403/404, overflow 320px,
   preferências, cards de provedores); O-02 e O-03; hardening da onda 18;
   inventário de módulos (ondas 09–12 + roadmap 16–30).
3. **Próximos alvos (do inventário):** Onda 16 (`agentTask` dentro de steps
   de missão), Onda 17 (embeddings), Onda 19 (agendador de cadência),
   Onda 20 (direitos do titular LGPD), Onda 21 (analytics de funil, parcial),
   Onda 22 (multi-workspace/RBAC granular, parcial) — todos PLANEJADO/PARCIAL.
4. **Operação local:** topology Redis documentada em `n10/relatorio-n10.md`
   (worker dono do embutido 6387; API via `BGO_REDIS_URL`); smoke test
   reutilizável a partir de `n12/smoke2-*.log`.
5. **Scripts reutilizáveis:** `evidencias/nexus/n09/probe-320-plain.mjs`
   (overflow 320px), `evidencias/nexus/n12/pw-nexus.mjs` (E2E 21 checagens).
   Senha de teste só via env (`BGO_TEST_PASSWORD` / `BGO_SEED_OWNER_PASSWORD`),
   nunca em arquivo ou log.

## Evidências

- `evidencias/nexus/n09/` — `relatorio-n09.md`, `inventario-modulos.md`,
  `probe-320*.mjs`, `probe-320*.log`, `*-320.png` (screenshots 320px).
- `evidencias/nexus/n10/` — `relatorio-n10.md`,
  `test-nexus-n09-n10-n11.log` (25/25 PASS).
- `evidencias/nexus/n11/` — `relatorio-n11.md`,
  `test-nexus-n09-n10-n11.log` (25/25 PASS).
- `evidencias/nexus/n12/` — `relatorio-n12.md`, `pw-nexus.mjs`,
  `pw-nexus.log` (21/21), `n12-*.png`, `test-baseline.log` (181),
  `test-nexus-full.log` (209), `typecheck-nexus.log`, `lint-nexus.log`,
  `build-nexus.log`, `build-worker-fix.log`, `build-api-fix.log`,
  `smoke-worker.log`, `smoke-api.log`, `smoke2-worker.log`,
  `smoke2-api.log`, `smoke2-resumo.log`, `original-434-check.log`.
- Testes: `tests/nexus/nexus-n09.test.ts` (8),
  `tests/nexus/nexus-n10.test.ts` (7), `tests/nexus/nexus-n11.test.ts` (10),
  `tests/nexus/nexus-n12.test.ts` (3).
