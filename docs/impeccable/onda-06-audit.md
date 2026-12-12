# Impeccable · audit — Onda 06 (depois)

Alvo: `apps/web` (shell + 19 telas), mesmo recorte e mesma rubrica da Onda 01.
Sem navegador no ambiente (download do Chromium bloqueado): auditoria de código, detector estático,
contraste calculado e renderização em jsdom. Aparência real, temas na tela, 390 px e 3D **NÃO EXECUTADOS**.

| # | Dimensão | Antes | Depois | Evidência |
|---|---|---|---|---|
| 1 | Acessibilidade | 2 | 3 | Títulos e selos com AA nos dois temas (`onda-02-contraste.txt`); 0 campos sem rótulo nas 18 abas (`onda-05-telas.json`); modais com `role="dialog"`, `aria-modal` e Esc; drawer fecha com Esc; foco visível de reserva. Falta: foco preso nos modais, paleta de comandos sem listbox |
| 2 | Performance | 3 | 3 | 3D continua lazy; `useAsync` descarta resposta antiga. Falta: debounce na busca do Scout |
| 3 | Theming | 1 | 3 | Tokens por tema para título, tinta de estado e ação; variáveis inexistentes corrigidas; 27 cores inline ainda fora da escala do DESIGN.md (aviso do detector) |
| 4 | Responsivo | 2 | 3 | `.grid-2col` vira uma coluna até 860 px; modal com `max-width:100%`; grids inline `1fr 1fr` removidos. Só por código: não visto em tela |
| 5 | Integridade | 1 | 3 | Tailwind fantasma removido (3 telas restauradas); 28 classes fantasmas definidas ou trocadas. Restam 5 classes-marcador sem CSS próprio (`section`, `alert-card`, `active-icp-card`, `selected`, `data-table`), estilizadas inline ou pela tabela base |
| **Total** | | **9/20 Poor** | **15/20 Good** | |

## Detector
Antes: 8 achados (gradient-text ×4, Inter ×2, ai-color-palette ×2).
Depois: 54, todos de outra natureza: 27 `design-system-color` e 25 `design-system-font-size` (avisos de
desvio da escala documentada no DESIGN.md, criada na Onda 05) e 2 `overused-font` Inter (fonte da
identidade oficial, mantida por pedido do Marcelo). Nenhum gradient-text nem paleta de IA.
Arquivo: `onda-06-detect.json`.

## Gates (Onda 06)
| Comando | Resultado |
|---|---|
| `pnpm typecheck` | 0 erros |
| `pnpm lint` | 0 erros; web 53 avisos (eram 61 na linha de base) |
| `pnpm build` | ok; aviso pré-existente do chunk do three > 500 kB |
| `pnpm test` | 160/162; as 2 falhas são PRÉ-EXISTENTES e pedem PostgreSQL (onda11 G140/G141, onda12 G164) |
| Harness 3 telas restauradas (jsdom) | sem classe indefinida, 0 campos sem rótulo, sem código nos rótulos principais |
| Harness 18 abas (jsdom) | 0 sem rótulo, 0 códigos em títulos, 0 estados de erro; só as classes-marcador acima |
| Harness de aprovação (aprovar e rejeitar) | contador 4→3, confirmação travada até a justificativa, justificativa digitada gravada |

## O que mudou nesta onda
- Scout: a revisão rápida da tabela não inventa mais motivo ("Aprovada na Central Scout…"). Motivo só pelo dossiê, digitado.
- Status da API em inglês viram rótulos em português (`components/ui/statusLabel.ts`); status desconhecido aparece como veio.
- Esc fecha os 3 modais da Onda 12 e o menu lateral no celular.
- Rótulos associados no dossiê do Scout; "(Modal)" tirado de 3 botões.
