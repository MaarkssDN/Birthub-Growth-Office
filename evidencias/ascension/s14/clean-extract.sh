#!/bin/bash
# ASCENSION S14 — validação de extração limpa (Linux) + prova SIGTERM (S13/A-S13-01).
# Uso: bash evidencias/ascension/s14/clean-extract.sh
# A senha de teste é gerada por execução, NUNCA escrita em log; o token de
# sessão também não é registrado (só campos seguros via jq).
set -u
SRC="$HOME/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido"
DST="$HOME/workspace/Birthub-Growth-Office/s14-clean-extract"
EV="$SRC/evidencias/ascension/s14"
export REDISMS_SYSTEM_BINARY="$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server"
export BGO_PRISMA_ENGINES_DIR="$HOME/workspace/Birthub-Growth-Office/prisma-engines-linux"
TEST_PASS="$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n' | head -c 24)"

step() { echo "=== S14 $1 — $(date -u +%H:%M:%S) ==="; }
fail() { echo "FALHOU: $1" >&2; exit 1; }

# ---------- 00. Windows: BLOQUEADO (sem Windows real aqui) ----------
step "00-windows-bloqueado"
{
  echo "SO:"; uname -a
  echo "powershell:"; command -v powershell || echo "powershell AUSENTE"
  echo "pwsh:"; command -v pwsh || echo "pwsh AUSENTE"
  echo "cmd.exe:"; command -v cmd.exe || echo "cmd.exe AUSENTE"
  echo "C: Windows:"; ls /mnt/c 2>&1 | head -2
  echo "Conclusão: sem Windows real neste VM — homologação Windows BLOQUEADA (B2)."
  echo "Os scripts .ps1 foram REVISADOS (leitura) e corrigidos pontualmente (A-S14-01/02),"
  echo "mas NÃO executados. Checklist de execução no Windows do Marcelo: s14/checklist-windows.md."
} > "$EV/00-windows-bloqueado.log" 2>&1
cat "$EV/00-windows-bloqueado.log"

# ---------- 01. Cópia descartável (sem node_modules/dist/var/.env) ----------
step "01-copia-descartavel"
rm -rf "$DST"
mkdir -p "$DST"
rsync -a --exclude node_modules --exclude dist --exclude var --exclude coverage --exclude .git --exclude "*.log" "$SRC/" "$DST/" > "$EV/01-copia.log" 2>&1 || fail "rsync"
{
  echo "--- verificação da cópia limpa ---"
  for p in var .env node_modules apps/api/dist apps/web/dist apps/worker/dist; do
    if [ -e "$DST/$p" ]; then echo "PRESENTE (ERRO): $p"; else echo "ausente (ok): $p"; fi
  done
  echo "arquivos copiados: $(find "$DST" -type f | wc -l)"
  echo "tamanho: $(du -sh "$DST" | cut -f1)"
} >> "$EV/01-copia.log" 2>&1
cat "$EV/01-copia.log"

# ---------- 02. install ----------
step "02-install"
cd "$DST" || fail "cd DST"
if ! pnpm install --prefer-offline > "$EV/02-install.log" 2>&1; then
  echo "install padrão falhou (ver 02-install.log) — tentando --ignore-scripts" | tee -a "$EV/02-install.log"
  pnpm install --ignore-scripts --prefer-offline >> "$EV/02-install.log" 2>&1 || fail "pnpm install"
  echo "INSTALADO VIA --ignore-scripts (postinstall do Prisma ignorado; generate offline no passo 03)" >> "$EV/02-install.log"
fi
tail -5 "$EV/02-install.log"

# ---------- 03. generate offline ----------
step "03-generate-offline"
pnpm db:generate:offline > "$EV/03-generate.log" 2>&1 || fail "generate offline"
tail -5 "$EV/03-generate.log"

# ---------- 04. build ----------
step "04-build"
pnpm build > "$EV/04-build.log" 2>&1 || fail "build"
tail -5 "$EV/04-build.log"

# ---------- 05. migrate PGlite ----------
step "05-migrate-pglite"
pnpm db:migrate:pglite > "$EV/05-migrate.log" 2>&1 || fail "migrate pglite"
tail -8 "$EV/05-migrate.log"

# ---------- 06. Prova SIGTERM no bundle da API (A-S13-01) ----------
step "06-sigterm-api"
BGO_ADMIN_PASSWORD="$TEST_PASS" node apps/api/dist/index.cjs > "$EV/06-sigterm-api.log" 2>&1 &
APIPID=$!
echo "API bundle PID $APIPID" > "$EV/06-sigterm.log"
OK=0
for _ in $(seq 1 30); do
  if curl -fsS -m 2 "http://127.0.0.1:4181/api/health" >/dev/null 2>&1; then OK=1; break; fi
  sleep 1
done
[ "$OK" = 1 ] || { kill -9 $APIPID 2>/dev/null; fail "API não subiu para o teste SIGTERM"; }
echo "health OK; enviando SIGTERM ao PID $APIPID..." >> "$EV/06-sigterm.log"
T0=$(date +%s%N)
kill -TERM $APIPID
EXITED=0
for _ in $(seq 1 100); do
  if ! kill -0 $APIPID 2>/dev/null; then EXITED=1; break; fi
  sleep 0.1
done
T1=$(date +%s%N)
ELAPSED_MS=$(( (T1 - T0) / 1000000 ))
if [ "$EXITED" = 1 ]; then
  wait $APIPID; CODE=$?
  echo "API encerrou após SIGTERM em ${ELAPSED_MS}ms, exit code $CODE" >> "$EV/06-sigterm.log"
  [ "$CODE" = 0 ] && echo "SIGTERM: PASS (exit 0 em ${ELAPSED_MS}ms)" >> "$EV/06-sigterm.log" || echo "SIGTERM: exit code $CODE (esperado 0)" >> "$EV/06-sigterm.log"
else
  kill -9 $APIPID 2>/dev/null; wait $APIPID 2>/dev/null
  echo "SIGTERM: FALHOU — processo não encerrou em 10s (precisou SIGKILL)" >> "$EV/06-sigterm.log"
fi
sleep 1
curl -fsS -m 2 "http://127.0.0.1:4181/api/health" >/dev/null 2>&1 && echo "ERRO: porta 4181 ainda responde" >> "$EV/06-sigterm.log" || echo "porta 4181 livre após SIGTERM (ok)" >> "$EV/06-sigterm.log"
cat "$EV/06-sigterm.log"

# ---------- 07. Stack completa via bgo-start.sh --worker ----------
step "07-stack-completa"
BGO_ADMIN_PASSWORD="$TEST_PASS" BGO_REDIS_EMBEDDED=1 sh scripts/bgo-start.sh --worker > "$EV/07-start.log" 2>&1 || { echo "--- logs ---"; tail -20 var/bgo-api.log var/bgo-worker.log 2>/dev/null; fail "bgo-start.sh --worker"; }
cat "$EV/07-start.log"
{
  echo "--- health ---"
  curl -fsS -m 3 "http://127.0.0.1:4181/api/health" | jq .
  echo "--- login owner (token NUNCA registrado) ---"
  TOKEN="$(curl -fsS -m 5 -X POST "http://127.0.0.1:4181/api/auth/login" -H 'Content-Type: application/json' -d "{\"email\":\"owner@bgo.local\",\"password\":\"$TEST_PASS\"}" | jq -r .token)"
  [ -n "$TOKEN" ] && [ "$TOKEN" != "null" ] && echo "login: OK (token obtido, não registrado)" || echo "login: FALHOU"
  echo "--- /me ---"
  curl -fsS -m 3 "http://127.0.0.1:4181/api/auth/me" -H "Authorization: Bearer $TOKEN" | jq '{user}'
  echo "--- /api/ops/health (worker heartbeat) ---"
  curl -fsS -m 3 "http://127.0.0.1:4181/api/ops/health" -H "Authorization: Bearer $TOKEN" | jq .
  echo "--- /api/queue/status (antes) ---"
  curl -fsS -m 3 "http://127.0.0.1:4181/api/queue/status" -H "Authorization: Bearer $TOKEN" | jq .
  echo "--- enqueue noop + demo-flow ---"
  curl -fsS -m 5 -X POST "http://127.0.0.1:4181/api/missions/enqueue" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"type":"noop","payload":{}}' | jq '{queued, jobId, status}'
  curl -fsS -m 5 -X POST "http://127.0.0.1:4181/api/missions/enqueue" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"type":"demo-flow","payload":{}}' | jq '{queued, jobId, status}'
  echo "--- aguardando conclusão (até 20s) ---"
  DONE=0
  ST=""
  for _ in $(seq 1 20); do
    ST="$(curl -fsS -m 3 "http://127.0.0.1:4181/api/queue/status" -H "Authorization: Bearer $TOKEN")"
    # ASCENSION S14 (correção do driver): o formato é counts.main.completed,
    # não .completed no topo — a 1ª rodada leu o caminho errado e declarou
    # "não concluído" mesmo com o worker tendo concluído os jobs.
    C="$(echo "$ST" | jq -r '.counts.main.completed // .completed // 0')"
    if [ "${C:-0}" -ge 2 ]; then DONE=1; echo "$ST" | jq .; break; fi
    sleep 1
  done
  [ "$DONE" = 1 ] && echo "WORKER: 2/2 jobs concluídos (PASS)" || { echo "WORKER: jobs NÃO concluídos em 20s — último queue/status:"; echo "$ST" | jq .; }
  echo "--- web :4180 (proxy/build) ---"
  curl -fsS -m 5 -o /tmp/bgo-s14-web.html -w "HTTP %{http_code}, %{size_download} bytes\n" "http://127.0.0.1:4180/"
  grep -o "<title>[^<]*</title>" /tmp/bgo-s14-web.html | head -1
  grep -c "id=\"root\"" /tmp/bgo-s14-web.html | xargs echo "ocorrências de id=root:"
  echo "--- evidências nos logs dos serviços ---"
  echo "API 'fila de missões ativa': $(grep -c 'fila de missões ativa' var/bgo-api.log)"
  echo "Worker 'Redis embutido ativo': $(grep -c 'Redis embutido ativo' var/bgo-worker.log)"
  echo "Worker 'BullMQ ativo': $(grep -c 'BullMQ ativo' var/bgo-worker.log)"
  echo "Worker 'demo-flow concluído': $(grep -c 'demo-flow concluído' var/bgo-worker.log)"
  echo "API '[bgo-worker]' indevido (deve ser 0): $(grep -c '\[bgo-worker\]' var/bgo-api.log)"
} > "$EV/07-probes.log" 2>&1
cat "$EV/07-probes.log"

# ---------- 08. stop ----------
step "08-stop"
sh scripts/bgo-stop.sh --worker > "$EV/08-stop.log" 2>&1
{
  echo "--- portas após stop (probe TCP, não HTTP — 6387 é Redis/RESP) ---"
  tcp_open() { (echo > /dev/tcp/127.0.0.1/$1) >/dev/null 2>&1; }
  for p in 4180 4181 6387; do
    if tcp_open $p; then echo "porta $p AINDA escutando (ERRO)"; else echo "porta $p livre (ok)"; fi
  done
  echo "--- processos bgo restantes ---"
  ps aux | grep -i "s14-clean-extract" | grep -v grep || echo "nenhum processo da extração limpa rodando (ok)"
} >> "$EV/08-stop.log" 2>&1
cat "$EV/08-stop.log"

# ---------- 09. limpeza da cópia descartável ----------
step "09-limpeza"
du -sh "$DST"
rm -rf "$DST"
echo "cópia descartável removida: $DST"
echo "S14 EXTRAÇÃO LIMPA CONCLUÍDA — ver logs em $EV"
