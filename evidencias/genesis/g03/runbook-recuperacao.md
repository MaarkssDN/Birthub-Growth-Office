# Runbook de recuperação — Birthub Growth Office (GENESIS G03)

## Modos de persistência (qual é o seu?)

| Modo | Onde está o dado | Perda em crash | Backup |
|---|---|---|---|
| Memória (`BGO_PERSISTENCE=memory`) | RAM do processo da API | TOTAL desde o último backup | `POST /api/admin/backup` (owner) |
| PGlite (padrão sem `DATABASE_URL`) | `./var/pglite` | Nenhuma (disco) | `scripts/bgo-backup.mjs` |
| Postgres real (`DATABASE_URL`) | Servidor Postgres | Nenhuma (disco) | `pg_dump` ou `bgo-backup.mjs` contra o dataDir parado |

Verifique o modo: `GET /api/health` → `persistence` + `mode`.

## Recuperação rápida (ordem de tentativa)

### 1. API não sobe / estado sumiu em modo memória
1. O estado em memória NÃO volta sozinho. Restaure o último backup:
   `POST /api/admin/restore` com `{ "envelope": <backup>, "confirm": true }` (owner).
2. Sem backup: o estado está perdido — recrie a partir da captura/CSV
   (`POST /api/scout/import`) e re-aprove o que for necessário. Não invente dados.

### 2. PGlite / Postgres — restaurar backup de dataDir
1. **Pare a API** (o backup/restore recusa com API viva — é proposital).
2. `node scripts/bgo-backup.mjs list` — escolha um backup ÍNTEGRO.
3. `node scripts/bgo-backup.mjs restore ./var/backups/<backup> [--data-dir ./var/pglite]`
   — o dataDir atual é preservado em `<dataDir>.pre-restore-<ts>` antes de tudo.
4. Suba a API e confira `GET /api/health` + um `GET /api/leads`.
5. Se o restore falhar, o snapshot prévio é o seu dataDir antigo — renomeie de volta.

### 3. Backup de rotina (PGlite)
1. Pare a API.
2. `node scripts/bgo-backup.mjs backup [--out ./var/backups]`
3. `node scripts/bgo-backup.mjs verify ./var/backups/<backup>`
4. Suba a API. Guarde o backup fora da máquina (o diretório contém hashes de senha).

### 4. Backup de rotina (modo memória)
1. `POST /api/admin/backup` (owner) e salve o JSON com permissão 0600.
2. Para restaurar: `POST /api/admin/restore` com `{envelope, confirm:true}`.

## O que NUNCA fazer

- Nunca copiar `./var/pglite` com a API rodando (cópia inconsistente).
- Nunca apagar o dataDir sem backup prévio (o restore faz o snapshot sozinho).
- Nunca versionar/committar `./var/`, `.env` ou backups (contêm hashes de senha).
- Nunca rodar `prisma migrate deploy` contra PGlite (P1001 — incompatibilidade do
  schema-engine com o socket do PGlite 0.3.7; ver G03-T04). Migrations contra
  Postgres real: `pnpm db:migrate` (Windows) ou `prisma migrate deploy` com
  `DATABASE_URL` do Postgres real.
- Nunca restaurar backup de outro workspace (o restore recusa; o PrismaStore
  também recusa banco com `_bgo_instance` de outro slug).

## Contatos de escalonamento

- Orquestrador Humano: Marcelo (decide G7; aprova qualquer ativação fora do
  modo SIMULAÇÃO). Auditoria independente (G4) é externa à GENESIS.
