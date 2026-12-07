# N09 — Inventário de módulos (docs onda-09..12 × código)

Data: 2026-12-06. Coordenador NEXUS.
Método: cada alegação dos docs históricos (ondas 09–12 + roadmap 16–30) foi
confrontada com o código atual da cópia evoluída (rotas em `apps/api/src/app.ts`,
orquestrador, worker, stores, testes). Status honestos:
`IMPLEMENTADO / SIMULADO / PLANEJADO / BLOQUEADO / PARCIAL`.
Rotas contadas em 2026-12-06: **81** (G01 contava 74; +5 NEXUS N10/N11:
`/api/missions/enqueue`, `/api/queue/status`, `/api/ops/host`, `/api/ops/health`,
`/api/costs/alerts`; demais ondas 11–15 já haviam somado 2).

## Onda 09 — Execução / Scout CSV

| Alegação (doc) | Código | Status |
|---|---|---|
| G92 CSV validado | `importCompaniesCsv` + testes `scout-import` | IMPLEMENTADO |
| G93 dedup CNPJ comprovado | `upsertCompanies` por CNPJ + teste dedup | IMPLEMENTADO |
| G94 dossiês c/ proveniência, "não persistidos ainda" | Onda 10 persistiu: `createImportBatch` + `upsertCompanies` + history | IMPLEMENTADO (pós-O10) |
| G95/G96 custos persistentes + limites dia/mês | `CostLedger` + `insertUsageGuarded` + `assertBudget` + `/api/costs` | IMPLEMENTADO; N11 somou `/api/costs/alerts` |
| G97 Meridian/Gemini real | sem credencial | BLOQUEADO (B3/G172) |
| G98 jornada E2E | parcial na O09; **N12 a cobre** (Playwright) | PARCIAL → N12 |
| G99 escritório intacto | OfficeView/Office3D + GLBs A06 | IMPLEMENTADO |
| G100 privacidade (sem dados pessoais) | só dados sintéticos; capture com consentimento | IMPLEMENTADO |

## Onda 10 — Persistência Scout / Custos

| Alegação (doc) | Código | Status |
|---|---|---|
| G111 persistência pós-restart no PG | `PrismaCompanyStore` + migrations 10–12; PGlite via `db:migrate:pglite` | IMPLEMENTADO (PG); `prisma migrate deploy` segue BLOQUEADO (B1/P1001) |
| G112 dedup idempotente reimportação | `upsertCompanies` + teste | IMPLEMENTADO |
| G113 proveniência (fonte, batchId, correlationId, history) | `ImportBatchRecord` + `companyHistory` | IMPLEMENTADO |
| G114 score reasons/gaps/scoreVersion | `evaluateCompanyIcp` / `scoreLead` | IMPLEMENTADO |
| G115 Central Scout c/ revisão humana (API + UI) | `/api/scout/*` + `ScoutView` | IMPLEMENTADO |
| G116 promoção → oportunidade "parcial" | `promoteCompany` + `runOpportunityMission` + `/api/opportunities/:id/mission` | IMPLEMENTADO (síncrono); N10 soma via fila |
| G117 uso persistido por missão/agente/provider | `CostLedger.record` + `usageSink` | IMPLEMENTADO |
| G118 limites dia/mês c/ portão atômico | `insertUsageGuarded` (memória + PG advisory lock) | IMPLEMENTADO |
| G119 auth/RBAC, CSV 2MB, audit, export restrito | rotas + testes | IMPLEMENTADO |
| G120 escritório: painel Scout | `OfficeView` | IMPLEMENTADO |

## Onda 11 — Encadeamento comercial (6 agentes)

| Alegação (doc) | Código | Status |
|---|---|---|
| G130 zero regressões O00–O10, "110 testes" | suíte atual 181 + 25 NEXUS (206) — número do doc é histórico | IMPLEMENTADO (número desatualizado no doc) |
| Máquina de estados `OpportunityStage` + transições | `OPPORTUNITY_TRANSITIONS` + `assertOpportunityTransition` | IMPLEMENTADO |
| Orquestração Aegis→Relay→Scout→Meridian→Beacon→Pledge | `runOpportunityMission` (6 runs, tasks, draft, approval) | IMPLEMENTADO |
| Concorrência/idempotência na promoção | `promoteCompany` + teste `onda11` | IMPLEMENTADO |
| G144 IA real ou bloqueada por credencial | `simulated: true` honesto; sem chave | BLOQUEADO (B3) |
| Pipeline visual + homologação Playwright | `PipelineView` + scripts `pw-onda11.mjs` | IMPLEMENTADO |

## Onda 12 — ICP dinâmico / Sandbox / Oferta / Escritório 3D

| Alegação (doc) | Código | Status |
|---|---|---|
| G154 Meridian c/ inferência controlada | rubrica determinística; sem `BGO_AI_API_KEY` | BLOQUEADO POR CREDENCIAL |
| ICP dinâmico versionado + comparação | `/api/icp/*` + `IcpView` | IMPLEMENTADO |
| Sandbox de comunicação (100% simulado) | `/api/communication/*` + `dispatchSandboxMessage` | IMPLEMENTADO (SIMULADO por desenho) |
| Governança da oferta / claims aprovados | `OfferCatalogStore` + `validateDraftClaims` | IMPLEMENTADO |
| G157 oferta comercial | `CANONICAL_OFFER_ITEMS` + `/api/offer-catalog/*` | IMPLEMENTADO |
| Inteligência cooperativa (6 agentes) | `runOpportunityMission` + `buildConsolidatedDossier` | IMPLEMENTADO |
| Escritório 3D | A06/A08; canvas 480px (D-A08-01) | IMPLEMENTADO |
| G162 "128 testes em 24 arquivos" | suíte atual 206 testes / 41 arquivos — número do doc é histórico | IMPLEMENTADO (número desatualizado no doc) |

## Ondas 13–15 (fora do escopo N09, registradas para o NEXUS)

| Módulo | Código | Status |
|---|---|---|
| Onda 13: readiness / ficha consolidada / métricas piloto | `/api/commercial/*`, `/api/metrics/pilot`, `getPilotMetrics` | IMPLEMENTADO |
| Onda 14: multiprovedor (Ollama/Groq/Gemini/OpenRouter/Cloudflare/xAI/mock) | `AiRouter.getRegistry`, `/api/ai/providers` | IMPLEMENTADO (SIMULADO; providers reais sem credencial) |
| Onda 15: agent-task dos 5 agentes | `/api/ai/agent-task`, `agentTask` | IMPLEMENTADO (SIMULADO) |

## Infra transversal (alvo do NEXUS)

| Módulo | Código | Status |
|---|---|---|
| Rotas | 81 rotas em `apps/api/src/app.ts` | IMPLEMENTADO |
| Worker contínuo (B6) | **N10**: API enfileira (`/api/missions/enqueue`); worker processa `demo-flow`, `opportunity-mission`, `scout-import`, `agent-task` via BullMQ; restart provado em `tests/nexus/nexus-n10.test.ts`; stalled provado em `tests/worker/persistent.test.ts` | IMPLEMENTADO (com Redis); sem Redis → LocalQueue (volátil, SIMULADO) |
| Outbox / eventos versionados | `persistEvent` no `PrismaStore` + `OutboxPublisher` (drenagem SSE); `eventBus` em memória no modo memória | IMPLEMENTADO (PG); SIMULADO (memória) |
| Custos / orçamento | `CostLedger` + `/api/costs` + `/api/costs/alerts` (N11) + `assertBudget` | IMPLEMENTADO |
| Scout / Meridian | import + score + diagnose (rubrica determinística; inferência real bloqueada) | IMPLEMENTADO (SIMULADO onde há inferência) |
| Monitoramento (N11) | `/api/ops/host`, `/api/ops/health`, heartbeat do worker, rate-limit por agente | IMPLEMENTADO |

## Roadmap 16–30 (alegações futuras — confrontadas, não assumidas)

| Onda | Alegação | Código | Status |
|---|---|---|---|
| 16 | `agentTask` dentro de steps de missão | `agentTask` só via API manual; `runOpportunityMission` usa `meridianDiagnose` | PLANEJADO |
| 17 | Embeddings locais (Ollama) + benchmark | `OllamaProvider` existe (chat); nenhum código de embedding | PLANEJADO |
| 18 | Piloto com inferência real | sem credencial autorizada | BLOQUEADO (G172); hardening N11 IMPLEMENTADO |
| 19 | Cadência (BullMQ delayed jobs) | só primitiva `delayMs` no enqueue; sem agendador de follow-ups | PLANEJADO |
| 20 | Direitos do titular LGPD (exportar/corrigir/excluir) | só consentimento + opt-out/`suppressed` | PLANEJADO |
| 21 | Analytics de funil | `/api/metrics/pilot` parcial (sem cohort/export executivo) | PARCIAL |
| 22 | Multi-workspace / RBAC granular | `workspaceId` + papéis owner/operator/approver/auditor; sem teste cross-tenant completo | PARCIAL |

## Divergências docs × código (registro N09)

- D-N09-01: números de testes nos docs das ondas 11/12 (110, 128) são
  snapshots históricos; a suíte atual tem 206 testes (181 baseline + 25 NEXUS).
- D-N09-02: G116 (O10) dizia promoção→missão "parcial"; o encadeamento existe
  desde a O11 (`runOpportunityMission`) — o doc não foi atualizado.
- D-N09-03: roadmap O18 previa "métricas de host, rate-limit por agente,
  alertas de orçamento" como fallback sem credencial — implementado na N11.
- D-N09-04: `docs/onda-09/02-CUSTOS.md` marcava G95/G96 PENDENTE; a O10 os
  implementou (o doc da O09 não foi revisado).
