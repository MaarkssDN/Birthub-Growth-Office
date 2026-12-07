# ABS04-T03 — Isolamento multi-workspace (Onda 22) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## Auditoria de isolamento (o que foi verificado)

Método: leitura de cada store Prisma + `resolveSession` + rotas, procurando
lookups por id global sem filtro de `workspaceId`. Resultado:

| Store / camada | Veredito antes | Ação nesta onda |
|---|---|---|
| `PrismaStore` (leads, missions, tasks, runs, approvals, drafts) | OK — todos filtram `workspaceId` | nenhuma |
| `PrismaCompanyStore` / `PrismaOpportunityStore` (get/list/review) | OK — filtram `workspaceId` | nenhuma |
| `PrismaCostStore` (usage, somas, tarifas) | OK — filtra `workspaceId` | nenhuma |
| `PrismaIcpStore` / `PrismaCommunicationSandboxStore` | OK — recebem `workspaceId` | nenhuma |
| `PrismaOfferCatalogStore.listItems` | Exceção INTENCIONAL: `OR [{workspaceId}, {workspaceId: "ws_default"}]` — catálogo canônico compartilhado por desenho | nenhuma (documentado) |
| `PrismaCadenceStore.get/getByOpportunity/enroll/transition/setSchedule` | **GAP — lookup por id/opportunityId global** | **CORRIGIDO**: checagem de dono na leitura; `updateMany` com filtro de workspace na escrita; `enroll` recusa cadência de outro workspace |
| `PrismaOpportunityMemoryStore.get/append/delete/exportJson` | **GAP — id global; `exportJson` devolvia TODOS os workspaces** | **CORRIGIDO**: checagem de dono; `exportJson` e `delete` escopados. Efeito colateral corrigido: o purge LGPD (`purgeExpired`) chegava a apagar memória alheia |
| `PrismaOpportunityStore.opportunityHistory` | **GAP — por opportunityId puro** | **CORRIGIDO**: verifica `getOpportunity` (escopado) antes; `[]` se não for do workspace |
| `PrismaStore.getUser` | **GAP — `findUnique` por id global** | **CORRIGIDO**: `findFirst` com `workspaceId` |
| `resolveSession` (auth.ts) | **GAP — sessão global resolvia em qualquer workspace** | **CORRIGIDO**: `session.workspaceId === store.workspace.id`, senão null |
| `EmbeddingCache` (Prisma + memória) | Por desenho: content-addressed por hash do texto, sem `workspaceId` | nenhuma — registrado como achado F-ABS04-04 (lookup exige conhecer o texto exato) |
| Memory stores (`MemoryCompanyStore`, etc.) | Por construção: uma instância por workspace na API; sem `workspaceId` interno | nenhuma — registrado como achado F-ABS04-05 (nunca compartilhar instâncias entre workspaces) |
| Rotas da API | Uma instância = um workspace (`wsId = store.workspace.id`); todas as leituras de cadência/timeline/consentimento/retenção/purge/analytics usam `wsId` | nenhuma (confirmado por leitura + teste E2E) |

## Limitações pré-existentes (NÃO corrigidas — fora do escopo, sem mudança de schema)

- **F-ABS04-03**: `User.email` é `@unique` global no schema — o mesmo e-mail não
  pode existir em dois workspaces. `findUserByEmail` continua global por desenho
  do schema. Corrigir exige migração de unicidade (tarefa da Onda 29).
- `PrismaCompanyStore`/`PrismaOpportunityStore` com `workspaceId = ""` (default
  do construtor) filtram por `""` e devolvem vazio — fail-closed, sem vazamento.

## Config por workspace (modelo + persistência + teste)

- `packages/commercial/src/workspace-config.ts`: `WorkspaceConfig`
  (`icpProfileId?`, `tariffsVersion?`, `allowedProviders: string[]` — vazia =
  sem restrição — `budgets: { dailyUnits?, monthlyUnits? }`, `updatedBy`,
  `updatedAt`), `validateWorkspaceConfig` (provider conhecido, sem duplicado,
  orçamentos ≥ 0, mensal ≥ diário), `applyWorkspaceConfigUpdate`,
  `MemoryWorkspaceConfigStore`.
- Prisma: `prisma/migrations/20261206020000_abs04_workspace_config/migration.sql`
  (tabela `WorkspaceConfig`, PK `workspaceId`, FK para `Workspace` com
  `ON DELETE CASCADE`) + modelo no `schema.prisma` + `PrismaWorkspaceConfigStore`
  (`packages/db/src/workspace-config-store.ts`) + `tests/helpers/pglite-test-db.ts`
  sincronizado + client regenerado offline (Prisma 6.19.3).
- Rotas: `GET /api/workspace/config` (default quando não há config),
  `PUT /api/workspace/config` (só owner/admin; 400 se inválida; auditada).
  `apps/api/src/index.ts` passa a instanciar o `PrismaWorkspaceConfigStore`
  no modo Postgres (antes, a config cairia para memória mesmo com Postgres).
- Enforcement de `allowedProviders` no gateway de IA NÃO foi feito: é trabalho
  da Onda 29 (segurança) — registrado como pendência, não simulado.

## Testes (evidência)

- `tests/unit/abs04-workspace-config.test.ts` (4): default, validação,
  update parcial, memory store sem vazamento entre workspaces.
- `tests/unit/abs04-prisma-cross-tenant.test.ts` (5, PGlite porta 5450):
  cadência (B não lê/escreve a de A), memória (idem + exportJson), config
  (invisível e imutável para B), histórico de oportunidade, sessão cross-tenant.
- `tests/api/abs04-api.test.ts`: config GET default / PUT 403 operator e
  reviewer / PUT 400 provider desconhecido / PUT 200 owner e admin.
- `tests/e2e-mock/abs04-journey.test.ts`: config de A não aparece em B.
