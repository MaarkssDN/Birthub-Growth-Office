# ABS07-T05 — Eliminar os 95 avisos de lint — RELATÓRIO

**Estado: VALIDADA**
**Data: 2026-12-06 (UTC; -03 no fuso do Marcelo)**
**Executor: ABS07-coordenador (única frente de edição)**

## Meta

Zerar os warnings do lint: 0 erros / 0 warnings, corrigindo a causa de cada
um — nenhum `eslint-disable` foi adicionado.

## Contagem antes / depois

| Etapa | Erros | Warnings | Observação |
|---|---|---|---|
| Baseline ABS06 | 0 | 95 | `MAX_WARNINGS=95` em `scripts/bgo-gates.sh` |
| Início da T05 (após T01–T03) | 0 | 96 | web 64→65: +1 `useEffect` sem uso em `views.tsx` (T02) |
| Após parte 1 (unused-vars) | 0 | 63 | web 60 + testes 3; todos `no-explicit-any` |
| **Após partes 2–5 + testes** | **0** | **0** | `pnpm lint` exit 0; log em `abs07-lint-depois.log` |

Categorias originais (96): 64 `no-explicit-any` (web 60, api 1, testes 3)
+ 32 `no-unused-vars`.

## O que foi feito (por parte)

### Parte 1 — `no-unused-vars` (32) — `scripts/abs07-fix-lint-unused.py`

- `packages/ai/src/index.ts`: removidos 6 imports de providers +
  `HOST_HARDWARE_INFO` do import de router (o router já importa/registra os
  providers; o index re-exporta o router).
- `packages/commercial/src/icp-engine.ts` e `icp-store.ts`: removidos
  `IcpInclusionRule` / `IcpExclusionRule` / `IcpWeights` dos type imports
  (só a linha de import os referenciava).
- `packages/commercial/src/communication-sandbox.ts`: removido
  `CommercialDraft` do type import.
- `packages/commercial/src/offer-catalog.ts:241` e
  `packages/db/src/onda12-stores.ts:387`: `rejectedBy` / `reason` →
  `_rejectedBy` / `_reason` na implementação de `rejectItem` (convenção `^_`
  permitida pela regra).
- `packages/db/src/onda12-stores.ts`: removido import
  `DEFAULT_COMMERCIAL_ICP_PROFILE`.
- `apps/api/src/app.ts`: removidos imports mortos `CommunicationDispatch`,
  `evaluateCompanyIcp`, `CANONICAL_OFFER_ITEMS`; `status as any` → `status
  as CommunicationDispatchStatus`; handler readiness `async (req)` →
  `async ()`.
- `apps/web/src/App.tsx`: removidos imports `CaptureView`, `LoginView`
  (usados só dentro de `views.tsx`) e a const morta `PUBLIC_TABS`.
- `apps/web/src/views.tsx`: removido `useEffect` do import React (sem uso
  após a T02).
- `apps/web/src/onda13-views.tsx:227`: `const res = await
  api.reviewConsolidatedDossier(...)` → `await ...` (res sem uso).
- Testes: removido `embedCompany` (`tests/unit/abs02-embeddings.test.ts:5`),
  `HOST_HARDWARE_INFO` (`tests/unit/ai-router.test.ts:8`);
  `tests/unit/consolidated-dossier.test.ts:89` (teste G180) — destructuring
  sem `icpStore, offerCatalog` (a linha 26 do mesmo arquivo USA ambos).

**Justificativa registrada (`_rejectedBy` / `_reason`):**
`CommercialOfferItem` (`packages/contracts/src/domain.ts:431`) NÃO tem campos
`rejectedBy` / `rejectedReason` — a rejeição não registra quem/motivo por gap
de contrato + schema; corrigir isso exigiria mudança de contrato e migração
Prisma, fora desta tarefa. O comportamento é idêntico ao anterior (os
parâmetros já eram ignorados).

### Parte 2 — `api.ts` (20 correções) — `scripts/abs07-fix-lint-api.py`

Imports type-only de `@bgo/contracts` (dependência que o web já tem):
`AiInferenceLog`, `AiProviderRegistry`, `CommercialDraft`,
`CommercialIcpHistory`, `CommercialIcpProfile`, `CommercialOfferItem`,
`CommercialReadinessReport`, `CommunicationDispatch`,
`ConsolidatedCommercialDossier`, `PilotMetricsReport`.

Interfaces locais novas em `apps/web/src/api.ts` (shapes sem equivalente em
contracts; o web NÃO depende de `@bgo/commercial`):

- `IcpComparison` (espelha `IcpComparisonResult` de
  `packages/commercial/src/icp-engine.ts:37`);
- `SandboxDispatchResult` (espelha
  `packages/commercial/src/communication-sandbox.ts:42`);
- `AiProviderTestResult` (`{ ok, provider?, model?, status?, latencyMs?,
  error?, output? }` — `output` incluído na parte 4, pois a view o renderiza);
- `MeridianDiagnosisResult` (provider, model, latencyMs?, simulated, isLocal?,
  diagnosis?, output?, justification?, nextAction?, confidence?,
  rejectedReason?, correlationId?);
- `AgentTaskResult` (o inline que já existia em `api.ts`).

31 métodos re-tipados (ver o script): `listIcpProfiles`, `getActiveIcp` →
`CommercialIcpProfile`, `getIcpProfile`, `createIcpProfile` /
`versionIcpProfile` (body: `Partial<CommercialIcpProfile>`),
`submitIcpApproval` → `{ profile, approval: Approval }`, `compareIcp`
(`companyData?: Record<string, unknown>`) → `IcpComparison`,
`listCommunicationDrafts` / `getCommunicationDraft`,
`dispatchCommunicationSandbox` → `SandboxDispatchResult`,
`listCommunicationDispatches`, `listOfferCatalog`,
`createOfferItem` / `reviewOfferItem` → `CommercialOfferItem`,
`validateOfferClaims` (`approvedClaims: CommercialOfferItem[]`),
`getCommercialReadiness`, `getConsolidatedDossier`,
`onboardLeadOpportunity` → `{ lead: Lead; opportunity: OpportunityRecord;
company?: ScoutCompany; missionResult?: Record<string, unknown> }`,
`getPilotMetrics`, `reviewConsolidatedDossier` → `{ success, decision,
approval: Approval, opportunity: OpportunityRecord, externalSendBlocked: true,
note }`, `getAiProviders` → `AiProviderRegistry`, `testAiProvider` →
`AiProviderTestResult`, `updateAiPriority` → `AiProviderRegistry`,
`getAiHistory` → `{ history: AiInferenceLog[]; total: number }`,
`diagnoseWithAi` (body: `Record<string, unknown>`) →
`MeridianDiagnosisResult`, `agentTask` → `AgentTaskResult`.

Verificado antes de tipar: os handlers retornam `created` (201) em
create/version, `{ profile, approval }` (201) em submit, `updated` em
reviewOfferItem, `{ success, decision, approval, opportunity,
externalSendBlocked, note }` em review dossier.

### Parte 3 — views onda12 (12) e onda13 (7) — `scripts/abs07-fix-lint-views1213.py`

- Onda12: `profiles` / `activeProfile` / `selectedProfile` →
  `CommercialIcpProfile` (+null); `profileHistory` →
  `CommercialIcpHistory[]`; `compResult` → `IcpComparison | null`;
  `selectProfile(p: CommercialIcpProfile)`; `exclusions` map →
  `IcpExclusionRule`; `drafts` → `CommercialDraft[]`; `dispatches` →
  `CommunicationDispatch[]`; `selectedDraft` → `CommercialDraft | null`;
  `simulationResult` → `SandboxDispatchResult | null`; `items` →
  `CommercialOfferItem[]`.
- Onda13: `report` → `CommercialReadinessReport | null`; `cat` →
  `CommercialReadinessCategoryStatus`; `item` →
  `CommercialReadinessItem`; `opportunities` → `OpportunityRecord[]`;
  `dossier` → `ConsolidatedCommercialDossier | null`; `metrics` →
  `PilotMetricsReport | null`; `[stage, count]: [string, number]`.
- Onda13: fallback morto `o.title` removido
  (`o.company?.razaoSocial ?? o.title ?? o.id` →
  `o.company?.razaoSocial ?? o.id`) — nem o servidor (contrato
  `Opportunity`, `domain.ts:279`) nem `OpportunityRecord` têm `title`;
  comportamento idêntico.

### Parte 4 — onda14 (10) — `scripts/abs07-fix-lint-views14.py`

- `history` → `AiInferenceLog[]`; `testResult` →
  `({ providerId: string } & AiProviderTestResult) | null`; `diagResult` →
  `MeridianDiagnosisResult | null`; `taskResult` → `AgentTaskResult | null`;
  `history` map `(log: any)` → `(log: AiInferenceLog)`.
- 5× `catch (e: any)` → `catch (e: unknown)` com narrowing
  (`e instanceof Error ? e.message : "erro desconhecido"` /
  `"falha na tarefa"`).

### Parte 5 — erros de tipo revelados pela tipagem — `scripts/abs07-fix-lint-types.py`

A tipagem expôs 4 erros reais de `tsc` (o web estava com `any` mascarando):

1. `onda12-views.tsx:150-151` — `profiles[0]` / `profiles[1]` sem narrowing
   (`noUncheckedIndexedAccess`) no botão Comparar → consts locais
   `firstProfile` / `secondProfile` com guarda.
2. `onda12-views.tsx:346` — `selectedProfile` possivelmente null no título do
   modal → `{isVersionMode && selectedProfile ? ... : "Criar Novo Perfil de ICP"}`.
3. `onda12-views.tsx:524` — `opportunityId: string | undefined` vs
   `exactOptionalPropertyTypes` em `dispatchCommunicationSandbox` → spread
   condicional `...(selectedDraft.opportunityId ? { opportunityId } : {})`.
4. `onda14-views.tsx:124,200` — os tipos locais `ProviderItem` /
   `RegistryResponse` eram aproximações mais estreitas que o contrato
   (`hardwareInfo` sem campos opcionais) e divergiam de
   `GET /api/ai/providers` → substituídos por aliases dos tipos canônicos
   `AiProviderInfo` / `AiProviderRegistry` de `@bgo/contracts` (só usados
   dentro de `onda14-views.tsx`; o `providerHandoff` e as renderizações usam
   campos presentes no contrato).
5. Também corrigido no mesmo passo: `draftsRes.drafts[0]` sem narrowing
   (mesmo padrão do item 1).

### Testes (3 `any` restantes)

- `tests/api/onda12.test.ts:285` — `(c: any) => c.id` →
  `(c: { id: string }) => c.id`.
- `tests/api/onda13.test.ts:78` — `(r: any) => r.agentId` →
  `(r: { agentId: string }) => r.agentId`.
- `tests/api/onda14.test.ts:32` — `(p: any) => p.id` →
  `(p: { id: string }) => p.id`.

Os três são callbacks de `.map` sobre `res.json()` (não tipado); o tipo
estrutural mínimo descreve exatamente o campo usado pelo assert.

## Gate

`scripts/bgo-gates.sh`: `MAX_WARNINGS=95` → `MAX_WARNINGS=0` (o gate passa a
bloquear qualquer warning novo). Comentário atualizado no script.

## Validação

- `pnpm lint`: **0 erros / 0 warnings**, exit 0 (log
  `abs07-lint-depois.log`).
- `pnpm typecheck`: exit 0 em todos os pacotes (contracts, db, api, web,
  worker e demais).
- Testes dos 6 arquivos tocados: **32 passed / 0 failed**
  (`tests/api/onda12.test.ts`, `tests/api/onda13.test.ts`,
  `tests/api/onda14.test.ts`, `tests/unit/abs02-embeddings.test.ts`,
  `tests/unit/ai-router.test.ts`, `tests/unit/consolidated-dossier.test.ts`).
- Suíte completa roda na T07 (gates).

## Incidente I-ABS07-VM (troca de VM durante a T05)

Em 2026-12-06 ~22:00 UTC o runtime reiniciou e a VM foi substituída (5ª
troca registrada no projeto). Efeitos confirmados:

- `/home/bgo` sumiu (binários PG 17.5, data dir, usuário `bgo`); API/Web/
  Redis parados; `/tmp` esvaziado — os logs `/tmp/abs07-lint-antes.log`,
  `/tmp/abs07-lint-parte1.log` e `/tmp/abs07-lint-full.log` (baseline) foram
  perdidos. As contagens desta tabela (95 / 96 / 63) são as registradas na
  sessão antes da troca; só o log final (`abs07-lint-depois.log`, 0 warnings)
  existe em arquivo.
- A árvore de trabalho (`~/workspace`, git + T05 não commitada) sobreviveu
  intacta.

Recuperação (mesmo procedimento da ABS06-T01, I-ABS06-VM):

1. Tarball `postgresql-17.5.0.tar.gz` já estava em `~/workspace/bgo-infra/`
   (11.686.586 bytes) — sem novo download.
2. Binários copiados de `~/workspace/bgo-infra/pg17` para `/home/bgo/pg17`
   (extraídos na ABS06 com `--no-same-owner`); usuário `bgo` recriado;
   `initdb -A trust` em `/home/bgo/bgo-pgdata`.
3. `scripts/infra-bgo-pg17.sh start`: PG 17.5 em 5437 + Redis 7.4.0 em 6387
   (`PONG`).
4. Role `bgo` (senha `bgo-local-abs01`) + bancos `bgo` e
   `birthub_growth_office_dev`.
5. `prisma migrate deploy`: **7/7 aplicadas; 38 tabelas** — idêntico à
   homologação ABS06.
6. `pnpm db:generate:offline` (engines via curl — o fetch do Node aborta o
   TLS pelo proxy de egresso; o CLI do Prisma 6.19.3 trava com `ECONNRESET`
   sem as variáveis de engine local). `prisma migrate deploy` só funcionou
   com `PRISMA_SCHEMA_ENGINE_BINARY` + `PRISMA_QUERY_ENGINE_LIBRARY`
   apontando para `node_modules/.cache/bgo-prisma-engines/` (que sobreviveu
   no workspace) + `CHECKPOINT_DISABLE=1 DO_NOT_TRACK=1
   PRISMA_HIDE_UPDATE_MESSAGE=1`. `prisma --version` sem essas variáveis
   reproduz o mesmo crash — causa identificada, não é falha do banco.
7. `scripts/bgo-start.sh --dev` com `DATABASE_URL` e `BGO_REDIS_URL`:
   API `{"ok":true,"mode":"postgres","persistence":"postgres"}` em 4181;
   web 200 em 4180.

## Arquivos alterados

- `apps/web/src/api.ts`, `apps/web/src/App.tsx`, `apps/web/src/views.tsx`,
  `apps/web/src/onda12-views.tsx`, `apps/web/src/onda13-views.tsx`,
  `apps/web/src/onda14-views.tsx`
- `apps/api/src/app.ts`
- `packages/ai/src/index.ts`, `packages/commercial/src/icp-engine.ts`,
  `packages/commercial/src/icp-store.ts`,
  `packages/commercial/src/communication-sandbox.ts`,
  `packages/commercial/src/offer-catalog.ts`,
  `packages/db/src/onda12-stores.ts`
- `tests/api/onda12.test.ts`, `tests/api/onda13.test.ts`,
  `tests/api/onda14.test.ts`, `tests/unit/abs02-embeddings.test.ts`,
  `tests/unit/ai-router.test.ts`, `tests/unit/consolidated-dossier.test.ts`
- `scripts/bgo-gates.sh` (`MAX_WARNINGS` 95 → 0)
- Scripts novos: `scripts/abs07-fix-lint-unused.py`,
  `scripts/abs07-fix-lint-api.py`, `scripts/abs07-fix-lint-views1213.py`,
  `scripts/abs07-fix-lint-views14.py`, `scripts/abs07-fix-lint-types.py`
