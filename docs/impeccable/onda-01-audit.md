# Impeccable · audit — Onda 01 (antes)

Alvo: `apps/web` (shell + 19 telas). Sem navegador no ambiente: auditoria de código + detector estático + contraste calculado.

| # | Dimensão | Nota | Achado-chave |
|---|---|---|---|
| 1 | Acessibilidade | 2 | Tema claro: títulos com hex fixo a 1,6–2,1:1; selo SIMULAÇÃO 2,8:1; inputs só com placeholder; drawer/modais sem Esc e sem foco preso |
| 2 | Performance | 3 | 3D já em chunk separado e lazy; busca do Scout faz uma requisição por tecla; `useAsync` sem descarte de resposta antiga |
| 3 | Theming | 1 | 369 estilos inline, 106 hex em TSX, headings com cor fixa, variáveis inexistentes (`--panel`, `--accent`, `--border`, `--green`) |
| 4 | Responsivo | 2 | Só 6 media queries; grids inline `1fr 1fr` sem quebra; drawer mobile existe |
| 5 | Integridade de implementação | 1 | Quatro dialetos visuais: tokens oficiais, Tailwind sem Tailwind instalado (onda13), classes inventadas sem CSS (onda12/14), hex inline |
| **Total** | | **9/20** | **Poor** |

## Veredito de integridade
**Reprova.** Três telas (Prontidão, Ficha Consolidada, Métricas Piloto) usam 223 classes Tailwind que não existem no build — renderizam sem grid, padding nem cores; o estado BLOQUEADO perde a ênfase. ICP, Comunicação, Ofertas e Provedores de IA usam classes (`panel`, `data-table`, `input-field`, `badge success`…) sem definição CSS.

## Detector (`impeccable detect --json src index.html`, exit 2)
8 achados: gradient-text ×4 (`styles.css:40–61`), overused-font Inter ×2 (`official-identity.css:10,22` — fonte da identidade oficial, mantida por compromisso de marca), ai-color-palette ×2 (`onda13-views.tsx:345,620`, `text-indigo-400` — classe nem existe).

## Severidade
P0: 0 · P1: 9 · P2: 12 · P3: 6

### P1
- Tailwind fantasma em `onda13-views.tsx` (Integridade) → `/impeccable harden` + `layout`
- Classes/variáveis fantasmas em `onda12-views.tsx`, `onda14-views.tsx`, `styles.css:988` (Theming) → `extract`
- Headings com hex fixo, ilegíveis no tema claro (`styles.css:32–35`, WCAG 1.4.3) → `colorize`/`typeset`
- Selo SIMULAÇÃO e badges sem AA no claro (`styles.css:99`, `:286`; WCAG 1.4.3) → `colorize`
- `.office-panel` quase preto com texto escuro no claro (1,04:1) → `colorize`
- CTA `.btn.cta-neon` branco sobre gradiente (1,8–3,4:1) → `colorize`
- Decisão de aprovação sem tratamento de erro (`App.tsx:417`) → `harden`
- Justificativa de auditoria inventada quando o motivo está vazio (`App.tsx:420`, `scout.tsx:311`) → `harden`/`clarify`
- Timeline e dossiê sem estados de erro/vazio; dossiê com loading eterno (`App.tsx:683`, `onda13:184`) → `harden`

### Padrões sistêmicos
- Cores hard-coded em 15+ componentes em vez de tokens.
- Status crus em inglês e códigos internos (G136, Onda 13) na interface.
- Selecionado indicado só por cor (chips, abas, filtros).

### Pontos positivos
`OperationalStateContainer` (loading/empty/error/stale com `role`), fallback sem WebGL do escritório 3D com lista acessível, Ctrl+K, `aria-current` na nav, fontes self-hosted, 3D em chunk lazy.

## Ações recomendadas
1. [P1] `/impeccable harden` — estados, erros, justificativa honesta
2. [P1] `/impeccable colorize` + `typeset` — tokens por tema com AA
3. [P1] `/impeccable extract` — um só dialeto de componentes
4. [P2] `/impeccable layout` + `adapt` — grids responsivos
5. [P2] `/impeccable clarify` — pt-BR e sem códigos internos
6. `/impeccable polish`
