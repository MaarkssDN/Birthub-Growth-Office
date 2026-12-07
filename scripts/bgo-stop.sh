#!/bin/sh
# BGO — stop no Linux (GENESIS G04). Espelho de scripts/bgo-stop.ps1.
# Uso: sh scripts/bgo-stop.sh [--worker]
# Para API/Web (/--worker) pelo PID file em var/, só se o processo for do
# próprio repo (verifica a linha de comando antes de encerrar; nunca mata
# Node alheio). Encerra o grupo do processo para levar o filho node junto.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VAR="$ROOT/var"
WORKER=0
for a in "$@"; do case "$a" in --worker) WORKER=1;; *) echo "uso: $0 [--worker]" >&2; exit 2;; esac; done

stop_one() { # $1=nome $2=pidfile $3=trecho-obrigatório-da-linha-de-comando
  name=$1; pidfile=$2; must=$3
  [ -f "$pidfile" ] || { echo "$name: sem PID file (já parado?)."; return 0; }
  pid=$(head -n 1 "$pidfile")
  if [ -z "$pid" ] || ! kill -0 "$pid" 2>/dev/null; then echo "$name: PID $pid morto — removendo PID file."; rm -f "$pidfile"; return 0; fi
  cmd=$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)
  case "$cmd" in *"$must"*) ;; *) echo "$name: PID $pid não é deste repo — removendo PID file."; rm -f "$pidfile"; return 0;; esac
  # Encerra a árvore (pnpm → sh → node) para não deixar órfãos.
  kill_tree() {
    _p=$1
    if command -v pgrep >/dev/null 2>&1; then
      for _c in $(pgrep -P "$_p" 2>/dev/null); do kill_tree "$_c"; done
    fi
    kill "$_p" 2>/dev/null || true
  }
  kill_tree "$pid"
  sleep 1
  kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
  rm -f "$pidfile"
  echo "$name parado (PID $pid)."
}
stop_one "API" "$VAR/bgo-api.pid" "bgo/api"
stop_one "Web" "$VAR/bgo-web.pid" "bgo/web"
if [ "$WORKER" -eq 1 ]; then stop_one "Worker" "$VAR/bgo-worker.pid" "bgo/worker"; fi
echo "Stop concluído."
