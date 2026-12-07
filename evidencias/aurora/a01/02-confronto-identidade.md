# A01-T02 — Confronto: identidade atual × proposta de refinamento

Data: 2026-12-06. Coordenador AURORA.

## Fontes da "proposta de refinamento"

Não existe no repositório um documento separado chamado "proposta de
refinamento". A proposta é a conjunção de três fontes canônicas:

1. **Missão AURORA** (briefing do Marcelo): identidade BGO = neon translúcido e
   Glassmorphism, com moderação, mantendo contraste e legibilidade, sem copiar
   interface proprietária.
2. **`docs/onda-05/01-GUIA-ARTISTICO.md`**: "Comercial Enlouquecidamente" —
   cartoon premium, paleta `#00D4FF/#FF2D9B/#FFC107/#8B7DFF`, iluminação
   cinematográfica, design 100% original.
3. **`packages/ui/src/index.ts` (doc mestre §9)**: tokens oficiais — cyan, magenta,
   gold, iris; Sora/Inter/mono; selo `SIMULAÇÃO`.

## Veredito por dimensão

| Dimensão | Identidade atual (GENESIS) | Proposta | Veredito |
|---|---|---|---|
| Paleta base | cyan/magenta/gold/iris em `styles.css` | idem, canônica em `packages/ui` | **CONVERGENTE, com divergência de valores** (T01-B: base/surface/texto diferem entre pacote e CSS) |
| Glassmorphism | topbar/cards com blur 12–16px, fundos rgba | neon translúcido moderado | **CONVERGENTE** — já implementado; refinar sem exagero |
| Títulos coloridos | h1 cyan, h2 iris, h3 gold, h4 `#38BDF8` + gradientes | manter contraste e legibilidade | **CONVERGENTE com ressalva** — no tema claro as cores vivas não passam em AA; criar variantes escuras p/ texto no claro |
| Tipografia | Sora/Inter/mono declaradas | Sora/Inter/mono reais | **DIVERGENTE** — fontes nunca carregadas (T01-F); auto-hospedar woff2 |
| Texto branco | `#FFFFFF` em hovers (`.btn.secondary`, `.channel-chip`) e botão iris | "sem excesso de texto branco" | **DIVERGENTE** — substituir por `--text-bright` / cores de acento |
| Contraste | medido em `contraste-antes.log` | WCAG AA (4.5:1 texto, 3:1 UI) | **6/46 pares REPROVADOS** — `--text-dim #64748B`, placeholder, gradiente iris c/ texto branco, danger claro |
| Tema claro/escuro | só escuro | respeitar claro/escuro se houver | **AUSENTE** — implementar tema claro + toggle + persistência (A02-T04) |
| Favicon/logo | texto "Birthub Growth Office", sem favicon | logo e favicon normalizados | **AUSENTE** — criar `favicon.svg` + marca SVG |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` parcial | implementar + fallback | **PARCIAL** — não cobre `scroll-behavior: smooth` nem JS |
| Estados (empty/loading/error) | improvisados por view | normalizados | **AUSENTE** — criar componentes compartilhados (A01-T07) |
| Consistência de tokens | 333 estilos inline; paleta slate paralela em onda14 | fonte única de verdade | **DIVERGENTE** — consolidar em `packages/ui` + CSS vars |
| Identidade Conductor X | — | proibida a importação | **OK** — nenhum traço (neon roxo, Devin, kill switch, B360) na Web BGO |

## Decisões de refinamento (aplicadas em A01-T03–T07)

1. **Fonte única de verdade**: `packages/ui` passa a conter o token set completo
   (superfícies, texto, elevação, bordas, acentos, foco, claro/escuro, espaçamento,
   movimento); `styles.css` espelha via CSS vars; teste unitário trava os valores.
2. **Moderação visual**: nada de novo gradiente/roxo; o refinamento é convergência
   (consistência, contraste, fontes reais, tema claro, estados) — não redesign.
3. **Tema claro**: variantes escuras dos acentos só para TEXTO no claro
   (cyan `#007A99`, iris `#5B4BD6`, gold `#8A6100`, magenta `#BE185D`); os acentos
   vivos permanecem em fundos/botões/badges onde o contraste permite.
4. **Sem copiar interface proprietária**: nenhum componente, layout ou asset foi
   copiado de produto terceiro; ícones são texto/SVG próprios; mascotes são os
   GLBs procedurais originais do BGO (Onda 04/05).
5. **Texto branco**: restrito a texto sobre gradiente iris escurecido e a
   `#FFFFFF` do botão iris; demais hovers usam `--text-bright`.
6. **Contraste**: os 6 pares reprovados são corrigidos com os valores medidos
   (`--text-dim` escuro `#7E8FA8`; gradiente iris `#6A5AE0→#5550C9`; danger claro
   `#C81E3A`; `--text-dim` claro `#5B6B80`) e re-medidos em `contraste-depois.log`.
