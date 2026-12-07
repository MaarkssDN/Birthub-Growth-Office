# GENESIS G03 — Persistência, backup e recuperação (relatório)

Data: 2026-12-06. Logs: `evidencias/genesis/g03/`.

## T01 — Inventário de persistência

| Camada | Estado |
|---|---|
| Store in-memory (`packages/commercial/src/store.ts`) | Volátil, single-process; 10 Maps + `steps[]` + `auditLog[]`; mesma superfície `StorePort` do PrismaStore |
| PrismaStore (`packages/db/src/store.ts` + `scout-store.ts` + `onda12-stores.ts`) | PostgreSQL via Prisma Client 6.19.3 (gerado na G02); guarda `_bgo_instance` (tabela-marca) e recusa banco de outro workspace |
| PGlite embutido (`packages/db/src/pglite-server.ts`) | Postgres real em WASM; dataDir `./var/pglite`; socket TCP 127.0.0.1:5437; `startPglite`/`stopPglite`; usado quando não há `DATABASE_URL` |
| Redis/BullMQ (`apps/worker/src/persistent-queue.ts`) | Especificado; BullMQ real só com Redis (local 7.4.0 compilado neste VM; Memurai no Windows) |
| Schema Prisma | 29 models; 4 migrations (649 linhas SQL); nenhuma das ondas 13/14/15 |

## T02 — Backup/restore do estado in-memory — IMPLEMENTADO

- `Store.exportState()` / `importState()` (`packages/commercial/src/store.ts`):
  envelope `bgo-state-backup-v1` com `exportedAt`, `workspaceSlug` e SHA-256 do JSON
  canônico (chaves ordenadas). O restore verifica formato + workspace + SHA **antes**
  de tocar no estado e faz swap atômico no processo. Sessões NÃO entram no backup
  (não ressuscitam sessões revogadas). O backup contém hashes scrypt — tratar como segredo.
- Rotas admin (`apps/api/src/app.ts`): `POST /api/admin/backup` e
  `POST /api/admin/restore` — owner apenas (403 para outros papéis, 401 sem sessão),
  só em modo memória (409 em modo Postgres, com orientação para o script), restore
  exige `{envelope, confirm:true}`, tudo auditado (`admin.backup`/`admin.restore`).
- Testes: `tests/unit/backup-restore.test.ts` (6 testes) e
  `tests/api/admin-backup.test.ts` (4 testes) — round-trip, adulteração (SHA),
  workspace errado, formato desconhecido, sessões excluídas, RBAC e guarda de modo.
- `scripts/bgo-backup.mjs` (PGlite): backup/restore/list/verify com `manifest.json`
  (SHA-256 por arquivo), lock exclusivo com detecção de stale lock, **recusa quando
  a API está viva** (cópia de banco ativo é inconsistente) e snapshot prévio
  obrigatório no restore. Drill executado — ver T08.

## T03 — Setup nunca sobrescreve dados; backup prévio antes de substituição destrutiva

- `PrismaStore.init()` verifica a tabela-marca `_bgo_instance` e recusa banco de
  outro workspace; `seedStaticData()` é idempotente (só cria owner se inexistente).
- `scripts/bgo-backup.mjs restore` SEMPRE copia o dataDir atual para
  `<dataDir>.pre-restore-<ts>` antes de substituir (verificado no drill: snapshot
  criado). Não existe `--no-snapshot`.
- `scripts/prisma-safe-generate.mjs` (Windows) só encerra processos Node do próprio
  repo que bloqueiam a DLL do Prisma; nunca processos externos (revisado, sem alteração).

## T04 — Migrations: `prisma migrate deploy` BLOQUEADO neste VM (com evidência)

- Tentativas (logs `migrate-deploy-pglite*.log`): contra PGlite embutido (portas
  5447/5448/5449), com `PRISMA_SCHEMA_ENGINE_BINARY` local:
  - `prisma migrate deploy` → `P1001: Can't reach database server at 127.0.0.1:PORT`
    (reproduzido 3× em 2 execuções, exit 1). O mesmo socket aceita o Prisma Client
    (libquery `.so.node`) normalmente — a incompatibilidade é do schema-engine
    (Rust) com o socket server experimental do PGlite 0.3.7.
  - Uma execução abortou antes com o erro de fetch do CLI (phone-home flaky do proxy).
- `prisma validate`: mesmo bloqueio do CLI (tenta baixar engines via fetch do Node).
- Validação alternativa REAL (não simulação): as 4 migrations são aplicadas por SQL
  direto via `pg.db.exec` nos testes (G140/G141, G164, persistent, pglite-persistence)
  e os stores operam sobre o schema resultante — 649 linhas SQL aplicadas com
  sucesso repetidas vezes, inclusive no smoke manual. O schema também foi parseado
  com sucesso pelo `prisma generate` (G02).
- Próximo passo: rodar `prisma migrate deploy` contra Postgres real (Windows, Onda 04)
  ou em CI com Postgres — homologação pendente; sem Postgres real aqui, fica
  BLOQUEADO com evidência. **Nenhuma migration das ondas 13/14/15 existe** (G01-T02).

## T05 — Atomização, lockfiles, concorrência, stale locks, I/O

- In-memory: single-process por desenho; swap do restore é síncrono (sem await no
  meio). Concorrência Postgres: transações atômicas testadas (G140: 5 upserts
  concorrentes do mesmo CNPJ).
- `bgo-backup.mjs`: lock exclusivo `<dataDir>.backup.lock` (PID + timestamp);
  stale lock (PID morto ou > 10 min) removido com aviso; lock de outro processo
  vivo aborta a operação. Verificação pós-cópia por SHA-256 (backup e restore).
- I/O: `cpSync` recursivo + `manifest.json`; restore verifica o manifest ANTES de
  tocar no dataDir atual.
- Incidente G02 (registrado aqui como lição de I/O): /tmp é tmpfs de 512 MB; dataDirs
  PGlite de teste (~28 MB cada) acumulavam até ENOSPC e derrubar 23 arquivos de
  teste. `tests/helpers/pglite-test-db.ts` agora remove o dataDir no stop.

## T06 — Originais preservados, sem .env real no pacote

- Original intacto (manifesto G01, 434 SHA-256); nenhum `.env` real na cópia
  (só `.env.example`, reorganizado na G02); `var/` (PGlite, backups, senha inicial)
  está no `.gitignore`; o backup do drill foi feito em /tmp e apagado após o teste.
- A senha em claro removida na G02 não aparece em nenhum arquivo da cópia
  (grep final: zero ocorrências).

## T07 — Recuperação de crash e volatilidade honesta

- Volatilidade do in-memory PROVADA por teste: `Store` novo nasce vazio
  (`tests/unit/backup-restore.test.ts`, "volatilidade honesta").
- Recuperação do PGlite PROVADA por teste: `tests/unit/pglite-persistence.test.ts`
  — lead criado, stop, restart no mesmo dataDir, lead presente.
- A API registra o modo no boot (`MOCK/memória` vs `postgres`) e o health expõe
  `persistence` + `aiMode` (G02). O modo memória é declarado, nunca apresentado
  como durável.
- Limite honesto: não há worker contínuo nem replicação; crash do processo em modo
  memória = perda total do estado desde o último backup (mitigação: rotas admin
  de backup + runbook).

## T08 — Runbook de recuperação e restore drill

- Runbook: `evidencias/genesis/g03/runbook-recuperacao.md`.
- Drill executado (log `backup-drill.log`):
  1. PGlite scratch com 1 lead (`Empresa Drill LTDA`) → stop.
  2. `bgo-backup.mjs backup` → 1126 arquivos, SHA-256 conferidos — OK.
  3. `list` → ÍNTEGRO; `verify` → ÍNTEGRO.
  4. dataDir apagado → `restore` → OK; PGlite reiniciado: `LEADS_AFTER_RESTORE=1 Empresa Drill LTDA`.
  5. Segundo `restore` com dataDir existente → snapshot prévio criado
     (`/tmp/bgo-drill-pg.pre-restore-2026-12-06T04-19-13`) — OK.
  6. Teste negativo: backup com API viva → RECUSADO com mensagem explícita (API
     em memória em 127.0.0.1:4181, health honesto conferido ao vivo).
  7. Limpeza: dataDirs e backups do drill apagados de /tmp.
- Matriz de riscos G03: R-G03-01 migrate deploy sem Postgres real (BLOQUEADO);
  R-G03-02 modo memória sem backup automático (mitigado por rotas admin + runbook,
  sem agendamento — sem cron neste escopo); R-G03-03 backup contém hashes scrypt
  (tratar como segredo); R-G03-04 /tmp tmpfs 512 MB (testes limpam dataDir).
