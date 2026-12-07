# ABS08-T03 — Matriz consolidada das 64 tarefas ABSOLUTE

- Data: 2026-12-06
- Coordenador: ABS08-coordenador
- Estado: **CONCLUIDA**

## Entregas

1. `evidencias/ABSOLUTE/ABS08/MATRIZ-64-CONSOLIDADA.csv` — 66 linhas de dados
   + cabeçalho (não 64), com estado final e evidência por tarefa.
2. `evidencias/ABSOLUTE/MATRIZ-64.csv` — matriz de trabalho atualizada com os
   mesmos estados finais (a T08 a atualiza com os estados finais da ABS08).

## Por que 66 linhas e não 64 — divergência registrada, não escondida

O planejamento previa 8 ondas × 8 tarefas = 64. A Onda 28 foi executada com
**2 tarefas extras** na ABS02 (ABS02-T09 "Memória comercial por oportunidade
+ few-shot" e ABS02-T10 "Avaliação de qualidade + regressão + A/B de
prompts"), ambas VALIDADA. A matriz consolidada tem, portanto, **66 linhas**:
64 planejadas + 2 da Onda 28. As duas linhas extras estão no final do arquivo
(onda ABS02, após ABS02-T08) e contam na contagem abaixo.

## Contagem final (66 tarefas)

| Estado final | Tarefas |
|---|---|
| VALIDADA | 55 |
| CONCLUIDA (checkpoints/coordenação) | 5 (ABS01-T07, ABS01-T08, ABS06-T08, ABS07-T08, ABS08-T03) |
| PENDENTE | 5 (ABS08-T04, T05, T06, T07, T08 — executadas depois desta tarefa, na mesma onda; estados atualizados na T08) |
| BLOQUEADA | 1 (ABS01-T03) |
| **Total** | **66** |

## Correções de estado aplicadas na consolidação

| Tarefa | Estado na matriz de trabalho | Estado final | Motivo |
|---|---|---|---|
| ABS01-T03 Reconciliação feat/onda-16 | IMPLEMENTADA_NAO_VALIDADA | **BLOQUEADA** | B-ABS01-01: 0 ocorrências de `feat/onda-16` nos artefatos; sem `.git`. A onda 16 foi reimplementada a partir do roadmap na ABS02 — não havia o que reconciliar. |
| ABS01-T04 Baseline de gates | VALIDADA_COM_RESSALVA | **VALIDADA** | Ressalva resolvida: baseline re-gerada na ABS07-T06(a) (gates 20261206T224100Z, OVERALL PASS); cobertura medida na ABS06-T07. |
| ABS06-T05 Re-gerar baseline (G01-T05) | PENDENTE | **VALIDADA** | Pendente desde a ABS06; executada na ABS07-T06(a). |

## Divergência matriz planejada × despacho executado (ABS08)

Como na ABS06 e na ABS07, a matriz planejava a ABS08 com outra numeração
(T01 "Dossiê G4 — Silas", T02 "Auditoria Silas", T03 "Matriz 64 + checklist
G7", T04 "Homologação Windows", T05 "Extração limpa", T06 "Empacotamento",
T07 "Original 434/434", T08 "Relatório final + entrega G7"). O despacho
recebido executa T01=correção do seed I-ABS07-PW + `.ps1`, T02=matriz 128,
T03=matriz 64, T04=comparativo, T05=extração limpa, T06=empacotamento,
T07=relatório final, T08=checkpoint. Seguindo o precedente, a matriz foi
atualizada pelo **título/conteúdo executado** e a divergência fica registrada
aqui (não apagada). A auditoria independente do Silas (G4) e a homologação
Windows (B-WIN) **não** foram executadas nesta onda: G4 será despachada
separadamente pelo Agente 00 e Windows depende do Marcelo — ambas constam
como pendências no relatório final (ABS08-T07) e no checkpoint (ABS08-T08).

## Nota sobre ABS08-T04…T08

No momento desta tarefa, ABS08-T04 a T08 estavam PENDENTE (execução posterior
na mesma onda). A matriz consolidada e a matriz de trabalho são atualizadas
com os estados finais dessas 5 tarefas na ABS08-T08.
