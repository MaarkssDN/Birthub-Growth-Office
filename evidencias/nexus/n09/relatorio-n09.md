# N09 — Relatório (Consolidação AURORA + inventário de módulos)

Data: 2026-12-06. Coordenador NEXUS. Status: **8/8 tarefas concluídas**.

## Tarefas

| # | Item A01–A04 / tarefa | Resultado |
|---|---|---|
| T01 | Fontes woff2 ligadas ao CSS | `@font-face` em `apps/web/src/styles.css` (Sora var, Inter var, IBM Plex Mono 400/600, `font-display: swap`, URLs `/fonts/*.woff2`, sem CDN). **Verificado no navegador**: `document.fonts` — Sora 100/800 loaded, Inter 100/900 loaded, Plex Mono 400 loaded (`probe-320-fix.log`). |
| T02 | Hash routing / deep-link | `parseHash()` em `App.tsx`: `#/<tab>`, `#/pipeline/<id>`; âncoras do portal (`#solucao`, `#acesso`) preservadas; sincroniza via `history.replaceState` quando logado; `hashchange` escutado. |
| T03 | Breadcrumbs | Componente `Breadcrumbs` ("Início / <label>" + `/ <oppId curto>` no pipeline), renderizado quando logado. |
| T04 | Páginas 401/403/404 | `NotFoundView` (404, botão "Voltar ao Dashboard"); 401 em `api.ts` (limpa token + evento `bgo:unauthorized`, listener em `App.tsx` derruba a sessão com aviso); 403 em `ApprovalsView.decide` com `<p role="alert">`. |
| T05 | Overflow 320px (FAIL da A01) | **Reproduzido**: dashboard `scrollWidth=352` (causa raiz: `.grid.cols-2` com `minmax(340px, 1fr)` — `evidencias/nexus/n09/probe-320-plain.log`). **Corrigido**: 8 grids com `minmax(min(Xpx, 100%), 1fr)` (`styles.css`). **Verificado**: 7/7 PASS a 320px (portal, dashboard, provedores, scout, aprovações, custos + fontes) — `probe-320-fix.log`. Screenshots `*-320.png` neste diretório. |
| T06 | Persistência de preferências | `apps/web/src/prefs.ts` (`bgo-prefs-v1`, só filtros de UI local); ligado em `ApprovalsView` e `CatalogView`. Tema claro segue **NÃO implementado** (decisão pendente do Marcelo). |
| T07 | Cards de provedores c/ estados honestos | `providerVisualStateForStatus` em `@bgo/ui` (mock→assistido; ready/credentialed→configurado; sem credencial/serviço→desconectado; `blocked_unauthorized_expense`/rate_limited/error→bloqueado; xAI→bloqueado por padrão); colunas "Estado visual" e "Capacidades" (badge verificadas/não verificadas + `verifiedAt` só após teste com sucesso); botões Copiar/Baixar handoff JSON (`capabilitiesVerified` explícito). |
| T08 | Inventário de módulos | `inventario-modulos.md` (ondas 09–12 + 13–15 + roadmap 16–30 confrontados com o código; 81 rotas contadas). Divergências D-N09-01..04 registradas. |

## Observações AURORA investigadas

- **O-02 (Beacon "erro" no dashboard)**: resolvido na apresentação — `deriveVisualState`
  retorna `"blocked"` quando o fail é negação de política (`isPolicyDenialReason`);
  `GET /api/agents` expõe `lastRunPolicyBlocked`/`lastRunError`; UI mostra
  "bloqueado pela política" + badge "bloqueio esperado". O fluxo demo segue
  negando `channel.send` (exigido por `tests/e2e-mock/flow.test.ts`).
  Prova: `tests/nexus/nexus-n09.test.ts` (8/8) — verificado também no
  navegador na N12 (`pw-nexus.log`).
- **O-03 (copy do portal com alegações não auditadas)**: reescrito em
  `apps/web/src/views.tsx` — "100% Auditabilidade e LGPD" e demais alegações
  removidas/suavizadas com "(em validação)" onde cabível; só resta menção
  histórica em comentário (linha 550). Verificado no navegador na N12.

## Testes

- `tests/nexus/nexus-n09.test.ts`: **8 passed, 0 failed** (rodado junto com
  N10/N11 — `evidencias/nexus/n10/test-nexus-n09-n10-n11.log`).

## Arquivos alterados (cópia evoluída)

`apps/web/src/styles.css` (@font-face + grids 320px), `apps/web/src/App.tsx`
(hash routing, breadcrumbs, 404/401/403, prefs, O-02), `apps/web/src/api.ts`
(401, AgentState), `apps/web/src/views.tsx` (O-03), `apps/web/src/onda14-views.tsx`
(N09-T07), `apps/web/src/prefs.ts` (novo), `packages/ui/src/index.ts`
(`blocked`, `providerVisualStateForStatus`), `packages/agents/src/policy.ts`
(`isPolicyDenialReason`).

## Evidências

- `probe-320.log` (isMobile — innerWidth 352, informativo), `probe-320-plain.log`
  (reprodução do FAIL A01), `probe-320-dbg.mjs` (diagnóstico da causa raiz),
  `probe-320-fix.log` (7/7 PASS pós-correção), `*-320.png` (screenshots),
  `inventario-modulos.md`, `probe-320.mjs` / `probe-320-plain.mjs` (scripts).
