#!/bin/bash
# infra-bgo-pg17.sh — Postgres 17.5 + Redis 7.4.0 para o Birthub Growth Office.
# Substitui evidencias/ABSOLUTE/ABS01/ABS01-T06/infra-bgo.sh, que usava
# `pg_ctlcluster 16` (inexistente nesta VM). NÃO edite o script da ABS01:
# ele é evidência histórica; este é o script vigente a partir da ABS05.
#
# INCIDENTE B-ABS04-01 (registrado na ABS04, troca de VM): o cluster
# Postgres 16 sumiu; o cluster atual é o Postgres 17.5, instalado como
# usuário `bgo` (binários em /home/bgo/pg17/bin, data dir
# /home/bgo/bgo-pgdata, log /home/bgo/bgo-pglog/server.log), porta 5437.
# Versão anterior: 16.15 (cluster Debian `bgo`, pg_ctlcluster) → atual: 17.5.
# Redis 7.4.0 continua no binário local (redis-linux), porta 6387.
#
# Uso: ./scripts/infra-bgo-pg17.sh start|stop|status
# Loopback apenas; dados sintéticos apenas. Senha local de desenvolvimento.
set -u

PG_BIN=/home/bgo/pg17/bin
PG_DATA=/home/bgo/bgo-pgdata
PG_LOG=/home/bgo/bgo-pglog/server.log
PG_PORT=5437
PG_USER=bgo
PGPASSWORD_BGO='bgo-local-abs01'

REDIS_BIN="$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server"
REDIS_CLI="$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-7.4.0/src/redis-cli"
REDIS_DIR=/tmp/bgo-redis
REDIS_PORT=6387

pg_as_bgo() {
  # O cluster pertence ao usuário bgo; roda pg_ctl como ele quando possível.
  if [ "$(id -un)" = "bgo" ]; then
    "$@"
  elif command -v sudo >/dev/null 2>&1; then
    sudo -u bgo "$@"
  elif command -v runuser >/dev/null 2>&1; then
    runuser -u bgo -- "$@"
  else
    echo "AVISO: não foi possível trocar para o usuário bgo (sem sudo/runuser); tentando direto (falha se o data dir não for seu)" >&2
    "$@"
  fi
}

case "${1:-status}" in
  start)
    mkdir -p /home/bgo/bgo-pglog "$REDIS_DIR"
    if "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PG_PORT" >/dev/null 2>&1; then
      echo "postgres 17.5 (127.0.0.1:$PG_PORT) já online"
    else
      pg_as_bgo "$PG_BIN/pg_ctl" -D "$PG_DATA" -l "$PG_LOG" -o "-p $PG_PORT -h 127.0.0.1 -k /tmp" start || echo "pg_ctl start retornou $?"
    fi
    if "$REDIS_CLI" -h 127.0.0.1 -p "$REDIS_PORT" ping 2>/dev/null | grep -q PONG; then
      echo "redis 7.4.0 (127.0.0.1:$REDIS_PORT) já online"
    else
      "$REDIS_BIN" --port "$REDIS_PORT" --bind 127.0.0.1 --daemonize yes --dir "$REDIS_DIR" --dbfilename bgo.rdb --save '' --appendonly no --pidfile "$REDIS_DIR/redis.pid" --logfile "$REDIS_DIR/redis.log"
    fi
    sleep 1
    "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PG_PORT"
    "$PG_BIN/psql" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d "$PG_USER" -tAc 'SELECT version();' 2>&1 | head -1
    "$REDIS_CLI" -h 127.0.0.1 -p "$REDIS_PORT" ping
    ;;
  stop)
    "$REDIS_CLI" -h 127.0.0.1 -p "$REDIS_PORT" shutdown nosave 2>/dev/null || echo "redis $REDIS_PORT já parado"
    pg_as_bgo "$PG_BIN/pg_ctl" -D "$PG_DATA" stop 2>&1 || echo "postgres já parado"
    ;;
  status)
    echo "--- postgres ---"
    "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PG_PORT"
    PGPASSWORD="$PGPASSWORD_BGO" "$PG_BIN/psql" -h 127.0.0.1 -p "$PG_PORT" -U "$PG_USER" -d "$PG_USER" -tAc 'SELECT version();' 2>&1 | head -1
    echo "--- redis ---"
    "$REDIS_CLI" -h 127.0.0.1 -p "$REDIS_PORT" ping 2>&1
    "$REDIS_CLI" -h 127.0.0.1 -p "$REDIS_PORT" info server 2>/dev/null | grep -E "redis_version|tcp_port"
    ;;
  *)
    echo "uso: $0 start|stop|status" >&2
    exit 2
    ;;
esac
