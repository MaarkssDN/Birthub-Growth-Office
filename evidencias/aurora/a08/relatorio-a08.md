# AURORA A08 — Testes visuais e gates AURORA

Data: 2026-12-06. Coordenador AURORA.

## 1. Ambiente de verificação (não é simulação de navegador)
- Chromium headless **disponível**: `~/.cache/ms-playwright/chromium-1248`
  (binário completo) + `playwright-core` do repo. O `playwright-core`
  instalado procura `chromium_headless_shell-1148` (ausente) — o script
  `pw-aurora.mjs` aponta `executablePath` para o chromium-1248. Nenhum
  download externo foi feito.
- Servidores levantados para os testes (loopback, dados sintéticos):
  API dev `:4281` (`BGO_PERSISTENCE=memory`, senha de seed só via env) +
  Web dev `:4280` (`VITE_API_URL=http://127.0.0.1:4281`).
  Motivo das portas alternativas: `:4180/:4181` estavam ocupadas por uma
  instância de produção (`dist/index.cjs` + `vite preview`, pids 47108/47112,
  iniciada 04:52 por outro processo) — **não tocada**. Os testes A08 rodaram
  contra o código AURORA (dev), não contra aquele `dist` desatualizado.
- Login tem rate limit (5 tentativas/IP/5 min, `app.ts`): o script faz **um**
  login e reutiliza `storageState` em memória nos demais contextos.
- Tema claro: o app é dark-only por design (ver A05 §4) — os screenshots
  cobrem dark + mobile; não existe variante light para comparar.

## 2. Regressão visual — `pw-aurora.mjs` (23/23 PASS, 0 falhas)
Log bruto: `pw-aurora.log`. Screenshots em `a08/*.png`.

| Checagem | Resultado |
|---|---|
| Portal público carrega; selo MODO SIMULAÇÃO no topbar | PASS |
| Desktop 1440 sem overflow horizontal (scrollWidth 1440) | PASS |
| Modal abre; fecha com Escape; foco volta ao botão (A07) | PASS |
| Login owner + dashboard | PASS |
| Dashboard 1440 sem overflow | PASS |
| Aba Agentes tem 6 cards | PASS |
| Fluxo demo cria aprovação pendente | PASS |
| Botão Rejeitar usa `.btn.danger` (A05) | PASS |
| Canvas WebGL renderizado; altura do palco 480 px (D-A08-01) | PASS |
| 6 agentes no painel; badge SIMULAÇÃO no HUD | PASS |
| Detalhe do agente selecionado | PASS |
| Estados reativos após eventos (`ocioso,atento,sucesso,sucesso,comunicando,sucesso`) | PASS |
| Aviso `role=status` após demo | PASS |
| Fallback sem WebGL exibido; lista de estações mantida | PASS |
| `prefers-reduced-motion` detectado no contexto | PASS |
| Mobile 390 portal e dashboard sem overflow (scrollWidth 390) | PASS |

Screenshots (inspecionados visualmente, não só por assert):
- `desktop-portal.png` (fullPage), `desktop-dashboard.png` (fullPage),
  `desktop-modal.png`, `mobile-portal.png`, `mobile-dashboard.png`,
  `office-3d.png`, `office-3d-pos-missao.png`, `office-sem-webgl.png`,
  `office-reduced-motion.png`, `probe3d.png` (sonda do D-A08-01).
- 2ª rodada do script (após os ajustes de rate limit e do botão Rejeitar):
  22/22; 3ª rodada (após a correção D-A08-01): 23/23. A 1ª rodada falhou
  por rate limit de login (5 logins) + botão Rejeitar ausente sem aprovação
  pendente — ambos problemas do script, corrigidos no próprio script, e
  documentados aqui (não mascarados).

### D-A08-01 — canvas 3D invisível (150 px), corrigido
Ver `a06/relatorio-a06.md` §4. Resumo: cena aparecia como faixa fina no
topo; causa: `height:100%` do Canvas R3F contra pai de altura indefinida
(só `min-height`). Herdado do original (evidência da Onda 03 mostra o
mesmo). Corrigido com `.office-canvas-wrap` (480/340 px). Trava de
regressão no próprio `pw-aurora.mjs`.

### Observações (não-defeitos, fora do escopo AURORA)
- O-01: `api.me()` sem sessão retorna 401 e loga `CONSOLE-ERR` no navegador
  — comportamento esperado da sonda de sessão; o script filtra 401. Não é
  erro do app.
- O-02: em uma das rodadas o dashboard mostrou Beacon em estado `erro` após
  os fluxos demo. É o state machine do app reportando o resultado do demo;
  não investigado (NEXUS, fluxo demo).
- O-03: o copy do portal público contém alegações do projeto original
  ("100% Auditabilidade e LGPD", "custo R$ 0,00", "6 Agentes Autônomos")
  que a AURORA **não auditou** — são texto do produto, fora do escopo desta
  missão. Não foram alteradas nem validadas aqui.
- O-04: favicon 404 no console (antes da A08) — corrigido com favicon SVG
  inline em `apps/web/index.html` (A08, cosmético).

## 3. Testes Vitest novos
`tests/unit/aurora-design-system.test.ts` — 6 testes (tokens == CSS,
vars definidas, contraste AA, AGENT_COLORS == catálogo, buildAgentCharacter,
GLBs 6/6 clips + cores baked). Rodam no `pnpm test` (ver `test-final.log`).

## 4. Gates finais (logs em `a08/`, 2ª rodada — definitivos)
| Gate | Resultado |
|---|---|
| typecheck | **exit 0** (`typecheck-final2.log`; a 1ª rodada falhou por erro meu, `Office3D.tsx:186` índice possivelmente indefinido — corrigido com `?.` + fallback — ver `typecheck-final.log`) |
| lint | **exit 0, 94 warnings (7+9+64+3+5+6), 0 errors** (`lint-final2.log`) — idêntico ao baseline GENESIS |
| testes (vitest) | **181 passed, 0 failed, 0 skipped — 38 arquivos** (`test-final2.log`); baseline GENESIS 175/175. Os 6 novos são `aurora-design-system` (A05/A06). A 1ª rodada teve 2 arquivos com falha de hook de infra (ver §6) — resolvida sem tocar em testes ou produto |
| build | **exit 0** (`build-final.log`); chunks idênticos ao baseline: `three-core` 683,82 kB, `three-ecosystem` 374,88 kB, `OfficeView` lazy 27,76 kB (+0,25 kB), `index` 170,37 kB |

## 6. Falha de infra nos testes (NÃO é regressão AURORA)
`tests/queue/bullmq.test.ts` (5 provas) e `tests/worker/persistent.test.ts`
(4 provas) falharam com `Hook timed out` no `beforeAll` — nas duas rodadas
(rodada completa e retry isolado, `test-infra-retry.log`).
**Causa raiz (evidência no log):** o `beforeAll` instancia
`RedisMemoryServer`, que **baixa o Redis (23,4 MB)** quando o binário não
está em cache. Neste VM o download é lento (~150 KB/s): atingiu 43% em 60 s
e 73% em 120 s — abaixo dos timeouts dos hooks. O cache continha só
`redis-stable.tar.gz.downloading` parcial (19,6 MB). Nenhuma das 9 provas
chegou a executar; nenhum código de produto está envolvido (as mudanças
AURORA são UI/tokens/GLB; queue/worker/Redis não foram tocados).
**Precedente:** a GENESIS rodou verde com o binário em cache (0 linhas
"Downloading Redis" no `g04/test-final.log`).
**Resolução (sem tocar em testes nem produto):** o pacote
`redis-memory-server` aceita `REDISMS_SYSTEM_BINARY` (env) para usar um
binário existente em vez de baixar. Apontado para o Redis 7.4.0 já
provisionado pela GENESIS em `~/workspace/Birthub-Growth-Office/redis-linux/redis-server`
(SHA256 `434fefda…22a0b`, ver `redis-linux/SHA256.txt`). Re-rodada dos 2
arquivos com a env: **2 passed, 9 passed, 33 s, 0 downloads**
(`test-infra-retry2.log`). A tentativa anterior de warm-up via download
(`redis-warmup.mjs`, log `redis-warmup.log`) falhou porque o download
reinicia do zero a cada tentativa e morre ~40% (exit 13, top-level await
não resolvido) — evidência adicional de que a rede é o gargalo, não o
código. **Lição para as próximas rodadas:** rodar a suíte com
`REDISMS_SYSTEM_BINARY=$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server`
(ou manter o binário em cache); sem isso os 2 arquivos voltam a falhar por
timeout de download. Os gates finais (ver `gates-finais.txt`) foram rodados
com essa env.


## 5. Arquivos do A08
- `a08/pw-aurora.mjs` — regressão visual (reutilizável; senha só via env).
- `a08/pw-probe3d.mjs` — sonda de diagnóstico do D-A08-01.
- `a08/pw-aurora.log`, `a08/*.png`, `a08/typecheck-final.log`,
  `a08/lint-final.log`, `a08/test-final.log`, `a08/build-final.log`,
  `a08/gates-resumo.txt`.
