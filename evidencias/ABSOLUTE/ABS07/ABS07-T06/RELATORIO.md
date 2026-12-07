# ABS07-T06 — Pendências herdadas — RELATÓRIO

**Estado: VALIDADA**
**Data: 2026-12-06 (UTC; -03 no fuso do Marcelo)**
**Executor: ABS07-coordenador (única frente de edição)**

## (a) Baseline G01-T05 re-gerada

Item PENDENTE da matriz (os logs `/tmp/bgo-baseline-*` foram perdidos na
troca de VM da ABS06). Baseline re-gerada nesta onda com o gates completo
(`scripts/bgo-gates.sh`), após todas as alterações de código da onda
(T01–T06).

**Rodada válida — `var/gates/gates-20261206T224100Z.*` (cópia em
`ABS07-T06/gates-20261206T224100Z.md|.json`): OVERALL PASS**

| Verificação | Resultado | Detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | PASS | |
| typecheck | PASS | 67 s |
| lint | PASS | 0 erros / 0 warnings (limite 0) — 30 s |
| testes | PASS | **74 arquivos, 456 testes, 0 falha** — 120 s |
| build | PASS | 57 s |
| audit | PASS | 0 vulnerabilidades — 1 s |
| cobertura | PASS | **linhas 80,15% (piso 80%) / branches 61,37% (piso 61%)** — 151 s |

Baseline anterior (ABS06): 451 testes / 72 arquivos; cobertura 80,46% /
61,35%. Agora: 456 testes / 74 arquivos (+4 do store de canais, +1 do
wiring do worker); cobertura 80,15% / 61,37%. Meta 90/80 continua NÃO
atingida (distância: 9,85 p.p. linhas, 18,63 p.p. branches).

**Primeira rodada desta onda FALHOU
(`var/gates/gates-20261206T222036Z.*`) — OVERALL FAIL — e foi corrigida
nesta mesma tarefa (não escondida):**

| Verificação | Resultado | Causa |
|---|---|---|
| testes | FAIL | 1 teste falhou + 1 suíte falhou — colisões de porta (abaixo) |
| cobertura | FAIL | linhas 79,98% (piso 80%) — faltava 0,02 p.p. |

Correções aplicadas (ver (c) e notas abaixo):

1. **Minha colisão de porta (culpa minha):** meu teste novo usava PGlite
   na porta 5446, já usada por `tests/unit/pglite-persistence.test.ts` e
   por `tests/unit/abs03-prisma-cadence-lgpd.test.ts`. Em paralelo, o
   `pglite-persistence` falhou com `EADDRINUSE 127.0.0.1:5446`. Corrigido:
   meu teste foi para a porta dedicada **5447**; o teste novo do worker
   usa **5448**.
2. **Race pré-existente (não minha):** `tests/api/abs03-api.test.ts` e
   `tests/nexus/nexus-n10.test.ts` instanciavam `RedisMemoryServer` na
   MESMA porta fixa 6392; em paralelo, um falhava com `Port 6392 already
   in use`. Não disparou no gates da ABS06 (451/451) por timing. Corrigido:
   `nexus-n10` passou para a porta dedicada **6394**.
3. **Cobertura 79,98% → 80,15%:** o teste novo do wiring do worker (ver
   (c)) cobre o branch postgres de `resolveWorkerStores`, que estava
   descoberto; `channels-store.ts` já estava em 100% linhas / 92,68%
   branches.

**Armadilha de ambiente registrada:** rodar `npx vitest run` direto, sem
`REDISMS_SYSTEM_BINARY`, faz o `RedisMemoryServer` tentar baixar o binário
do Redis e o `beforeAll` estoura 60 s (`Hook timed out`) — mesmo com os
arquivos sozinhos. O gates exporta a variável (binário em
`~/workspace/Birthub-Growth-Office/redis-linux/redis-server`); o gates é
o corredor canônico da suíte.

## (b) `bgo-start.sh` corrigido (S14-O06)

Espelho do fix ABS06-T07 do `bgo-start.ps1`: o `.sh` lia
`WEB_PORT="${BGO_WEB_PORT:-4180}"` mas nunca o repassava ao vite
(`apps/web/package.json` fixa `--port 4180` em `dev` e `preview`).

**Achado na verificação (não estava no handoff):** a primeira versão do
fix usou `-- --port "$WEB_PORT"`, como o `.ps1`. Testado e REFUTADO: o
`--` chega ao vite, que ignora tudo depois dele — o vite subiu na 4180
mesmo com `-- --port 4182` (log `var/bgo-web.log` da tentativa). Sem o
`--`, o pnpm repassa os flags ao script e o último `--port` vence
(verificado: `vite --port 4180 --host 127.0.0.1 --port 4182 --host
127.0.0.1` sobe na 4182).

Fix final em `scripts/bgo-start.sh` (dev e prod):

```sh
pnpm --filter @bgo/web run dev --port "$WEB_PORT" --host 127.0.0.1
pnpm --filter @bgo/web run preview --port "$WEB_PORT" --host 127.0.0.1
```

**Prova:** stack parada e reiniciada com `BGO_API_PORT=4183
BGO_WEB_PORT=4182` — API health OK em 4183, web 200 em 4182, nada em
4180. Stack devolvida às portas padrão (API 4181 health postgres, web
4180 200).

**Observação registrada (não alterado):** o `.ps1` usa `--` (ABS06-T07) e
provavelmente tem o mesmo problema no Windows — verificar na homologação
Windows (B-WIN, ABS08). Não alterei o `.ps1` sem Windows para verificar.

## (c) PrismaChannelsStore — IMPLEMENTADO

**Problema:** os dry-runs de outreach do worker viviam em
`MemoryChannelsStore` (`packages/commercial/src/channels.ts`); a API
instanciava o seu próprio (`apps/api/src/app.ts:236`). Resultado: os
dry-runs do worker nunca eram visíveis pela API e nada sobrevivia a um
restart de qualquer processo.

**Implementação:**

1. **Schema** (`prisma/schema.prisma`, +49 linhas, só adições): 3 modelos
   novos — `ChannelDryRun` (payload Json completo, `sent` sempre false,
   `transport` "none", `mode` "dry-run", status, `blockedReason`),
   `ChannelMessageApproval` (preview, subject, templateKey/version,
   claimKeys, status, requestedBy/decidedBy, decidedAt) e
   `ChannelSuppression` (recipient normalizado, `@unique`).
2. **Migração** `prisma/migrations/20261206030000_abs07_channels_store/migration.sql`
   (8ª migração). `prisma migrate deploy`: 8/8 aplicadas; tabelas 38 → 42
   (3 novas + `_bgo_instance`, criada pelo seed da API). `prisma migrate
   status`: "Database schema is up to date!".
3. **Validação do SQL:** `prisma migrate diff --from-migrations
   --to-schema-datamodel` (shadow DB `bgo_shadow`, depois removido)
   retorna 8 `AlterTable` — **nenhum menciona Channel**. O diff é drift
   pré-existente em tabelas antigas (`@updatedAt`/`claimRefs`/
   `interactions` com `DROP DEFAULT`: Cadence, CommercialDraftHistory,
   CommercialIcpProfile, CommercialOfferItem, EmbeddingCache,
   OpportunityMemory, ...). Confirmado pelo `git diff`: o schema só ganhou
   as 49 linhas novas; o drift já existia. Não corrigido aqui (fora do
   escopo; registrado). Arquivo em `ABS07-T06/migrate-diff.sql`.
4. **Store** `packages/db/src/channels-store.ts` — `PrismaChannelsStore
   implements ChannelsStorePort` (mesmo padrão dos stores da onda12:
   `PrismaClient` injetável, default singleton; mappers Date ↔ ISO;
   recipient normalizado `trim().toLowerCase()`; `saveDryRun`/`saveApproval`
   por upsert). Exportado em `packages/db/src/index.ts`.
5. **Wiring API** (`apps/api/src/index.ts`): no branch postgres,
   `channelsStore = new PrismaChannelsStore(prismaStore.prisma)` e passado
   a `buildApp` (o default continua `MemoryChannelsStore` em modo memória).
6. **Wiring worker** (`apps/worker/src/index.ts`): `WorkerStores.channels:
   SupervisedChannels`; `resolveWorkerStores` devolve
   `SupervisedChannels(new PrismaChannelsStore(...))` no branch postgres
   e `SupervisedChannels(new MemoryChannelsStore())` em memória;
   `createWorker` aceita `channels?` e repassa aos dois
   `registerMissionHandlers`; o entrypoint passa `stores.channels` ao
   `DedicatedQueueSet.startWorkers` e ao `createWorker`.
7. **Helper de testes:** `tests/helpers/pglite-test-db.ts` — migração nova
   incluída na lista `MIGRATIONS` (sem isso os testes PGlite não criam as
   tabelas).

**Provas:**

- Testes novos — **5 passed / 0 failed**:
  - `tests/api/abs07-channels-store.test.ts` (porta PGlite 5447): dry-run
    persiste e é visível por outra instância do store (payload íntegro,
    `sent: false`, `transport: "none"`, `mode: "dry-run"`, isolamento por
    workspace); ciclo de aprovação pending → approved entre instâncias
    (com filtro por status); dry-run via `SupervisedChannels` visível pela
    outra instância; supressão global compartilhada e idempotente
    (normalização de caixa/espaços).
  - `tests/worker/abs07-channels-worker.test.ts` (porta PGlite 5448):
    `resolveWorkerStores()` com DATABASE_URL devolve `backend:
    "postgres"` e `channels` persistido; dry-run feito pelo `channels` do
    worker é lido por um `PrismaChannelsStore` independente (lado API).
- **E2E ao vivo** (`ABS07-T06/abs07-channels-e2e.mts`,
  `channels-e2e.log`): contra a API dev real (login owner, cookie de
  sessão): aprovação criada (201) → decidida approved (200) → dry-run de
  e-mail (200, `sent: false`) → `GET /api/channels/dry-runs` lista 1.
  Depois, um processo separado escreve um segundo dry-run direto no
  Postgres (simulando o worker) e a API lista **2 — incluindo o do
  worker**. Conferido no Postgres: `ChannelDryRun` 2 linhas,
  `ChannelMessageApproval` 1 linha, 8 migrations.
- `pnpm typecheck` exit 0; `pnpm lint` 0 erros / 0 warnings;
  `packages/db/src/channels-store.ts` com **100% linhas / 92,68%
  branches** de cobertura.

**O que NÃO mudou:** nenhuma rota, nenhum comportamento de dry-run
(`sent` continua sempre false, sem transporte, sem envio real); modo
memória continua o default quando não há Postgres (testes unitários e
`BGO_PERSISTENCE=memory` não foram afetados).

## Arquivos alterados (T06)

- `scripts/bgo-start.sh` (fix S14-O06)
- `prisma/schema.prisma`, `prisma/migrations/20261206030000_abs07_channels_store/migration.sql`
- `packages/db/src/channels-store.ts` (novo), `packages/db/src/index.ts`
- `apps/api/src/index.ts`, `apps/worker/src/index.ts`
- `tests/helpers/pglite-test-db.ts` (lista de migrations)
- `tests/api/abs07-channels-store.test.ts` (novo),
  `tests/worker/abs07-channels-worker.test.ts` (novo)
- `tests/nexus/nexus-n10.test.ts` (porta Redis 6392 → 6394 — race
  pré-existente)
- Evidências: `evidencias/ABSOLUTE/ABS07/ABS07-T06/` (este relatório,
  `abs07-channels-e2e.mts`, `channels-e2e.log`,
  `gates-20261206T224100Z.md|.json`, `migrate-diff.sql`)
