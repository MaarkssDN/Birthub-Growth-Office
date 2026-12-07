# ABS02-T02 — E2E Onda 16: CSV → IA → rascunho → Pledge → revisão — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Jornada homologada

CSV sintético (2 empresas válidas + 1 duplicada + 1 CNPJ inválido) →
importação Scout → aprovação da empresa → oportunidade → missão com
agentTask por step (Scout/Beacon/Pledge) → rascunho Beacon → Pledge →
fila de revisão (aprovação `opportunity.outreach_review` pendente).

## Evidência

### Vitest E2E — `tests/e2e-mock/abs02-journey.test.ts` (6 testes, PASS)

- Missão `awaiting_approval`; oportunidade `awaiting_approval`.
- `agentTasks` scout/beacon/pledge: `ok=true`, `simulated=true`,
  provider `mock`, `promptVersion=prompt-v1`, `missionType=opportunity-prospecting`.
- `draftSource=agent-task`; rascunho contém `[SIMULADO]`.
- Steps persistidos com decisão `agentTask` (promptKey/simulated/provider/ok);
  run output do Beacon registra o agentTask.
- 3 eventos `mission.agent_task_completed.v1` com o mesmo correlationId.
- Memória comercial com as 3 interações; `memoryVersion >= 3`.
- Decisão humana aprova → missão `completed`, rascunho `approved`.
- Sem `aiGateway`: caminho determinístico legado (`draftSource=deterministic-template`).

### Playwright — `scripts/pw-abs02-journey.mjs` (17/17 PASS)

- Servidores: API+Web em modo dev, persistência `memory`
  (`BGO_PERSISTENCE=memory`, seed owner via `BGO_SEED_OWNER_PASSWORD`).
- Navegador: Chromium headless (Chrome for Testing 156 em
  `~/.cache/ms-playwright/chromium-1248` — o headless_shell-1148 esperado
  pelo playwright-core 1.49.1 não está instalado; o script usa o binário
  existente via `executablePath`, ou `BGO_CHROMIUM_PATH`).
- Evidências: `pw-abs02-journey.json` (17/17), `pw-abs02-journey.log`,
  `01-scout-import.png`, `02-scout-approved.png`,
  `03-pipeline-mission.png`, `04-aprovacoes.png`.
- Checagem via API autenticada no contexto da página (caminho relativo
  `/api` — fetch direto p/ :4181 falha por CORS, a API não habilita CORS):
  steps com `agentTask` persistido — scout `scout.research.v1`,
  beacon `beacon.draft.v1` (memoryVersion 1), pledge `pledge.followup.v1`
  (memoryVersion 2); 1 aprovação pendente vinculada.

## Estado

**VALIDADA.**
