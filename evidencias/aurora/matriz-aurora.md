# Matriz AURORA — Birthub Growth Office

Atualizado: 2026-12-06 (coordenador A01–A04). Estado: **A01 PARCIAL —
INTERROMPIDA POR COLISÃO** (ver `a01/03-colisao-a05-a08.md`). A02–A04 NÃO
INICIADAS como execução em fonte.

## Legenda

- ✅ concluído com evidência · ◐ parcial · ⛔ bloqueado · ○ não iniciado ·
  ⏭️ já executado por outro coordenador (A05–A08)

## A01 — Convergência do design system (dep: G04)

| # | Tarefa | Status | Evidência / nota |
|---|---|---|---|
| T01 | Inventariar packages/ui, styles.css, componentes, branding, assets | ✅ | `a01/01-inventario-design-system.md` (baseline GENESIS) |
| T02 | Confrontar identidade atual × proposta de refinamento | ✅ | `a01/02-confronto-identidade.md` |
| T03 | Definir tokens canônicos próprios do BGO | ◐ | Tokens reconstruídos convergentes com CSS pós-A05; teste 6/6 PASS (`a01/test-reparo-tokens.log`). Versão própria inicial (05:00) quebrou o teste A05 e foi REPARADA — ver `a01/03-colisao-a05-a08.md` |
| T04 | Aplicar refinamento visual com moderação | ⛔ | NÃO executado em fonte: A05 já aplicou correções equivalentes com valores diferentes (text-dim #8A9BB5, gradiente #7C3AED→#4F46E5). Editar styles.css em paralelo = destrutivo |
| T05 | Normalizar tipografia, espaçamento, estados, ícones, logo, favicon | ◐ | Fontes woff2 baixadas e verificadas (`apps/web/public/fonts/`, SHA em `a01/fontes-sha256.txt`) — NÃO ligadas ao CSS (exigiria editar styles.css/index.html). Favicon: criado pelo 2º coordenador na A08 (inline SVG em `index.html`) |
| T06 | prefers-reduced-motion + fallback; medir contraste WCAG AA | ◐ | Contraste medido: baseline GENESIS 40/46 PASS (`a01/contraste-antes.log`); estado atual 25/25 implementado PASS (`a01/contraste-atual.log`); script `scripts/aurora-contrast.mjs`. Reduced-motion: só o que já existia (A07 cobriu foco/skip-link) |
| T07 | Consolidar componentes sem alterar domínio/auth/contratos | ⛔ | NÃO executado — exigiria editar App.tsx/views.tsx (em edição pelo 2º coordenador) |
| T08 | Guia visual + evidências antes/depois | ◐ | Screenshots "antes" GENESIS: `a01/antes/` (10 PNGs) + `a01/shots-antes.log` (12 PASS, 1 FAIL: overflow 320px). Guia do estado atual: `a01/guia-visual.md`. "Depois" NÃO produzido (sem edições em fonte) |

## A02 — Shell e navegação (dep: A01)

| # | Tarefa | Status | Nota |
|---|---|---|---|
| T01–T08 | Revisão App.tsx/topbar/nav; estado claro; hierarquia/estados; tema claro/escuro; responsivo/teclado; 401/403/404; fluxos; screenshots/smoke | ○ | NÃO INICIADAS. Parcialmente cobertas pela A07 do 2º coordenador (skip link, aria-current, foco global, modal Escape — ver `a07/relatorio-a07.md`). Abertos: hash routing, breadcrumbs, tema claro (decisão pendente do Marcelo — A05 declinou), overflow 320px, 401/403/404, smoke por grupo de telas |

## A03 — Provedores, agentes e personagens (dep: A02)

| # | Tarefa | Status | Nota |
|---|---|---|---|
| T01–T08 | 29 personas/7 provedores; separação provedor/persona/agente; assets GLB; cards; handoff; capabilities; estados visuais; testes | ○ | NÃO INICIADAS. Parcialmente cobertas pela A06 do 2º coordenador (GLBs regenerados, cores canônicas, fallback — ver `a06/relatorio-a06.md`). Abertos: cards de provedores, estados assistido/configurado/desconectado/bloqueado, copiar/baixar handoff, capabilities não verificadas |

## A04 — QA visual e integração (dep: A03)

| # | Tarefa | Status | Nota |
|---|---|---|---|
| T01–T08 | Testes navegador; fluxos críticos; viewports; erros; comparação c/ GENESIS; gates; docs; checkpoint | ○ | NÃO INICIADA. Parcialmente coberta pela A08 do 2º coordenador (screenshots + `pw-aurora.mjs`, em andamento às 05:02). Gates finais + checkpoint AURORA pendentes de árvore consolidada |

## Ondas do 2º coordenador (fora do escopo deste relatório; lidas, não verificadas)

- A05 identidade/design system — `a05/relatorio-a05.md` (concluída, segundo o autor)
- A06 escritório 3D/personagens — `a06/relatorio-a06.md` (concluída, segundo o autor)
- A07 UX/acessibilidade — `a07/relatorio-a07.md` (concluída, segundo o autor; pendências P-A07-01/02 registradas por ele)
- A08 QA visual — sem relatório ainda; `a08/pw-aurora.mjs` + PNGs (em andamento às 05:02)

## Testes (estado medido por este coordenador)

- GENESIS (baseline): 175 passed, 0 failed, 0 skipped (37 arquivos).
- Atual, medido duas vezes:
  - Sem `REDISMS_SYSTEM_BINARY` (`a01/test-suite-atual.log`): 172 passed,
    9 skipped, 2 arquivos com falha de hook (`tests/queue/bullmq.test.ts`,
    `tests/worker/persistent.test.ts` — `beforeAll` timeout ao subir
    `RedisMemoryServer`).
  - **Com `REDISMS_SYSTEM_BINARY=/home/hatch/workspace/Birthub-Growth-Office/redis-linux/redis-server`**
    (`a01/test-redis-retry2.log`): **2/2 arquivos, 9/9 testes PASS**.
  - **Total corrigido: 181 passed, 0 failed, 0 skipped (38 arquivos — +1:
    `tests/unit/aurora-design-system.test.ts`, 6 testes, PASS).** Causa raiz
    da falha aparente: `redis-memory-server` baixa o binário via fetch do Node
    (bloqueado neste VM — ver GENESIS G02 P2); a variável oficial
    `REDISMS_SYSTEM_BINARY` aponta para o binário local compilado na GENESIS.
    NÃO é regressão de código nem efeito da colisão. Lição: a suíte completa
    exige essa variável (registrar no runbook da ASCENSION).
- Reparo de tokens: `tests/unit/aurora-design-system.test.ts` 6/6 PASS após o
  reparo; typecheck `@bgo/ui` exit 0.

## Bloqueios

| # | Bloqueio | Evidência / próximo passo |
|---|---|---|
| C1 | **Colisão: 2º coordenador A05–A08 na mesma árvore** | `a01/03-colisao-a05-a08.md`. Próximo passo: orquestrador sequenciar; retomar A01–A04 como rebase sobre a árvore pós-A08 |
| C2 | Testes Redis (`bullmq`, `persistent`) com hook timeout sem a variável de ambiente | **RESOLVIDO (causa raiz encontrada):** `REDISMS_SYSTEM_BINARY` ausente; com ela, 9/9 PASS (`a01/test-redis-retry2.log`). Registrar a variável no runbook da ASCENSION |
| B1–B6 | Herdados da GENESIS (migrate P1001, Windows, G172, sem Docker/auditor, sem CI, GAP worker) | Inalterados; ver `evidencias/genesis/checkpoint-genesis.md` |

## Preservação

- Original `Birthub-Growth-Office-main/`: **434/434 hashes OK** (verificado
  2026-12-06 após o trabalho dos dois coordenadores).
- Nenhum processo BGO deste coordenador ficou rodando (API/Web 4180/4181
  parados ao fim; portas conferidas). Processos do 2º coordenador (4280/4281)
  NÃO foram tocados.
