# CHECKPOINT ABS04 — Fechamento da onda

Data: 2026-12-06. Executor-coordenador ABS04 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
Commits git locais: `e04e1db` (T01–T04), `dc0ec15` (T05), `0b63be4` (T06),
`4a78b80` (T05/T06/T07 + correções P0), `5b16e2e` (artefatos Playwright)
+ este checkpoint (T08).

## Estados das 8 tarefas

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS04-T01 Dashboard de funil (Onda 21) | **VALIDADA** | `ABS04-T01/RELATORIO.md` + `packages/commercial/src/analytics.ts` + `tests/unit/abs04-analytics.test.ts` (8) + API |
| ABS04-T02 Cohort, tempo por estágio e exportação (Onda 21) | **VALIDADA** | `ABS04-T02/RELATORIO.md` + `buildCohorts`/`buildStageTimes`/`buildExecutiveCsv` + `GET /api/analytics/export` (CSV; PDF não produzido — sem gerador local sem custo) |
| ABS04-T03 Isolamento multi-workspace (Onda 22) | **VALIDADA** | `ABS04-T03/RELATORIO.md` + 5 gaps Prisma corrigidos + `tests/unit/abs04-prisma-cross-tenant.test.ts` (5) + config por workspace |
| ABS04-T04 RBAC granular (Onda 22) | **VALIDADA** | `ABS04-T04/RELATORIO.md` + `packages/commercial/src/rbac.ts` + guarda global + varredura do auditor em 46 rotas (todas 403) + auditoria de mutação por usuário |
| ABS04-T05 UI de cadência/LGPD/analytics | **VALIDADA** | `ABS04-T05/RELATORIO.md` + `apps/web/src/onda21-views.tsx` (abas `#/analytics`, `#/cadence_lgpd`) + Playwright |
| ABS04-T06 E2E jornada Ondas 21+22 | **VALIDADA** | `ABS04-T06/RELATORIO.md` + `tests/e2e-mock/abs04-journey.test.ts` (1) + `scripts/pw-abs04-journey.mjs` (18/18) |
| ABS04-T07 Docs e gates | **VALIDADA** | `ABS04-T07/RELATORIO.md` + `docs/onda-21/RELATORIO.md` + `docs/onda-22/RELATORIO.md` + logs brutos |
| ABS04-T08 Checkpoint ABS04 | **CONCLUIDA** | Este arquivo |

Correspondência com a MATRIZ-64: as 8 linhas ABS04-T01..T08 estão **VALIDADA**;
a matriz segue com 66 linhas (sem linhas novas).

## Números reais (nada declarado sem execução)

- Gates: typecheck exit 0; lint exit 0 (**0 erros / 95 warnings**, idêntico ao
  baseline ABS03 — nenhum warning nos arquivos novos); testes **384/384,
  64 arquivos** (baseline 308 + **76 novos**); build exit 0; Playwright **18/18**.
- Novos testes: analytics 8, RBAC 5, workspace-config 4, cross-tenant Prisma 5,
  API ABS04 53, E2E jornada 1 = **76**.
- Migração aplicada e validada: `20261206020000_abs04_workspace_config`
  (`WorkspaceConfig`); helper PGlite sincronizado; Prisma Client regenerado
  offline (6.19.3).
- Infra verificada: PG 17.5 em 127.0.0.1:5437 (role/db `bgo`) + Redis 7.4.0 em
  127.0.0.1:6387 (PONG). `REDISMS_SYSTEM_BINARY` segue obrigatório para a
  suíte completa.

## Achados corrigidos nesta onda (com teste que prova)

1. **5 gaps de escopo por workspace no Prisma** — cadência (`get`,
   `getByOpportunity`, `enroll`, `transition`, `setSchedule`), memória
   comercial (`get`, `append`, `delete`, `exportJson` — o purge LGPD chegava
   a apagar memória alheia), `opportunityHistory`, `getUser` e `resolveSession`
   (sessão de A resolvia no app de B). Todos corrigidos e provados pelo teste
   cross-tenant (5/5).
2. **Config do workspace não persistia em modo Postgres** — `index.ts` não
   instanciava o `PrismaWorkspaceConfigStore`. Corrigido.
3. **UI fazia um GET por oportunidade e tomava 404 por item sem cadência** —
   criada a rota `GET /api/cadences` (lista única) e a view passou a usá-la.
4. **Regressões P0 da primeira suíte completa (382/384)**: teste novo
   assertava 200 no enroll de cadência (o correto é 201); a view usava
   `var(--red)` e `var(--surface-muted)`, inexistentes no `:root` (reprovou
   o teste `aurora-design-system`). Corrigidas aqui; re-execução **384/384**.

## Bloqueios reais

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS04-01 | Cluster PG 16 `bgo:5437` sumiu na troca de VM (sem `pg_ctlcluster`, sem data dir); Debian postgres ausente | CHECKPOINT (esta seção) | **Resolvido nesta onda**: novo cluster PG **17.5** (binários Theseus copiados para `/home/bgo/pg17`, data dir `/home/bgo/bgo-pgdata`, usuário `bgo`, role/db `bgo`, senha local `bgo-local-abs01`). Infra-bgo.sh continua incompatível (usa `pg_ctlcluster`) — atualizar o script na ABS05 ou documentar o novo procedimento |
| B-ABS04-02 | `pnpm` no PATH | — | Não se repetiu: pnpm 12.18.0 presente (igual ao pin do repo) |
| Herdados | B-ABS02-01 (Ollama), B-ABS02-02 (pgvector/superuser), B-ABS02-03 (redis-memory-server), B-ABS02-04 (Playwright headless_shell), B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02/ABS03 | sem alteração |
| Flake | ioredis "Connection is closed" no teardown | 0 ocorrências nesta onda | observar na ABS05 |
| Flake | `EADDRINUSE` 127.0.0.1:5446 entre arquivos PGlite em paralelo (visto no baseline desta onda; passa isolado) | baseline ABS04 | novo teste Prisma usa porta dedicada 5450; suíte completa passou sem colisão |

## Handoff para a ABS05

- Próxima onda: ABS05 (ondas 23–26, conforme MATRIZ-64): enriquecimento/
  importadores/omnichannel seguro + rate limiting centralizado + identidade
  em tarefas enfileiradas.
- Base de partida: esta árvore, após o checkpoint (commits ABS04).
- Pontos de atenção:
  - O funil/cohort/exportação (`packages/commercial/src/analytics.ts`) são a
    base de métricas das próximas ondas — qualquer nova fonte (CNPJ aberto,
    enriquecimento, omnichannel) deve alimentar as mesmas funções com
    reconciliação, sem inventar números.
  - O guarda global de auditor (`preHandler` em `app.ts`) bloqueia TODA
    mutação de auditor — novas rotas de mutação das ondas 23–26 herdam o
    bloqueio automaticamente; só precisam constar na varredura de teste.
  - A auditoria de mutação por usuário (`http.<método> <rota>`) é transporte;
    a auditoria de negócio por rota continua necessária onde já existe.
  - `WorkspaceConfig.allowedProviders` ainda NÃO é enforced no gateway
    (Onda 29) — as ondas 23–26 não devem assumir enforcement.
  - `User.email` continua `@unique` global (F-ABS04-03) — importadores que
    criarem usuários em outro workspace vão colidir; registrar como
    bloqueador se aparecer.
  - `EmbeddingCache` continua content-addressed sem `workspaceId`
    (F-ABS04-04); enriquecimento que gravar embeddings deve avaliar o
    escopo antes de usar o cache.
  - `infra-bgo.sh` usa `pg_ctlcluster` (inexistente nesta VM) — o PG 17.5
    atual foi subido manualmente como usuário `bgo` (`/home/bgo/pg17`,
    `/home/bgo/bgo-pgdata`, log `/home/bgo/bgo-pglog/server.log`).
  - `tests/helpers/pglite-test-db.ts` já inclui a migration ABS04; a ABS05
    deve manter a lista sincronizada se criar novas migrations.
  - `REDISMS_SYSTEM_BINARY` continua obrigatório p/ a suíte completa.
  - Pendência de UI: nenhuma — Analytics e Cadência/LGPD têm superfície
    visual; novas ondas devem reutilizar `onda21-views.tsx` como padrão.
- **Nada nesta onda é GO.** G4 (auditor independente) e G7 (Marcelo) seguem
  pendentes; Windows real não homologado; inferência real BLOQUEADA (G172).
