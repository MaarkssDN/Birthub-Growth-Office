# ABS02-T01 — agentTask em steps de missão (Onda 16) — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02 (única frente de edição).
Base: `BIRTHUB-GROWTH-OFFICE-FINAL.zip` (SHA 9d906692…d6939855) + ABS01.

## O que foi implementado

1. **Prompts versionados** (`packages/ai/src/prompts.ts`): registro por
   (agente, tipo de missão, versão), imutável após publicado; v1 reproduz ao
   pé da letra os prompts homologados nas Ondas 03/15 — nenhuma reescrita
   silenciosa. Tipos: `opportunity-prospecting`, `lead-qualification`,
   `demo-flow`, `cadence-followup`. Few-shot aprovados (sintéticos) por tipo
   de tarefa entram no prompt renderizado (Onda 28).
2. **agentTask em steps** (`packages/commercial/src/orchestrator.ts`):
   `runOpportunityMission` aceita `aiGateway` opcional; Scout, Beacon e
   Pledge chamam `agentTask` dentro dos steps, com prompt versionado por tipo
   de missão. Sem gateway, o caminho determinístico legado é usado
   (provado em teste). Falha do agentTask nunca derruba a missão: fallback
   determinístico registrado (`draftSource`, `fallbackUsed`).
3. **Saída estruturada em MissionResult**: `OpportunityMissionResult.agentTasks`
   (scout/beacon/pledge com ok/simulated/provider/model/promptKey/
   promptVersion/fallbackUsed/memoryVersion) + `memoryVersion` + `draftSource`.
   O run output e a decisão do step persistem o resumo do agentTask.
4. **Escritório 3D**: novo evento `mission.agent_task_completed.v1`
   (contrato em `packages/contracts/src/event.ts`) → estado `success` no
   agente (`apps/web/src/office/event-visual.ts`, módulo puro testável;
   `useOfficeEvents.ts` assina o evento no SSE).
5. **API/Worker**: rota de missão passa `aiGateway` + `memoryStore`;
   `/api/ai/agent-task` aceita `missionType`/`preferredProvider`; worker
   (`mission-jobs.ts`) também executa agentTask nos steps.

## Evidência (números reais)

- Testes novos: `tests/unit/abs02-prompts.test.ts` (9), `tests/unit/abs02-office-events.test.ts` (4),
  `tests/e2e-mock/abs02-journey.test.ts` (6) — todos PASS na suíte completa.
- E2E: 3 eventos `mission.agent_task_completed.v1` por missão, todos
  `simulated=true`, provider `mock`; steps com decisão `agentTask` persistida.
- Playwright: `scripts/pw-abs02-journey.mjs` — 17/17 PASS (ver ABS02-T02).

## Estado

**VALIDADA.** Critérios de aceite da Onda 16 (este item): agentTask por step
persistido; `simulated` correto por provider; saída estruturada em
MissionResult; visível no escritório 3D; zero regressão (suíte 266/266).
