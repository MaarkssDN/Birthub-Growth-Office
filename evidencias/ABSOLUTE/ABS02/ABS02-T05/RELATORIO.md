# ABS02-T05 — Memória comercial por oportunidade (Onda 28) — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Implementado

- `packages/commercial/src/opportunity-memory.ts`:
  `MemoryOpportunityMemoryStore` + interface `OpportunityMemoryStorePort`.
  - Resumo rolante: últimas 8 interações verbatim + condensado das antigas
    no `summary` (uma linha por interação, cap 120 chars); `version`
    incrementada a cada append.
  - **PII nunca entra**: `sanitizeMemoryText` redige e-mail, telefone e CPF
    na entrada (só dados sintéticos).
  - `getContext()` devolve o bloco de memória p/ o prompt; `buildMemoryPromptContext`
    inclui a versão usada.
- Fiação: `runOpportunityMission` alimenta Beacon/Pledge com o contexto de
  memória e registra cada agentTask como interação; `AgentTaskResult.memoryVersion`,
  decisão do step, evento `mission.agent_task_completed.v1` e `MissionResult.memoryVersion`
  registram qual memória/versão cada inferência usou.
- Few-shot: exemplos aprovados (sintéticos) por tipo de tarefa no registro
  de prompts (`packages/ai/src/prompts.ts`, `renderPrompt`).
- Persistência: tabela própria `OpportunityMemory` (Prisma + migration
  `20261206000000_abs02_embeddings_memory`); `PrismaOpportunityMemoryStore`
  (`@bgo/db`); API usa Prisma quando `BGO_PERSISTENCE=postgres`, memória
  quando volátil.

## Evidência

- `tests/unit/abs02-memory.test.ts`: 6 testes PASS (versionamento,
  rolagem 8+2, redação de PII, contexto vazio, export/import).
- `tests/unit/abs02-embedding-cache-prisma.test.ts`: 2 testes de memória
  Prisma PASS (persistência + redação de PII, PGlite).
- E2E (`tests/e2e-mock/abs02-journey.test.ts`): `memoryVersion >= 3` após a
  missão; Beacon usou v1, Pledge v2 (Playwright: memoryVersion 1 e 2 nos
  steps — rolagem correta).

## Estado

**VALIDADA.**
