# ABS04-T01 — Dashboard de funil (Onda 21) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi implementado

- `packages/commercial/src/analytics.ts` (novo, puro, sem acesso a banco/rede):
  - `buildFunnel(workspaceId, companies, opportunities, timeline, usage)` — estágios
    importadas → revisadas → aprovadas → promovidas → contatadas → respondidas,
    com conversões entre estágios consecutivos.
  - Definições (documentadas no código): revisada = `reviewStatus != pending`;
    promovida = oportunidade criada (a partir de empresa aprovada); contatada/
    respondida = chaves distintas (oportunidade ou lead) com ao menos um evento
    de timeline do tipo correspondente — contato duplicado não duplica.
  - Por origem: baldes `csv` / `portal` / `manual` / `outra` (normalização de
    `fonte`; ex.: `csv-upload` → csv, `receita-cnpj-aberto` → outra) + contagem
    por `fonte` crua. Atribuição via empresa vinculada, senão o prefixo
    `scout:<fonte>` de `opportunity.source`. Eventos só de lead entram nos
    totais e em `unattributed` (não têm origem atribuível — reconciliação fecha).
  - Por agente e por provider (de `AiUsageRecord` via `CostLedger.usage`):
    chamadas, tokens e costUnits mantidos em `simulado` e `real` SEPARADOS —
    não existe campo combinado; custo estimado só existe com tarifa ativa e
    nunca é apresentado como faturado.
- Rotas (autenticadas, escopadas por `workspaceId` da instância):
  - `GET /api/analytics/funnel` → `{ funnel, reconciliation }`.
  - `reconcileFunnel` re-deriva cada contagem por um segundo caminho
    (laços explícitos) e compara, incluindo a soma dos baldes por origem.
- `GET /api/analytics/funnel` sem autenticação (devAuth off) → 401.

## Testes (evidência)

- `tests/unit/abs04-analytics.test.ts` — 8 testes: contagens vs. fontes,
  reconciliação OK, reconciliação detecta número adulterado (contato 99),
  por origem, sim/real nunca somados, funil vazio (taxas null).
- `tests/api/abs04-api.test.ts` — seed sintético (4 empresas: 2 csv aprovadas,
  1 portal rejeitada, 1 manual pendente; 2 oportunidades; timeline contato/
  resposta; 3 registros de uso): funil `4/3/2/2/3/1`, `reconciliation.ok=true`,
  `byOrigin.csv` 2/2/2/2, `byProvider.groq` real 2 / custo 47, `unattributed=1`.
- Vitest: `pnpm vitest run tests/api/abs04-api.test.ts` → 52/52 (arquivo todo).

## Decisões

- Funil é cumulativo sobre o estado atual das fontes (não é série temporal).
- Nenhuma métrica inventada: tudo deriva das tabelas-fonte; a reconciliação
  é devolvida junto com o funil para o cliente desconfiar se `ok=false`.
