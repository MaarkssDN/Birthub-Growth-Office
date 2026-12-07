# Onda 22 — Multi-workspace e RBAC granular (ABS04)

Data: 2026-12-06. Executor: ABS04-coordenador. Estado: **VALIDADA**.

## Objetivo

Suportar mais de um workspace/tenant sem vazamento.

## Critérios de aceite (roadmap) e evidências

| Critério | Estado | Evidência |
|---|---|---|
| Isolamento `workspaceId` auditado em todas as rotas e stores (teste de cross-tenant) | VALIDADA | Auditoria em `evidencias/ABSOLUTE/ABS04/ABS04-T03/RELATORIO.md`; 5 testes cross-tenant Prisma (PGlite); E2E 2 workspaces |
| Papéis: `operator`, `reviewer`, `admin`, `auditor` (read-only) | VALIDADA | `packages/commercial/src/rbac.ts`; `admin → owner` e `reviewer → approver` são aliases (papéis persistidos não mudaram); guarda global na API; varredura do auditor em 46 rotas de mutação → todas 403 |
| Auditoria por usuário em toda mutação (já parcial — completar) | VALIDADA | Hook `onResponse`: todo POST/PUT/PATCH/DELETE autenticado gera `AuditEvent` `http.<método> <rota>` com ator e outcome; verificado por teste (allowed + denied) |
| Config por workspace: ICP, tarifas, providers permitidos, orçamentos | VALIDADA | `WorkspaceConfig` (modelo + Prisma + `GET/PUT /api/workspace/config`); validação; teste unitário + Prisma + API + E2E |
| `auditor` não consegue mutar nada | VALIDADA | Guarda global + varredura de 46 rotas; login/logout seguem permitidos; leitura segue 200 |

## Gaps encontrados e corrigidos (auditoria de isolamento)

1. `PrismaCadenceStore` — leitura/escrita por id global sem dono → checagem
   de dono + `updateMany` com filtro de workspace.
2. `PrismaOpportunityMemoryStore` — `exportJson` devolvia todos os workspaces
   (o purge LGPD chegava a apagar memória alheia) → escopado.
3. `PrismaOpportunityStore.opportunityHistory` — por opportunityId puro →
   verifica o dono antes.
4. `PrismaStore.getUser` — `findUnique` global → filtrado por workspace.
5. `resolveSession` — sessão de A resolvia no app de B → exige
   `session.workspaceId === store.workspace.id`.

## Exceções intencionais / limitações registradas

- `PrismaOfferCatalogStore.listItems` inclui `workspaceId: "ws_default"` por
  desenho (catálogo canônico compartilhado).
- `EmbeddingCache` é content-addressed (hash do texto), sem `workspaceId` —
  lookup exige conhecer o texto exato.
- Memory stores são uma instância por workspace na API (sem `workspaceId`
  interno) — nunca compartilhar instâncias entre workspaces.
- `User.email` é `@unique` global no schema — mesmo e-mail não pode existir
  em dois workspaces (corrigir exige migração; Onda 29).
- Enforcement de `allowedProviders` no gateway de IA é trabalho da Onda 29.

## Arquivos

- `packages/commercial/src/rbac.ts`, `packages/commercial/src/workspace-config.ts`
- `packages/db/src/workspace-config-store.ts`,
  `prisma/migrations/20261206020000_abs04_workspace_config/`
- Correções: `packages/db/src/cadence-lgpd-stores.ts`,
  `packages/db/src/opportunity-memory-store.ts`, `packages/db/src/scout-store.ts`,
  `packages/db/src/store.ts`, `packages/commercial/src/auth.ts`,
  `packages/commercial/src/store.ts` (seeds operator/auditor)
- Rotas: `GET/PUT /api/workspace/config`, `GET /api/cadences`, guarda global
  e auditoria de mutação em `apps/api/src/app.ts`; wiring do
  `PrismaWorkspaceConfigStore` em `apps/api/src/index.ts`
- Testes: `tests/unit/abs04-rbac.test.ts` (5),
  `tests/unit/abs04-workspace-config.test.ts` (4),
  `tests/unit/abs04-prisma-cross-tenant.test.ts` (5),
  `tests/api/abs04-api.test.ts` (52, inclui a varredura do auditor),
  `tests/e2e-mock/abs04-journey.test.ts` (1)
- Evidências: `evidencias/ABSOLUTE/ABS04/ABS04-T03/`, `ABS04-T04/`, `ABS04-T06/`
