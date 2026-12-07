#!/bin/bash
# infra-bgo.sh — Postgres (cluster bgo:5437) + Redis 7.4.0 (6387) para a ABS06.
# Uso: ./infra-bgo.sh start|stop|status
# Loopback apenas; dados sintéticos apenas. Senha local de desenvolvimento.
set -u
REDIS_BIN=~/workspace/Birthub-Growth-Office/redis-linux/redis-server
REDIS_CLI=~/workspace/Birthub-Growth-Office/redis-linux/redis-7.4.0/src/redis-cli
REDIS_DIR=/tmp/bgo-redis
PGPASSWORD_BGO='bgo-local-abs01'
case "${1:-status}" in
  start)
    pg_ctlcluster 16 bgo start 2>&1 || echo "cluster bgo ja estava online ou falhou (ver pg_lsclusters)"
    mkdir -p "$REDIS_DIR"
    "$REDIS_BIN" --port 6387 --bind 127.0.0.1 --daemonize yes --dir "$REDIS_DIR" --dbfilename bgo.rdb --save '' --appendonly no --pidfile "$REDIS_DIR/redis.pid" --logfile "$REDIS_DIR/redis.log"
    sleep 1
    pg_isready -h 127.0.0.1 -p 5437
    "$REDIS_CLI" -h 127.0.0.1 -p 6387 ping
    ;;
  stop)
    "$REDIS_CLI" -h 127.0.0.1 -p 6387 shutdown nosave 2>/dev/null || echo "redis 6387 ja parado"
    pg_ctlcluster 16 bgo stop 2>&1 || echo "cluster bgo ja parado"
    ;;
  status)
    pg_lsclusters | grep -E "bgo|Cluster" ; pg_isready -h 127.0.0.1 -p 5437
    PGPASSWORD="$PGPASSWORD_BGO" psql -h 127.0.0.1 -p 5437 -U bgo -d bgo -c "SELECT 1 AS pg_tcp_ok;" 2>&1 | head -4
    "$REDIS_CLI" -h 127.0.0.1 -p 6387 ping 2>&1
    ;;
esac
