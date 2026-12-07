# Onda 28 — IA com memória e qualidade medida (ABSOLUTE ABS02)

Data: 2026-12-06. Orquestrador Humano: Marcelo.
Status: **IMPLEMENTADA E VALIDADA** (gates ABS02-T07: typecheck exit 0,
lint exit 0, testes 266/266, build exit 0 — sem regressão).

## Objetivo

Agentes que aprendem contexto sem perder auditabilidade.

## Critérios de aceite e evidências

| Critério | Estado | Evidência |
|---|---|---|
| Memória por oportunidade: resumo rolante de interações alimenta prompts | ✅ | `packages/commercial/src/opportunity-memory.ts` (últimas 8 verbatim + condensado); fiação em `runOpportunityMission` (Beacon/Pledge); `tests/unit/abs02-memory.test.ts` (6 PASS) |
| Few-shot: exemplos aprovados por tipo de tarefa entram no prompt versionado | ✅ | `packages/ai/src/prompts.ts` (fewShot aprovados, sintéticos) + `renderPrompt()`; teste de renderização |
| Avaliação de qualidade: scoring automático (schema, claims, tom) com rubrica versionada | ✅ | `packages/ai/src/evaluation.ts` — `eval-rubric-v1` (40/40/20, limiar 0,7); `tests/unit/abs02-evaluation.test.ts` (9 PASS) |
| Regressão de prompt detectada por benchmark | ✅ | `detectPromptRegression()` (qualidade + schema-validity); testes |
| A/B de prompts com tráfego supervisionado e relatório | ✅ | `runPromptAB()` — sem supervisão o vencedor NÃO é aplicado; testes |
| Memória nunca inclui PII real | ✅ | `sanitizeMemoryText()` (e-mail/telefone/CPF redigidos); testes de redação (memória + Prisma) |
| Toda inferência registra qual memória/versão usou | ✅ | `memoryVersion` em `AgentTaskResult`, decisão do step, evento `mission.agent_task_completed.v1` e `MissionResult.memoryVersion` |
| Prompt novo só assume com benchmark não-pior | ✅ (mecanismo) | Detecção de regressão + A/B supervisionado; a assunção em si exige aprovação humana (não implementada como automática — por desenho) |

## Arquivos principais

- `packages/commercial/src/opportunity-memory.ts`, `packages/db/src/opportunity-memory-store.ts`
- `packages/ai/src/evaluation.ts`, `packages/ai/src/prompts.ts`
- `prisma/schema.prisma`, `prisma/migrations/20261206000000_abs02_embeddings_memory/migration.sql`
- Evidências: `evidencias/ABSOLUTE/ABS02/ABS02-T05/`, `ABS02-T06/`
