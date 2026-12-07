# ABS01-T02 — Re-verificação das 128 tarefas originais

Data: 2026-12-06. Executor-coordenador ABS01.

## Método

Para cada uma das 16 ondas (GENESIS G01–G04, AURORA A05–A08, NEXUS N09–N12,
ASCENSION S13–S16), a lista de 8 tarefas foi extraída do relatório da própria
onda (`evidencias/<missao>/<onda>/relatorio-*.md`, tabelas de tarefas onde
existiam; nas ondas AURORA/NEXUS sem tabela formal, as 8 tarefas foram
reconstruídas a partir das seções do relatório e do checkpoint da missão).
Cada tarefa foi então confrontada com: (a) o código citado, (b) o teste citado,
(c) o arquivo de evidência citado — verificando existência em disco e, nos
gates, re-executando a suíte completa na ABS01-T04.

Critério: VALIDADA só com código + teste + evidência presentes e coerentes.
PARCIAL = feita em parte, com pendência registrada na época e ainda aberta.
REABERTA = não concluída na época ou bloqueada por dependência externa.

## Resultado

| Estado | Quantidade |
|---|---|
| VALIDADA | 115 |
| PARCIAL | 10 |
| REABERTA | 3 |
| **Total** | **128** |

Matriz completa: `evidencias/ABSOLUTE/ABS01/MATRIZ-128-REVERIFICADA.csv`
(colunas: missao, onda, tarefa, estado, evidencia, observacao).

## PARCIAL (10) — backlog ABS02–ABS07

1. G01-T05 — logs originais da baseline (`/tmp/bgo-baseline-*.log`) perdidos
   na troca de VM. Resultado re-provado por suítes posteriores, mas a evidência
   original não existe mais em disco. Ação: re-gerar baseline documentada (ABS06).
2. G03-T04 — `prisma migrate deploy` bloqueado (P1001) neste VM. Ação: homologar
   contra Postgres real (ABS06, com o cluster bgo:5437 criado na ABS01-T06).
3. G04-T02 — scripts Windows revisados por leitura apenas, nunca executados.
4. G04-T07 — gates Linux verdes; homologação Windows bloqueada (B2).
5. A06-T01 — GLBs sem rig esquelético (D-A05-01 / P-A06-01).
6. A06-T08 — sem `useGLTF.preload` (P-A06-02).
7. A07-T04 — sem trap completo de foco no modal (P-A07-02).
8. A07-T07 — 49 controles sem nome acessível (P-A07-01).
9. A07-T08 — sem menu hambúrguer mobile (P-A07-03); `className="input"`
   inexistente em onda14 (P-A07-04).
10. N09-T06 — tema claro não implementado (decisão pendente do Marcelo, P-01).

## REABERTA (3) — backlog prioritário

1. **N11-T01 — Integração real autorizada (G172):** nenhuma chamada real feita;
   depende de credencial free-tier autorizada. Decisão do Marcelo.
2. **S13-T05 — `pnpm audit`:** não concluída na S13. **Retomada nesta onda
   (ABS01-T05): audit executado com sucesso — 36 vulnerabilidades
   (8 moderate, 25 high, 3 critical).** A tarefa em si passa a VALIDADA com
   ressalva; a REMEDIAÇÃO das vulnerabilidades entra no backlog (ABS02/ABS06).
3. **S14-T02 — Homologação Windows:** bloqueada (B2), sem Windows real.
   Execução depende do Windows do Marcelo.

## Observações

- A colisão A01–A04 × A05–A08 (A08-T08) foi reparada e documentada na época
  (6/6 PASS no reparo); não há resíduo na árvore atual — a suíte ABS01-T04
  passa (ver T04).
- Nenhuma tarefa marcada VALIDADA dependeu apenas de documento: todas têm
  código e/ou teste e/ou log verificável em disco, e os gates finais foram
  re-executados nesta onda (ABS01-T04).
