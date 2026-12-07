# ABS02-T06 — Avaliação de qualidade dos outputs (Onda 28) — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Implementado

- `packages/ai/src/evaluation.ts`:
  - **Rubrica versionada** `eval-rubric-v1`: schema 40% + claims 40% + tom
    20%; limiar de aprovação 0,7. `scoreAgentOutput()` retorna scores por
    dimensão, `issues[]` e `passed`.
    - schema: saída parseada atende ao schema do agente (Beacon: textual).
    - claims: promessa comercial proibida zera; claimRefs fora dos aprovados
      penalizam (0,5).
    - tom: saída vazia/curta, longa demais, CAPS ou PII vazada penalizam.
  - **Regressão de prompt**: `detectPromptRegression(baseline, current,
    {minDelta: 0,1})` compara relatórios de benchmark por provider
    (qualidade e schema-validity).
  - **A/B de prompts**: `runPromptAB()` executa A vs B nos mesmos inputs e
    pontua com a rubrica; `supervised=false` → o vencedor **NÃO** é
    recomendado p/ aplicação (gate humano obrigatório); `supervised=true`
    + melhora ≥ 0,05 → candidato, ainda sujeito a aprovação humana.

## Evidência

- `tests/unit/abs02-evaluation.test.ts`: 9 testes PASS (rubrica: válido,
  promessa, claims fora, PII, schema inválido; regressão por qualidade e
  por schema; A/B sem supervisão e com supervisão/empate).

## Estado

**VALIDADA.**
