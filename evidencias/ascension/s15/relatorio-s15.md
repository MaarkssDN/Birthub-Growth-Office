# S15 — E2E final e regressão (ASCENSION)

Data: 2026-12-06. Coordenador ASCENSION (chat dedicado "Birthub Growth Office").
Árvore: `~/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/`.

## Tarefas (8/8)

| # | Tarefa | Status |
|---|--------|--------|
| S15-T01 | Gates completos: typecheck, lint, test, build (logs brutos) | Feita — todos exit 0 |
| S15-T02 | Regressão visual `pw-aurora.mjs` sobre a árvore final | **23/23 PASS** |
| S15-T03 | E2E `pw-nexus.mjs` sobre a árvore final | **21/21 PASS** |
| S15-T04 | Comparação com baselines (209/209, 23/23, 21/21) | Feita — sem regressão |
| S15-T05 | Correção da regressão de lint introduzida pela S13 | Feita — ver D-S15-01 |
| S15-T06 | Estado limpo entre as duas rodadas de navegador (O-N12-02) | Feita — API reiniciada |
| S15-T07 | Screenshots da rodada final | Feita — 12 PNGs em `s15/` |
| S15-T08 | Parada limpa dos servidores dev + portas livres | Feita |

## Gates finais (logs em `evidencias/ascension/s15/`)

| Gate | Resultado | Baseline NEXUS |
|---|---|---|
| typecheck | exit 0 (`typecheck.log`) | exit 0 |
| lint | exit 0, **0 errors, 100 linhas "warning"** (`lint.log`) | exit 0, 0 errors, 100 warnings |
| testes (vitest, com `REDISMS_SYSTEM_BINARY`) | **215 passed, 0 failed, 0 skipped — 43 arquivos** (`test.log`) | 209/209 — 42 arquivos |
| build | exit 0 (`build.log`) | exit 0 |
| Regressão visual Playwright | **23/23 PASS, 0 falhas** (`pw-aurora.log`) | 23/23 |
| E2E Playwright | **21/21 PASS, 0 falhas** (`pw-nexus.log`) | 21/21 |

Testes: 209 (NEXUS) + 6 novos da S13 (`tests/ascension/ascension-s13.test.ts`)
= **215/215**. Nenhum teste anterior quebrou.

## Defeito encontrado e corrigido

| # | Defeito | Ação |
|---|---------|------|
| D-S15-01 | **Regressão de lint introduzida pela minha correção S13 (O-N12-01):** `let apiApp` sem inicializador em `apps/api/src/index.ts:88` — ESLint `prefer-const` ("never reassigned", error) derrubou o `pnpm lint` (exit 1) na 1ª rodada de gates da S15. Causa: a única atribuição (`apiApp = app`) é tratada como inicialização, não reatribuição. | **CORRIGIDO:** `let apiApp … = undefined;` (inicializador explícito; a atribuição posterior passa a contar como reatribuição). Lint refeito: **exit 0, 0 errors, 100 warnings** — idêntico ao baseline NEXUS. O typecheck já estava exit 0 antes e depois. |

## Execução dos testes de navegador

- Stack: API dev `:4281` (memória, `BGO_PERSISTENCE=memory`) + Web dev
  `:4180` (`VITE_API_URL=http://127.0.0.1:4281`), loopback. Senha de teste
  gerada por execução, só via env (`BGO_TEST_PASSWORD` /
  `BGO_SEED_OWNER_PASSWORD`), apagada ao fim (`/tmp/bgo-s15-pass.txt` removido).
- Scripts COPIADOS para `s15/` (`pw-aurora-s15.mjs`, `pw-nexus-s15.mjs`) —
  os originais em `a08/` e `n12/` NÃO foram alterados nem sobrescritos;
  os screenshots desta rodada estão em `s15/*.png`.
- Ordem: `pw-aurora` primeiro; **API reiniciada** para estado limpo
  (O-N12-02: modo memória exige restart para estado limpo); depois `pw-nexus`.
  Cada script fez 1 login (rate limit 5/IP/5 min respeitado; o restart
  também zera o limiter em memória).
- `pw-aurora` 23/23: portal, modal (abre/Escape/foco), login+dashboard,
  6 cards de agentes, fluxo demo → aprovação pendente, `.btn.danger`,
  WebGL 480px, HUD, fallback sem WebGL, reduced-motion, mobile 390 sem overflow.
- `pw-nexus` 21/21: O-03 (portal sem alegações), login, hash routing/404,
  O-02 (Beacon "bloqueado pela política" + "bloqueio esperado"), CSV sintético
  (3 empresas) → qualificação → oportunidade → rascunho Beacon → fila de
  revisão → aprovação humana, provedores (xAI bloqueado, mock assistido,
  capacidades "não verificadas"), dashboard 390 sem overflow, sem
  pageerror/console error e sem erro HTTP inesperado. Os dois 401 de
  `/api/auth/me` pré-login são esperados (o próprio script os correlaciona).

## Observações de operação (não-defeitos)

- O-S15-01: `pkill -f` com padrão presente na própria linha de comando do
  shell mata o shell que executa o comando — na S15 o `pkill` da API
  derrubou o meu shell de execução (a API morreu como pretendido; a web
  sobreviveu). A parada posterior usou `fuser -k <porta>/tcp` (preciso,
  sem casar com a linha de comando). O wrapper `sh` do `tsx watch`
  sobreviveu ao `fuser` e precisou de SIGKILL direto no PID — registrado
  para futuras paradas de servidores dev.
- O-S15-02: processos de OUTRO projeto (`Birthub-Social-ABSOLUTE-work`,
  vitest) estavam rodando neste VM durante a S15 — não tocados.

## Arquivos alterados pela S15 (fontes; fora evidências)

- `apps/api/src/index.ts` (inicializador `= undefined` — D-S15-01)

## Evidências

- `evidencias/ascension/s15/typecheck.log`, `lint.log`, `test.log`, `build.log`
- `evidencias/ascension/s15/pw-aurora.log` (23/23), `pw-aurora-s15.mjs`
- `evidencias/ascension/s15/pw-nexus.log` (21/21), `pw-nexus-s15.mjs`
- `evidencias/ascension/s15/*.png` (12 screenshots: 5 aurora + 7 nexus)
- `evidencias/ascension/s15/dev-api.log`, `dev-api-2.log`, `dev-web.log`
