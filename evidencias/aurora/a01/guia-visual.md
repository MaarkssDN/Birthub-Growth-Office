# Guia visual BGO — estado atual (pós-A05) + propostas A01 pendentes

Data: 2026-12-06. Coordenador A01–A04. Este guia documenta o estado REAL da
árvore (tokens e CSS convergidos pela A05); as seções marcadas PROPOSTA não
estão implementadas.

## 1. Identidade

- **Nome:** Birthub Growth Office (BGO) — "Comercial Enlouquecidamente".
- **Estilo:** neon translúcido e Glassmorphism (topbar e cards com
  `backdrop-filter: blur(12–16px)`, fundos `rgba`, bordas sutis).
- **Paleta (canônica, `packages/ui` == `:root` de `styles.css`):**
  cyan `#00D4FF`, magenta `#FF2D9B`, gold `#FFC107`, iris `#8B7DFF`.
- **Selo:** `SIMULAÇÃO` (gold, em topbar, dashboard, agentes, leads, catálogo,
  rodapé) — nunca remover ou suavizar; modo simulação é o estado honesto.
- **Proibido:** identidade do Conductor X (neon roxo, Devin, kill switch, B360).

## 2. Tokens (fonte única: `packages/ui/src/index.ts`, travada por teste)

| Token | Valor | Uso |
|---|---|---|
| `base` | `#08090E` | fundo da página |
| `surface` / `surfaceAlt` | `#10131E` / `#171B2A` | superfícies |
| `surfaceCard` | `rgba(18, 22, 35, 0.85)` | cards (glass) |
| `borderSubtle` | `rgba(255, 255, 255, 0.08)` | bordas |
| `text` / `textMuted` / `textDim` | `#CBD5E1` / `#94A3B8` / `#8A9BB5` | texto (AA: 13.40 / 7.76 / 7.04 :1) |
| `danger` / `success` / `warning` | `#FF4D6D` / `#10B981` / `#FFC107` | semânticas |
| `irisGradientStart/End` | `#7C3AED` → `#4F46E5` | botão iris c/ texto branco (5.70 / 6.29 :1) |
| `dangerTextOnCard` | `#FFA3B5` | texto do botão Rejeitar (9.58:1) |
| `radius` sm/md/lg/xl | 6 / 12 / 16 / 22 px | cantos |
| `fonts` | Sora (títulos) / Inter (corpo) / IBM Plex Mono (mono) | ver §3 PROPOSTA |
| `simBadge` | `SIMULAÇÃO` | selo |

Trava: `tests/unit/aurora-design-system.test.ts` — tokens == `:root`,
toda `var(--x)` usada existe, contraste AA, `AGENT_COLORS` == catálogo,
GLBs válidos c/ 6 clips e cores baked.

## 3. Tipografia — PROPOSTA (não implementada)

- As fontes Sora/Inter/IBM Plex Mono estão declaradas no CSS mas NUNCA foram
  carregadas (o navegador cai em `system-ui`).
- **Pronto para ligar:** `apps/web/public/fonts/` — `sora-var.woff2` (25.284 B),
  `inter-var.woff2` (48.256 B), `ibmplexmono-400.woff2` (14.648 B),
  `ibmplexmono-600.woff2` (15.588 B); SHA-256 em
  `evidencias/aurora/a01/fontes-sha256.txt`. Licenças OFL (Google Fonts,
  download gratuito, auto-hospedado — sem dependência de rede em runtime).
- Falta: `@font-face` em `styles.css` + `font-display: swap`. Não aplicado
  nesta sessão (exigiria editar `styles.css` durante a colisão A05–A08).

## 4. Contraste WCAG AA (medido, `scripts/aurora-contrast.mjs`)

- Implementado (tema escuro): **25/25 pares PASS** (4.5:1 texto, 3:1 UI) —
  `evidencias/aurora/a01/contraste-atual.log`.
- Baseline GENESIS: 40/46 PASS — os 6 FAILs eram `--text-dim #64748B`
  (4.18:1), placeholder (3.99:1) e gradiente iris c/ texto branco (4.47:1);
  todos corrigidos pela A05 (`#8A9BB5`, gradiente `#7C3AED→#4F46E5`).
- Tema claro: **PROPOSTA** — 23 pares medidos como referência, todos PASS
  (variantes escuras p/ texto: cyan `#007A99`, iris `#5B4BD6`, gold `#8A6100`,
  magenta `#BE185D`, danger `#C81E3A`, dim `#5B6B80`). Não implementado:
  a A05 decidiu dark-only por design; implementação depende de decisão do Marcelo.

## 5. Componentes e estados

- Cards `.card` (glass), botões `.btn` (primário ciano, `.secondary`,
  `.cta-modal-btn` iris, `.cta-gold-btn`, `.danger` — este último criado na A05,
  pois era usado sem existir), badges `.badge`/`.pill-badge`, tabelas com
  `.table-wrap`, modal `.modal-dialog`, `.error-box` (`role="alert"`).
- Estados: `loading` é texto ("carregando…"); empty states são improvisados
  por view (`<p className="muted">Nenhum…</p>`) — **não há componente
  padronizado** (proposta A01-T07, pendente).
- Foco visível global `:focus-visible` (A07); skip link `#main` + `aria-current`
  no nav (A07); modal fecha com Escape (A07). Pendências da A07: 49 controles
  sem nome acessível; trap de foco do modal incompleto.
- **Favicon:** criado pelo 2º coordenador na A08 (inline data-URI SVG em
  `apps/web/index.html`: círculo cyan + ponto gold sobre base escura) — o 404
  de `/favicon.ico` visto nos logs "antes" (`a01/shots-antes.log`) não existe
  mais na árvore atual. **Sem logo SVG** como arquivo (marca é texto).

## 6. Navegação (estado atual)

- 19 abas em `App.tsx`, só em `useState` (sem deep-link/URL, sem breadcrumb).
  A aba ativa tem `aria-current="page"` (A07). O nav quebra em 2 linhas a
  1440px (19 botões não cabem em uma linha — ver `a01/antes/03-dashboard-desktop.png`).
- **Achado medido:** dashboard a 320px tem overflow horizontal
  (`a01/shots-antes.log`: FAIL "dashboard 320px sem overflow") — correção
  pendente (A02-T05).

## 7. Personagens e assets 3D

- 6 GLBs procedurais (`aegis, beacon, meridian, pledge, relay, scout`),
  ~182–191 KB, 6 clips de estado cada, cores do catálogo baked (A06).
  Sem rig esquelético (`skins: 0`; animação por nós rígidos) — limite
  documentado, não defeito. Fallback procedural em `characterModel.ts` +
  fallback sem WebGL (`.office-nogl`). Manifesto: 29 personagens, todos os
  demais assets `PLANEJADO` (116 entradas).

## 8. Antes / depois

- **Antes (GENESIS):** `evidencias/aurora/a01/antes/` — 10 PNGs
  (portal desktop/mobile, dashboard, provedores, agentes, catálogo,
  aprovações, mobile 390, 320px, reduced-motion) + `shots-antes.log`.
- **Depois:** NÃO produzido nesta sessão — as mudanças visuais da AURORA
  nesta árvore foram feitas pelo 2º coordenador (A05–A08); os "depois"
  dele estão em `evidencias/aurora/a08/` (PNGs) e `a05/contraste-candidatos.txt`.
