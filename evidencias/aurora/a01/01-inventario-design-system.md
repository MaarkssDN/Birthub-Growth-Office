# A01-T01 — Inventário do design system BGO (estado GENESIS, antes da AURORA)

Data: 2026-12-06. Coordenador AURORA. Baseline: hashes em `baseline-hashes.txt`.

## 1. Pacote de tokens — `packages/ui/src/index.ts` (55 linhas)

- `tokens.colors`: cyan `#00D4FF`, magenta `#FF2D9B`, gold `#FFC107`, iris `#8B7DFF`,
  base `#0D0D0D`, surface `#16161A`, surfaceAlt `#1E1E24`, text `#E8E6F0`,
  textDim `#9A97A8`, danger `#FF4D6D`, success `#3DDC97`, warning `#FFC107`.
- `tokens.fonts`: Sora (títulos), Inter (corpo), IBM Plex Mono (mono).
- `tokens.radius`: sm 6px, md 10px, lg 16px. `simBadge: "SIMULAÇÃO"`.
- `deriveVisualState()` — estados visuais de agente (idle/listening/processing/
  speaking/success/error) + flags `awaitingApproval`/`simulated`.
- **Achado T01-A: `apps/web` NUNCA importa `@bgo/ui`.** Os tokens canônicos existem
  só no pacote; a Web reimplementa as cores em CSS e em estilos inline. Nenhum
  `import ... from "@bgo/ui"` em `apps/web/src/`.

## 2. Folha de estilos — `apps/web/src/styles.css` (970 linhas, 113 classes)

- Variáveis `:root` próprias (não espelham `packages/ui`): `--cyan #00D4FF`,
  `--magenta #FF2D9B`, `--gold #FFC107`, `--iris #8B7DFF`, `--base #08090E`
  (≠ `#0D0D0D` do pacote), `--surface #10131E` (≠ `#16161A`), `--surface-alt #171B2A`,
  `--text #CBD5E1` (≠ `#E8E6F0`), `--text-muted #94A3B8`, `--text-dim #64748B`.
- **Achado T01-B: divergência pacote × CSS.** Base, superfícies e texto têm valores
  diferentes entre `packages/ui` e `styles.css`. Não há fonte única de verdade.
- Regra estrita de títulos coloridos (h1 cyan, h2 iris, h3 gold, h4 `#38BDF8`) +
  classes `.title-*` / `.subtitle-*` com gradientes `background-clip: text`.
- Glassmorphism presente: `.topbar` e `.card` com `backdrop-filter: blur(12–16px)`,
  fundos `rgba(...)`, bordas sutis. Identidade atual JÁ é neon translúcido — a
  "proposta de refinamento" da AURORA é convergência, não criação.
- `prefers-reduced-motion: reduce` já existe (zera transition/animation), mas NÃO
  cobre `scroll-behavior: smooth` do `html` nem animações JS (Office3D).
- Responsivo: breakpoints 900px (office) e 768px (geral); **nenhum breakpoint
  320–390px dedicado** (mobile depende de `auto-fit` + `flex-wrap`).
- **Achado T01-C: 333 ocorrências de `style={{` inline nos TSX** (contagem por grep).
  `onda14-views.tsx` concentra estilos inline com paleta divergente (slate
  Tailwind: `#94a3b8` ×17, `#334155` ×5, `#38bdf8`, `#f1f5f9`, `#e2e8f0`,
  `#1e293b`) — fora dos tokens BGO.
- Estados: `.loading` não existe como classe (views usam texto "carregando…");
  `.error-box` existe (usado no login); não há componente de empty state
  padronizado (cada view improvisa `<p className="muted">Nenhum…</p>`).

## 3. Componentes — `apps/web/src/` (7.693 linhas em 9 arquivos)

| Arquivo | Papel |
|---|---|
| `App.tsx` (838) | Shell: topbar, 19 abas, Dashboard, Agents, Leads, Missions, Approvals, Catalog, Timeline |
| `views.tsx` (914) | LoginView, CaptureView/Modal/Form, PublicPortalView, Section |
| `scout.tsx` (1.594) | CostsView, PipelineView, ScoutView |
| `onda12-views.tsx` (886) | CommunicationView, IcpView, OfferCatalogView |
| `onda13-views.tsx` (718) | ReadinessView, ConsolidatedDossierView, PilotMetricsView |
| `onda14-views.tsx` (619) | AiProvidersView (provedores + sandboxes + histórico) |
| `office/` (5 arquivos) | OfficeView, Office3D, characters.tsx, characterModel.ts, useOfficeEvents.ts |
| `api.ts` / `hooks.ts` | Cliente HTTP (`/api`, Bearer + cookie), `useAsync` |
| `main.tsx` | Bootstrap React |

- 19 abas em `App.tsx` (`TABS`): capture, dashboard, ai_providers, dossier,
  readiness, pilot_metrics, scout, pipeline, icp, communication, offers, agents,
  leads, missions, approvals, costs, catalog, timeline, office.
- **Achado T01-D: navegação sem estado na URL.** A aba vive só em `useState`;
  refresh volta para `dashboard`; sem deep-link, sem breadcrumb, sem `aria-current`.
- **Achado T01-E: sem tema claro.** Só existe o tema escuro; não há toggle,
  persistência de preferência nem `data-theme`. A02-T04 cobre a implementação.

## 4. Branding e assets

- `apps/web/index.html`: `lang="pt-BR"`, título "Birthub Growth Office ·
  Comercial Enlouquecidamente", meta description. **Sem `<link rel="icon">` —
  não existe favicon** (`apps/web/public/` só tem `assets/`).
- Logo: texto "Birthub **Growth** **Office**" (Sora 800, cyan/iris) — sem SVG.
- Fontes Sora/Inter/IBM Plex Mono: **declaradas em CSS, nunca carregadas**
  (nenhum `@font-face`, nenhum link Google Fonts, nenhum woff2 no repo) — o
  navegador cai em `system-ui`. Achado T01-F.
- `apps/web/public/assets/characters/glb/`: 6 GLBs (~184–195 KB cada):
  aegis, beacon, meridian, pledge, relay, scout. Fonte editável:
  `apps/web/src/office/characterModel.ts` (procedural, sem rig esquelético —
  D-G01-18). `assets/characters/manifest.json`: 29 personagens, TODOS os assets
  futuros `PLANEJADO` (116 entradas: master_2d/card_webp/modelo_3d/expressoes
  × 29). Ver A03-T03.
- `docs/onda-05/01-GUIA-ARTISTICO.md`: guia artístico oficial ("Comercial
  Enlouquecidamente", cartoon premium, paleta `#00D4FF/#FF2D9B/#FFC107/#8B7DFF`).

## 5. Proposta de marca × implementação atual (resumo p/ T02)

- Proposta (missão AURORA + guia Onda 05 + tokens `packages/ui`): neon translúcido
  e Glassmorphism, cyan/magenta/gold/iris, Sora/Inter/mono, selo SIMULAÇÃO.
- Implementação atual: já segue a proposta no essencial (glassmorphism, paleta,
  selo), mas com as divergências T01-A–T01-F acima: tokens duplicados e divergentes,
  333 estilos inline, paleta slate paralela em onda14, fontes não carregadas,
  sem favicon, sem tema claro, sem tokens de elevação/borda/foco/estado.
- Nenhum elemento da identidade do Conductor X foi encontrado na Web BGO
  (grep por "B360"/"Devin"/"kill switch"/"neon roxo" em `apps/web/src`: zero
  ocorrências relevantes) — isolamento de identidade OK.

## 6. Arquivos de referência para A01

- `packages/ui/src/index.ts`, `apps/web/src/styles.css`, `apps/web/index.html`,
  `apps/web/src/App.tsx`, `apps/web/src/onda14-views.tsx`,
  `assets/characters/manifest.json`, `docs/onda-05/01-GUIA-ARTISTICO.md`.
- Screenshots "antes": `evidencias/aurora/a01/antes/` (10 arquivos).
