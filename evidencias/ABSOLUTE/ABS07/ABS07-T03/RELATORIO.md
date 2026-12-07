# ABS07-T03 — Navegação mobile completa (P-A07-04, P-A07-01)

- **Estado: VALIDADA**
- **Data:** 2026-12-06

## O que foi feito

### Menu hambúrguer (P-A07-04 — faltava; A07 §1.5 registrava "sem menu hambúrguer")

- `App.tsx`: botão `.nav-toggle` ("☰ Menu" / "✕ Menu") no header, com
  `aria-expanded`, `aria-controls="sections-nav"` e `aria-label`
  ("Abrir/Fechar menu de seções"); o `<nav>` ganhou `id="sections-nav"` e
  a classe `open` quando aberto.
- `styles.css` (`@media max-width: 768px`): o botão aparece só em mobile
  (`.nav-toggle { display: none; }` em desktop); o nav colapsa
  (`display: none`) por padrão e abre como coluna de largura total
  (`.nav.open { display: flex; }`); o topbar passa a permitir wrap.
- Comportamento: trocar de aba fecha o menu; Escape fecha o menu; o menu
  é o único caminho de teclado para as abas em mobile (nav colapsado não é
  focalizável — correto para menu recolhido).

### `className="input"` inexistente (P-A07-01)

Verificação real: `.input` NÃO existia no CSS — e `.input-field` e
`.select-input` (usados na onda12) também não; os 3 caíam só no estilo
global `input, select, textarea` (styles.css:254). Correção: definição das
3 classes no CSS com o mesmo tratamento do seletor global (fundo, borda,
raio, padding, foco ciano). Zero mudança visual por construção — o estilo
aplicado era e continua sendo o mesmo; a classe passa a ter efeito real.

### Responsivo

- 390 px e 320 px verificados no navegador (abaixo): sem overflow
  horizontal em dashboard/Scout/ICP.
- Foco visível em mobile: a regra global `:focus-visible` (A07) já cobria;
  verificado por teclado no botão do menu (outline `solid 2px` ciano).

## Prova runtime (Playwright, Chromium headless)

`scripts/abs07-a11y-runtime.mjs` — 37/37 PASS no total (ver T01/T02):

| Verificação | 390 px | 320 px |
|---|---|---|
| Botão hambúrguer visível | PASS | PASS |
| Nav colapsado por padrão | PASS | PASS |
| Hambúrguer abre o menu (`aria-expanded=true`) | PASS | PASS |
| Escape fecha o menu | PASS | PASS |
| Sem overflow horizontal — Scout (`scrollWidth == innerWidth`) | PASS (390) | PASS (320) |
| Sem overflow horizontal — ICP Dinâmico | PASS (390) | PASS (320) |
| Foco visível no botão do menu (outline solid 2px ciano) | PASS | PASS |

Screenshots: `evidencias/ABSOLUTE/ABS07/ABS07-RUNTIME/mobile-{390,320}-{menu-aberto,dashboard}.png`.
Log/JSON: `a11y-runtime.{log,json}` no mesmo diretório.

## Validação

- Typecheck do web: exit 0.
- Nenhum teste quebrado por esta tarefa (gates completos na T07).
