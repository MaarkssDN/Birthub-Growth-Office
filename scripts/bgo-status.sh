#!/bin/sh
# BGO — status/health no Linux (GENESIS G04). Espelho de scripts/bgo-status.ps1.
# Uso: sh scripts/bgo-status.sh — exit 1 se a API não responder.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VAR="$ROOT/var"
exit_code=0

show_proc() { # $1=nome $2=pidfile
  if [ ! -f "$2" ]; then echo "$1: parado (sem PID file)"; return 0; fi
  pid=$(head -n 1 "$2")
  if kill -0 "$pid" 2>/dev/null; then echo "$1: rodando (PID $pid)"; else echo "$1: PID file órfão (PID $pid morto)"; exit_code=1; fi
}
show_proc "API" "$VAR/bgo-api.pid"
show_proc "Web" "$VAR/bgo-web.pid"
show_proc "Worker" "$VAR/bgo-worker.pid"

if curl -fsS -m 3 "http://127.0.0.1:4181/api/health" 2>/dev/null; then echo; else echo "Health: API NÃO responde em http://127.0.0.1:4181/api/health"; exit_code=1; fi
exit "$exit_code"
