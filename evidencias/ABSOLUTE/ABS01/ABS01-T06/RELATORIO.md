# ABS01-T06 — Disponibilidade de infra local (Postgres 16 + Redis 7.4.0)

Data: 2026-12-06. Executor-coordenador ABS01.

## Postgres 16 — FUNCIONA

- `psql (PostgreSQL) 16.15`, `pg_isready 16.15`.
- Cluster `main` (porta 5432, online) **já existia** — não é do BGO, não foi tocado.
- Cluster **`bgo` criado nesta onda**: `pg_createcluster 16 bgo --port 5437`
  (exit 0), `pg_ctlcluster 16 bgo start` (exit 0).
  - `pg_lsclusters`: `16 bgo 5437 online postgres /var/lib/postgresql/16/bgo`.
  - `pg_isready -h 127.0.0.1 -p 5437`: **accepting connections**.
  - `listen_addresses` padrão do cluster (localhost); porta 5437 = porta BGO.
- Bancos criados: `bgo` e `bgo_abs01` (via socket local, auth trust).
- Role **`bgo`** (LOGIN, senha local `bgo-local-abs01` — senha de
  desenvolvimento local, só dados sintéticos; trocar antes de qualquer uso
  fora desta VM): dono de `bgo_abs01`.
- Prova via TCP 127.0.0.1:5437 com a role `bgo`:
  `SELECT version()` → `PostgreSQL 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)`;
  `CREATE TABLE / INSERT / SELECT / DROP TABLE` → todos OK.
- Incidente de operação (não é defeito do projeto): `sudo -u postgres psql
  -h 127.0.0.1` **trava pedindo senha** (auth host = scram-sha-256; o socket
  local é trust, o TCP exige senha). Três comandos `sudo … psql -h 127.0.0.1`
  ficaram pendurados e foram encerrados com `pkill`. **Usar sempre o socket
  local (`-h /var/run/postgresql`) para administração, ou `PGPASSWORD` com a
  role `bgo` para TCP.**

## Redis 7.4.0 — FUNCIONA

- Binário: `~/workspace/Birthub-Growth-Office/redis-linux/redis-server`
  (`Redis server v=7.4.0`).
- Instância de prova subida nesta onda: `127.0.0.1:6387`, bind loopback,
  `--daemonize yes`, dados em `/tmp/abs01-redis/` (efêmero).
- Provas: `PING` → `PONG`; `SET bgo:abs01:probe ok` → `OK`;
  `GET` → `ok`; `DEL` → `1`; `INFO server` → `redis_version:7.4.0`,
  `tcp_port:6387`.
- `redis-cli` **não** está em `redis-linux/` — está em
  `redis-linux/redis-7.4.0/src/redis-cli`.
- A instância de prova fica rodando para a ABS06 reutilizar ou parar
  (PID em `/tmp/abs01-redis/redis.pid`); a ABS06 deve subir a sua própria
  instância persistente e documentada.

## O que NÃO foi feito aqui (fica para a ABS06)

- `prisma migrate deploy` contra o Postgres real (bloqueio B1/P1001 era
  contra PGlite; a homologação real é tarefa ABS06-T01).
- Conexão da API/Worker ao Postgres real (o projeto usa PGlite por padrão).
- Nenhuma homologação foi simulada: tudo acima foi executado de verdade,
  com comandos e saídas registrados.

## Para a ABS06

Script reutilizável: `infra-bgo.sh` neste diretório
(`start|stop|status` do cluster `bgo:5437` + Redis `6387`).
Conexão: `postgresql://bgo:bgo-local-abs01@127.0.0.1:5437/bgo`
(só loopback, só sintético).

## Veredito T06

**VALIDADA.** Postgres 16 real em 5437 e Redis 7.4.0 real em 6387, ambos em
loopback, ambos provados com leitura/escrita.
