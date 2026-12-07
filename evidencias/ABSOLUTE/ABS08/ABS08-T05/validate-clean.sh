#!/bin/bash
# ABS08-T05 — validação de extração limpa (a partir de cópia limpa da árvore,
# mesmas exclusões do empacotamento S16; NÃO usa o zip — o zip só existe na T06).
# Passos: stage -> install -> generate offline -> build -> typecheck -> lint
#         -> testes -> start -> health -> login -> me -> stop.
# Uso: bash evidencias/ABSOLUTE/ABS08/ABS08-T05/validate-clean.sh
# Saída: log em evidencias/ABSOLUTE/ABS08/ABS08-T05/validate-clean.log
set -u
export PATH="$HOME/.local/bin:$PATH"
WORK=~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office
# ABS08-T05 (revisão pós I-ABS08-VM): stage em disco persistente, NÃO em /tmp
# (/tmp é tmpfs de 512 MB — a tentativa 1 falhou com "No space left on device"
# no `pnpm install`, pois o store foi para /tmp/.pnpm-store). Em /home/hatch o
# store padrão do pnpm (~/.local/share/pnpm/store) fica no mesmo filesystem e
# os hard links funcionam; 143 GB livres em 2026-12-07.
STAGE=/home/hatch/.bgo-clean-extract/Birthub-Growth-Office
OUTDIR="$WORK/evidencias/ABSOLUTE/ABS08/ABS08-T05"
mkdir -p "$OUTDIR"
LOG="$OUTDIR/validate-clean.log"
: > "$LOG"
say() { printf '%s\n' "$*" | tee -a "$LOG"; }
step() { # step <nome> <cmd...>
  local name="$1"; shift
  local t0 t1 rc
  t0=$(date +%s)
  say "### $name — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  "$@" >>"$LOG" 2>&1
  rc=$?
  t1=$(date +%s)
  if [ "$rc" -eq 0 ]; then say "### $name — PASS ($((t1-t0))s)"; else say "### $name — FAIL (exit $rc, $((t1-t0))s)"; fi
  return "$rc"
}
OVERALL=0
fail() { OVERALL=1; say "### $1 — FAIL (registrado, seguindo para os próximos passos quando possível)"; }

say "ABS08-T05 — validação de extração limpa — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
say "stage: $STAGE"
df -h "$STAGE" /tmp 2>/dev/null | tee -a "$LOG" || true

# 1. stage limpo (rsync com as exclusões do empacotamento)
rm -rf /home/hatch/.bgo-clean-extract
mkdir -p "$STAGE"
if ! rsync -a --delete \
  --exclude 'node_modules' --exclude 'dist' --exclude 'var' \
  --exclude 'coverage' --exclude '.git' --exclude '.env' \
  "$WORK/" "$STAGE/" >>"$LOG" 2>&1; then fail "stage"; fi
say "stage: $(find "$STAGE" -type f | wc -l) arquivos copiados"
cd "$STAGE" || exit 2

# 2. install
step "install" pnpm install --frozen-lockfile || fail "install"
# 3. generate offline
step "generate-offline" pnpm db:generate:offline || fail "generate-offline"
# 4. build
step "build" pnpm build || fail "build"
# 4b. migrate-pglite — passo documentado no README ("Instalação e operação"):
# sem ele, o PGlite embutido sobe VAZIO e o PrismaStore.init() falha
# ("The table public.Workspace does not exist") → a API cai para memória
# volátil, sem arquivo de senha e sem login (foi o que aconteceu na
# tentativa 2 da T05). A API NÃO aplica migrations sozinha.
step "migrate-pglite" pnpm db:migrate:pglite || fail "migrate-pglite"
# 5. typecheck
step "typecheck" pnpm typecheck || fail "typecheck"
# 6. lint
step "lint" pnpm lint || fail "lint"
# 7. testes (exige REDISMS_SYSTEM_BINARY p/ as 7 suítes BullMQ — bloqueio
# B-ABS02-03, documentado em README.md:83 e docs/gates.md:68; sem ele, os
# beforeAll de redis-memory-server expiram em 60 s. Tentativa 1 da T05
# falhou exatamente assim: 7 suites, "Hook timed out in 60000ms".)
if [ -z "${REDISMS_SYSTEM_BINARY:-}" ]; then
  for cand in "$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server"; do
    if [ -x "$cand" ]; then REDISMS_SYSTEM_BINARY="$cand"; break; fi
  done
  export REDISMS_SYSTEM_BINARY="${REDISMS_SYSTEM_BINARY:-}"
fi
say "REDISMS_SYSTEM_BINARY=$REDISMS_SYSTEM_BINARY"
step "testes" pnpm test || fail "testes"
grep -aE "Test Files|Tests " "$LOG" | tail -2 | tee -a "$LOG"

# 8. start -> health -> login -> me -> stop
# O caminho out-of-box (sem .env/DATABASE_URL) usa o PGlite embutido na
# porta 5437 (.env.example). O Postgres real 17.5 da infra de validação
# ocupa a 5437 — sem pará-lo, o PGlite falha com EADDRINUSE e a API cai
# para memória volátil (sem arquivo de senha, sem login — foi o que
# aconteceu na tentativa 1 da T05). Por isso o PG real é parado antes do
# start e religado depois do stop; nada além da infra local é tocado.
PG_CTL=/home/bgo/pg17/bin/pg_ctl
PG_DATA=/home/bgo/bgo-pgdata
say "### pg-real-stop — parando Postgres 5437 p/ o PGlite embutido assumir a porta"
su - bgo -c "$PG_CTL -D $PG_DATA stop" >>"$LOG" 2>&1 || true
sleep 2
if node -e "require('node:net').connect(5437,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" 2>/dev/null; then
  say "pg-real-stop: porta 5437 AINDA ocupada (FAIL — start pode cair p/ memória)"; OVERALL=1
else
  say "pg-real-stop: porta 5437 livre"
fi
say "### start — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
export BGO_REDIS_URL="redis://127.0.0.1:6387"
./scripts/bgo-start.sh >>"$LOG" 2>&1
rc=$?
if [ "$rc" -ne 0 ]; then fail "start"; else say "### start — PASS"; fi
sleep 2
HEALTH=$(curl -fsS -m 5 http://127.0.0.1:4181/api/health 2>&1)
rc=$?
say "health: exit=$rc body=$HEALTH"
[ "$rc" -ne 0 ] && fail "health"
PASSFILE="$STAGE/var/bgo-admin-initial-password.txt"
if [ -f "$PASSFILE" ]; then
  OWNER_PASS=$(sed -n '2p' "$PASSFILE")
  say "password-file: existe (0600), 2 linhas; senha NÃO registrada no log"
  LOGIN_JSON=$(curl -fsS -m 10 -X POST http://127.0.0.1:4181/api/auth/login \
    -H 'Content-Type: application/json' \
    -d "{\"email\":\"owner@bgo.local\",\"password\":\"$OWNER_PASS\"}" 2>&1)
  rc=$?
  say "login: exit=$rc"
  if [ "$rc" -eq 0 ]; then
    TOKEN=$(printf '%s' "$LOGIN_JSON" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).token||'')}catch(e){console.log('')}})")
    USERMAIL=$(printf '%s' "$LOGIN_JSON" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).user?.email||'')}catch(e){console.log('')}})")
    say "login: user=$USERMAIL token_presente=$([ -n "$TOKEN" ] && echo sim || echo nao)"
    if [ -n "$TOKEN" ]; then
      ME=$(curl -fsS -m 10 http://127.0.0.1:4181/api/auth/me -H "Authorization: Bearer $TOKEN" 2>&1)
      say "me: exit=$? body=$ME"
      WEB=$(curl -fsS -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:4180/ 2>&1)
      say "web preview: HTTP $WEB"
    else fail "login-token"; fi
  else fail "login"; fi
else
  say "password-file: AUSENTE em $PASSFILE"
  fail "password-file"
fi
say "### stop — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
./scripts/bgo-stop.sh >>"$LOG" 2>&1
say "### stop — exit $?"
sleep 2
if curl -fsS -m 2 http://127.0.0.1:4181/api/health >/dev/null 2>&1; then say "stop: API ainda responde (FAIL)"; OVERALL=1; else say "stop: API parada (PASS)"; fi
say "### pg-real-start — religando Postgres 5437"
su - bgo -c "$PG_CTL -D $PG_DATA -l /home/bgo/bgo-pglog/server.log -o '-p 5437 -h 127.0.0.1 -k /tmp' start" >>"$LOG" 2>&1
sleep 2
/home/bgo/pg17/bin/pg_isready -h 127.0.0.1 -p 5437 >>"$LOG" 2>&1 && say "pg-real-start: Postgres 5437 de volta (PASS)" || { say "pg-real-start: Postgres 5437 NÃO voltou (FAIL)"; OVERALL=1; }
say "ABS08-T05 — OVERALL: $([ "$OVERALL" -eq 0 ] && echo PASS || echo FAIL)"
exit "$OVERALL"
