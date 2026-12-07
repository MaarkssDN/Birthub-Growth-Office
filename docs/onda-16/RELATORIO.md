# Onda 16 — IA dentro do pipeline de missões (ABSOLUTE ABS02)

Data: 2026-12-06. Orquestrador Humano: Marcelo.
Status: **IMPLEMENTADA E VALIDADA** (gates ABS02-T07: typecheck exit 0,
lint exit 0, testes 266/266, build exit 0 — sem regressão).

## Objetivo

Tirar o `agentTask` do modo manual e embuti-lo na jornada comercial
orquestrada pelo Relay.

## Critérios de aceite e evidências

| Critério | Estado | Evidência |
|---|---|---|
| Scout/Beacon/Pledge chamam `agentTask` dentro de steps de missão | ✅ | `packages/commercial/src/orchestrator.ts` (`runOpportunityMission` + `runMissionAgentTask`); `tests/e2e-mock/abs02-journey.test.ts` |
| Prompts dedicados e versionados por agente e por tipo de missão | ✅ | `packages/ai/src/prompts.ts` (registro imutável; v1 = prompts homologados Ondas 03/15); `tests/unit/abs02-prompts.test.ts` (9 PASS) |
| Fallback determinístico/SIMULADO quando provider indisponível — nunca fingir real | ✅ | `fallbackUsed` em `AgentTaskResult`; teste com `preferredProvider: groq` (sem credencial) → mock SIMULADO marcado |
| Saída estruturada alimenta `MissionResult` e aparece no escritório 3D | ✅ | `OpportunityMissionResult.agentTasks` + `memoryVersion` + `draftSource`; evento `mission.agent_task_completed.v1` → `success` no escritório (`apps/web/src/office/event-visual.ts`); `tests/unit/abs02-office-events.test.ts` |
| Homologação E2E: CSV → IA qualifica → rascunho Beacon → Pledge → fila de revisão | ✅ | `tests/e2e-mock/abs02-journey.test.ts` (6 PASS) + Playwright `scripts/pw-abs02-journey.mjs` (**17/17 PASS**) |
| agentTask executado por step persistido; `simulated` correto por provider; zero regressão | ✅ | Steps com decisão `agentTask` persistida (teste dedicado); suíte 266/266 |

## Notas de reconciliação (ABS01-T03)

A `feat/onda-16` citada no roadmap original **não foi reconciliável**
(0 ocorrências nos artefatos; sem `.git` nos pacotes entregues) — ver
`docs/onda-16/RECONCILIACAO-FEAT-ONDA-16.md`. Esta onda foi implementada
a partir da base final (`BIRTHUB-GROWTH-OFFICE-FINAL.zip`), não de commits
presumidos da `feat/onda-16`.

## Arquivos principais

- `packages/ai/src/prompts.ts`, `packages/ai/src/agents.ts`
- `packages/contracts/src/event.ts` (novo evento)
- `packages/commercial/src/orchestrator.ts`
- `apps/api/src/app.ts`, `apps/api/src/index.ts`, `apps/worker/src/mission-jobs.ts`
- `apps/web/src/office/event-visual.ts`, `apps/web/src/office/useOfficeEvents.ts`
- `scripts/pw-abs02-journey.mjs`
- Evidências: `evidencias/ABSOLUTE/ABS02/ABS02-T01/`, `ABS02-T02/`
