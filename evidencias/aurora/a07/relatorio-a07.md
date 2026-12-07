# AURORA A07 — UX e acessibilidade

Data: 2026-12-06. Coordenador AURORA.

## 1. Auditoria (código + navegador)

Método: leitura de `App.tsx`, `views.tsx`, `scout.tsx`, `onda12/13/14-views.tsx`,
`office/*`, `styles.css`; medição de contraste (A05); verificação em navegador
na A08 (1440 px e 390 px, teclado, modal, reduced-motion).

### 1.1 Navegação por teclado
| Item | Antes | Depois |
|---|---|---|
| Ordem de Tab | DOM natural; navegação por `<button>`/`<a>`/`<input>` nativos — sem `tabIndex` positivo em lugar nenhum | OK, inalterado |
| Skip link | Inexistente — teclado precisava tabular por 19 botões do nav antes do conteúdo | **Adicionado**: `<a class="skip-link" href="#main">` + `<main id="main">` + CSS (visível só ao focar) |
| Modal de captação | Só fechava por clique (backdrop/✕); sem saída por teclado | **Corrigido**: Escape fecha; foco vai ao ✕ ao abrir; foco volta a quem abriu ao fechar (`views.tsx`, `CaptureModal`) |
| Trap de foco no modal | Ausente | **Pendência P-A07-02**: sem trap completo — Tab pode sair do modal para a página atrás. Escape + foco inicial cobrem o fluxo principal; trap completo fica para follow-up |
| Seleção de agente no 3D | Canvas não é operável por teclado (OrbitControls é mouse/toque) | **OK por equivalência**: o painel lateral tem os 6 agentes como `<button>` nativos, com o mesmo `onSelect` e o mesmo detalhe |

### 1.2 Foco visível
- Antes: `:focus-visible` só em `.nav button` e `.btn`; `.modal-close-btn`,
  `.channel-chip`, selects/inputs fora de `.btn` não tinham indicador
  (inputs tinham só `box-shadow` de `:focus`).
- **Corrigido:** regra global `:focus-visible { outline: 2px solid var(--cyan);
  outline-offset: 2px; }` em `styles.css` (todos os elementos interativos).

### 1.3 ARIA / nomes acessíveis
- `nav` já tinha `aria-label="Seções"`; modal já tinha `role="dialog"`,
  `aria-modal`, `aria-labelledby`, ✕ com `aria-label`; erro de login já tinha
  `role="alert"`.
- **Corrigido nesta onda:**
  - `aria-current="page"` na aba ativa do nav (`App.tsx`).
  - `aria-label` nos 6 controles sem rótulo da `ApprovalsView` (2 filtros,
    motivo da decisão, ação/escopo/motivo da solicitação) — fluxo de
    aprovação humana, o de maior risco.
  - `role="status"` nos avisos dinâmicos (`office-notice` e `notice` do App)
    para anúncio por leitor de tela.
- **Pendência P-A07-01 — 49 controles sem nome acessível** (fora de `<label>`,
  sem `aria-label`/`aria-labelledby`; medição em `controles-sem-nome.txt`):
  `scout.tsx` 25, `onda12-views.tsx` 16, `onda13-views.tsx` 2,
  `onda14-views.tsx` 6. São filtros e campos de formulário que hoje só têm
  `placeholder` (placeholder NÃO é nome acessível). Não corrigidos nesta onda
  porque são 49 edições em 4 arquivos de ondas anteriores, com risco de
  regressão sem cobertura de testes nessas views; ficam como tarefa nominal
  do NEXUS (mecânica: `aria-label` com o texto do placeholder/rótulo vizinho).
  O único caso em `views.tsx` (1) é o honeypot anti-spam (`tabIndex={-1}`,
  fora da tela) — intencional, não é defeito.

### 1.4 `prefers-reduced-motion`
- Já existia: `@media (prefers-reduced-motion: reduce)` no CSS (zera
  transições/animações) e `useReducedMotion()` em `AnimatedFigure`.
- **Falha encontrada e corrigida:** 3 loops `useFrame` NÃO respeitavam —
  holograma central (`useRefSpin`, `Office3D.tsx`), orbe de estado
  (`StateOrb`) e pulsação do anel de seleção (`AgentAvatar`), ambos em
  `characters.tsx`. **Corrigido:** `useReducedMotion` exportado e aplicado
  nos 3 (posição/rotação/opacidade estáticas quando reduzido).
- Verificação: screenshot da A08 com `reducedMotion: "reduce"` emulado
  (`a08/office-reduced-motion.png`) + `matchMedia` confirmado no log.

### 1.5 Responsivo (1440 px e 390 px)
- CSS: grids `auto-fit/minmax`, breakpoints 900 px (escritório 1 coluna) e
  768 px (padding, hero, grids 1 coluna, nav sem `margin-left`).
- Verificado na A08: screenshots `desktop-*` (1440×900) e `mobile-*`
  (390×844), sem overflow horizontal detectado (checagem
  `document.documentElement.scrollWidth <= innerWidth` no log da A08).
- Ressalva: o topbar com 19 botões de nav faz wrap em 2–3 linhas em 390 px
  (esperado; sem rolagem horizontal). Sem menu hambúrguer — pendência de
  UX P-A07-03 (opcional, NEXUS).

### 1.6 Consistência das views
- `views.tsx` / `onda12/13/14-views.tsx` / `scout.tsx`: todas usam `Section`
  + `.card` + mesmos tokens; títulos coloridos pela regra de `styles.css`.
- Inconsistência encontrada (não corrigida — cosmética, fora do escopo
  testável): `onda14-views.tsx` usa `className="input"` (classe inexistente
  no CSS; os inputs caem no estilo global `input`) e estilos inline
  divergentes das demais views. Registrado como P-A07-04.
- `.btn.danger` inexistente corrigido na A05 (botão Rejeitar).

## 2. Arquivos alterados (A07)
- `apps/web/src/views.tsx` — Escape/foco no `CaptureModal`.
- `apps/web/src/App.tsx` — skip link, `id="main"`, `aria-current`,
  `aria-label`s da ApprovalsView, `role="status"` no notice.
- `apps/web/src/office/OfficeView.tsx` — `role="status"` no office-notice.
- `apps/web/src/office/characters.tsx` — `useReducedMotion` exportado;
  `StateOrb` e anel respeitam reduced-motion.
- `apps/web/src/office/Office3D.tsx` — holograma respeita reduced-motion.
- `apps/web/src/styles.css` — `:focus-visible` global, `.skip-link`.

## Evidências
- `a07/controles-sem-nome.txt` — auditoria de controles sem nome acessível.
- `a07/relatorio-a07.md` — este arquivo.
- `a08/*.png` + `a08/pw-aurora.log` — screenshots desktop/mobile/modal/
  reduced-motion e checagem de overflow.
