#!/bin/sh
# BGO — start no Linux (GENESIS G04). Espelho dos scripts .ps1 do Windows.
# Uso: sh scripts/bgo-start.sh [--dev] [--worker]
# Padrão (produção): usa o BUILD (pnpm build prévio):
#   API:  pnpm --filter @bgo/api run start:prod   (node dist, 127.0.0.1:4181)
#   Web:  pnpm --filter @bgo/web run preview      (dist, 127.0.0.1:4180)
# Grava PID files em var/ e aguarda o health da API. Recusa porta ocupada e
# bind não-loopback. Não imprime segredos.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VAR="$ROOT/var"
DEV=0; WORKER=0
for a in "$@"; do case "$a" in --dev) DEV=1;; --worker) WORKER=1;; *) echo "uso: $0 [--dev] [--worker]" >&2; exit 2;; esac; done

node --version >/dev/null 2>&1 || { echo "Node.js >= 20 não encontrado no PATH." >&2; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "pnpm não encontrado no PATH." >&2; exit 1; }
API_HOST="${BGO_API_HOST:-127.0.0.1}"
case "$API_HOST" in 127.0.0.1|localhost|::1) ;; *) echo "BGO_API_HOST deve ser loopback; recebido: $API_HOST" >&2; exit 1;; esac
API_PORT="${BGO_API_PORT:-4181}"; WEB_PORT="${BGO_WEB_PORT:-4180}"

port_busy() { # $1=porta; 0=ocupada (ss; fallback: probe HTTP, suficiente p/ 4180/4181)
  if command -v ss >/dev/null 2>&1; then ss -ltn "sport = :$1" 2>/dev/null | grep -q ":$1";
  else curl -fsS -m 1 "http://127.0.0.1:$1/" >/dev/null 2>&1; fi
}
if port_busy "$API_PORT"; then echo "Porta $API_PORT (API) já está em uso." >&2; exit 1; fi
if port_busy "$WEB_PORT"; then echo "Porta $WEB_PORT (Web) já está em uso." >&2; exit 1; fi

# ASCENSION S14 (A-S14-01): topologia do Redis embutido — o WORKER é o dono
# do Redis embutido (BGO_REDIS_EMBEDDED=1). Se o usuário pediu o embutido e
# ainda não há BGO_REDIS_URL, a API/Web passam a apontar para o Redis do
# worker (127.0.0.1:6387) e o worker é lançado SEM BGO_REDIS_URL no ambiente
# (senão a API tentaria subir um SEGUNDO Redis embutido na mesma porta 6387,
# falharia no bind e /api/missions/enqueue cairia para 503). Quando o usuário
# já definiu BGO_REDIS_URL (Redis externo), nada muda: todos conectam nele.
WORKER_OWNS_REDIS=0
if [ "$WORKER" -eq 1 ] && [ "${BGO_REDIS_EMBEDDED:-0}" = "1" ] && [ -z "${BGO_REDIS_URL:-}" ]; then
  export BGO_REDIS_URL="redis://127.0.0.1:6387"
  WORKER_OWNS_REDIS=1
fi

if [ "$DEV" -eq 0 ]; then
  [ -f "$ROOT/apps/api/dist/index.cjs" ] || { echo "Build ausente (apps/api/dist/index.cjs). Rode: pnpm build (ou use --dev)" >&2; exit 1; }
  [ -f "$ROOT/apps/web/dist/index.html" ] || { echo "Build ausente (apps/web/dist/index.html). Rode: pnpm build" >&2; exit 1; }
  if [ "$WORKER" -eq 1 ] && [ ! -f "$ROOT/apps/worker/dist/index.cjs" ]; then echo "Build do worker ausente. Rode: pnpm build" >&2; exit 1; fi
fi

mkdir -p "$VAR"
cd "$ROOT"
# ABS07-T06(b) [S14-O06, espelho do fix ABS06-T07 no .ps1]: o Web NÃO honra
# BGO_WEB_PORT sozinho — os scripts "dev"/"preview" fixam --port 4180.
# Os flags são repassados SEM "--": o pnpm repassa os flags ao script e o
# último --port vence (verificado: "vite --port 4180 --host 127.0.0.1
# --port 4182 --host 127.0.0.1" sobe na 4182). Com "--" NÃO funciona: o
# "--" chega ao vite, que ignora tudo depois dele (o vite subiu na 4180
# mesmo com "-- --port 4182" — log var/bgo-web.log da tentativa).
# Observação: o .ps1 usava "--" (ABS06-T07) com o mesmo problema — corrigido
# por leitura na ABS08-T01 (removido o "--", espelho deste fix); NÃO
# executado em Windows real (B-WIN).
if [ "$DEV" -eq 1 ]; then
  pnpm --filter @bgo/api run dev >"$VAR/bgo-api.log" 2>&1 & echo $! >"$VAR/bgo-api.pid"
  pnpm --filter @bgo/web run dev --port "$WEB_PORT" --host 127.0.0.1 >"$VAR/bgo-web.log" 2>&1 & echo $! >"$VAR/bgo-web.pid"
else
  pnpm --filter @bgo/api run start:prod >"$VAR/bgo-api.log" 2>&1 & echo $! >"$VAR/bgo-api.pid"
  pnpm --filter @bgo/web run preview --port "$WEB_PORT" --host 127.0.0.1 >"$VAR/bgo-web.log" 2>&1 & echo $! >"$VAR/bgo-web.pid"
fi
if [ "$WORKER" -eq 1 ]; then
  if [ "$DEV" -eq 1 ]; then SCRIPT=dev; else SCRIPT=start:prod; fi
  if [ "$WORKER_OWNS_REDIS" -eq 1 ]; then
    # Worker dono do embutido: sem BGO_REDIS_URL (resolveRedisUrl prefere a URL).
    env -u BGO_REDIS_URL BGO_REDIS_EMBEDDED=1 pnpm --filter @bgo/worker run "$SCRIPT" >"$VAR/bgo-worker.log" 2>&1 & echo $! >"$VAR/bgo-worker.pid"
  else
    pnpm --filter @bgo/worker run "$SCRIPT" >"$VAR/bgo-worker.log" 2>&1 & echo $! >"$VAR/bgo-worker.pid"
  fi
fi

i=0
while [ "$i" -lt 30 ]; do
  if curl -fsS -m 2 "http://127.0.0.1:$API_PORT/api/health" >/dev/null 2>&1; then
    echo "API pronta: $(curl -fsS -m 2 "http://127.0.0.1:$API_PORT/api/health")"
    echo "Web: http://127.0.0.1:$WEB_PORT  |  API: http://127.0.0.1:$API_PORT/api/health"
    exit 0
  fi
  sleep 1; i=$((i+1))
done
echo "API não ficou pronta (health) em 30s. Veja var/bgo-api.log" >&2; exit 1
