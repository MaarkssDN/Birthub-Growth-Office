# Impeccable · critique — Onda 06 (depois)

Mesmo método e mesma lista de achados da Onda 01. Sem navegador: nenhuma tela vista de verdade.

## Design Health Score (Nielsen) — antes 17/40 Poor · depois 28/40 Good

| # | Heurística | Antes | Depois | O que ainda pesa |
|---|---|---|---|---|
| 1 | Visibilidade de status | 2 | 3 | F7, F13 |
| 2 | Mundo real | 2 | 3 | Alguns textos técnicos em telas antigas |
| 3 | Controle e liberdade | 2 | 3 | F14 (aba sem URL) |
| 4 | Consistência | 1 | 3 | F23 |
| 5 | Prevenção de erro | 1 | 3 | F8 nas decisões do Scout e da Ficha |
| 6 | Reconhecimento | 2 | 3 | F15 |
| 7 | Flexibilidade | 2 | 2 | F14, F27 |
| 8 | Estética minimalista | 2 | 3 | F23 |
| 9 | Recuperação de erro | 2 | 3 | F12 no Scout |
| 10 | Ajuda | 2 | 2 | Nenhuma ajuda contextual nova |

## Especificidade
Antes: admin SaaS genérico, quatro dialetos visuais. Depois: um dialeto (tokens oficiais + `ov-*` +
`legacy-views.css`), Aprovações no Hub com ação/destino/efeito e justificativa obrigatória, códigos de
rastreio nos detalhes, ativos de N cadastrados no painel. A direção "sala de controle do supervisor" do
DESIGN.md foi confirmada pelo Marcelo em 12/12/2026.

## Situação dos 34 achados
Resolvidos: 21 · Parciais: 6 · Abertos: 7

| ID | Situação | Evidência / o que falta |
|---|---|---|
| F1 | Resolvido | Telas reescritas com `ov-*` (`restauracao-telas-hub.md`) |
| F2 | Resolvido | Tokens de título por tema, AA (`onda-02-contraste.txt`) |
| F3 | Resolvido | `legacy-views.css`; variáveis corrigidas (`onda-04.md`) |
| F4 | Resolvido | Selo e badges com AA nos dois temas |
| F5 | Resolvido | Trilha dentro de `OperationalStateContainer` |
| F6 | Resolvido | Erro e vazio visíveis nas 3 telas (`restauracao-verificacao-*.json`) |
| F7 | Aberto | KPI mostra "—" para vazio e para sem dado |
| F8 | Parcial | Hub com confirmação; decisões do Scout e da Ficha seguem em 1 clique |
| F9 | Resolvido | Hub e Scout não inventam motivo |
| F10 | Resolvido | `.office-panel` usa `--surface` |
| F11 | Resolvido | CTA `#03141F` sobre ação, 6,23:1 e 10,56:1 |
| F12 | Parcial | Hub e telas da Onda 13 mostram erro; revisão do Scout não verificada |
| F13 | Aberto | Erro e sucesso do Scout sem `role` próprio |
| F14 | Aberto | Aba só em estado, sem URL |
| F15 | Aberto | Ícones repetidos na navegação |
| F16 | Resolvido | `statusLabel` em ICP, Comunicação, Ofertas e Scout |
| F17 | Resolvido | Códigos G1xx/Onda nos detalhes (`TraceLine`) |
| F18 | Resolvido | `SimulationBadge` mostra NÃO INFORMADO sem o flag |
| F19 | Parcial | Esc fecha o drawer; foco não preso |
| F20 | Parcial | `role="dialog"` e Esc; foco não preso |
| F21 | Aberto | Paleta de comandos sem listbox |
| F22 | Resolvido | Aprovações no Hub com contador |
| F23 | Aberto | SIMULAÇÃO ainda em vários lugares da mesma tela |
| F24 | Resolvido | 0 campos sem rótulo nas 18 abas |
| F25 | Resolvido | 3D respeita reduced-motion |
| F26 | Parcial | `aria-pressed` nos alternadores; destaque visual ainda por cor |
| F27 | Parcial | Resposta antiga descartada; busca sem debounce |
| F28 | Aberto | Dossiê abre fora da vista |
| F29 | Resolvido | Hover do card só muda a borda |
| F30 | Resolvido | Nenhum "…" fixo no shell |
| F31 | Resolvido | Hover danger com `--on-danger` |
| F32 | Resolvido | "(Modal)" removido; rodapé técnico revisado na Onda 05 |
| F33 | Resolvido | Rolagem suave só sem reduced-motion |
| F34 | Resolvido | `.grid-2col` quebra até 860 px |
