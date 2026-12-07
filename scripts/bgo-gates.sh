#!/usr/bin/env bash
# bgo-gates.sh — Gates automatizados de qualidade (LOCAL e MANUAL).
#
# Roda, nesta ordem: typecheck, lint (com limite de warnings), testes,
# build, audit e cobertura; agrega o exit code e escreve relatório
# JSON + Markdown em var/gates/. Sem CI externo (bloqueio B5): o gate é
# executado por um humano, localmente, antes de qualquer entrega.
#
# Uso: ./scripts/bgo-gates.sh [--skip-coverage] [--max-warnings N]
#      [--report-dir DIR]
# Exit: 0 somente se TODAS as verificações bloqueantes passarem.
#
# Lição da ABS06-T02/T04 embutida: o script exporta REDISMS_SYSTEM_BINARY
# sozinho — sem ele, as 7 suítes BullMQ falham no hook beforeAll por
# timeout (bloqueio B-ABS02-03) e o gate falharia por motivo errado.
set -u
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

export PATH="$HOME/.local/bin:$PATH"
# Redis real (binário do redis-memory-server) — resolve em dois locais
# conhecidos; override via env REDISMS_SYSTEM_BINARY já exportado.
if [ -z "${REDISMS_SYSTEM_BINARY:-}" ]; then
  for cand in "$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server" \
              "$REPO_ROOT/../../Birthub-Growth-Office/redis-linux/redis-server"; do
    if [ -x "$cand" ]; then REDISMS_SYSTEM_BINARY="$cand"; break; fi
  done
  export REDISMS_SYSTEM_BINARY="${REDISMS_SYSTEM_BINARY:-}"
fi

MAX_WARNINGS=0             # ABS07-T05: lint zerado (0 erros / 0 warnings); gate bloqueia qualquer warning novo
COV_LINES_FLOOR=80       # piso = realidade medida na ABS06-T05 (80,46%)
COV_BRANCHES_FLOOR=61    # piso = realidade medida na ABS06-T05 (61,35%)
COV_LINES_META=90        # meta aspiracional (não bloqueia; distância é relatada)
COV_BRANCHES_META=80
SKIP_COVERAGE=0
REPORT_DIR="$REPO_ROOT/var/gates"
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-coverage) SKIP_COVERAGE=1; shift ;;
    --max-warnings) MAX_WARNINGS="$2"; shift 2 ;;
    --report-dir) REPORT_DIR="$2"; shift 2 ;;
    *) echo "uso: $0 [--skip-coverage] [--max-warnings N] [--report-dir DIR]" >&2; exit 2 ;;
  esac
done
mkdir -p "$REPORT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
LOG="$REPORT_DIR/gates-$STAMP.log"
JSON="$REPORT_DIR/gates-$STAMP.json"
MD="$REPORT_DIR/gates-$STAMP.md"
: > "$LOG"
say() { printf '%s\n' "$*" | tee -a "$LOG"; }
declare -A RESULT DETAIL

run_step() { # run_step <nome> <comando...>
  local name="$1"; shift
  local t0 t1 rc
  t0=$(date +%s)
  say "### $name — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  "$@" >>"$LOG" 2>&1
  rc=$?
  t1=$(date +%s)
  RESULT["$name"]=$rc
  DETAIL["$name"]="$((t1 - t0))s"
  if [ "$rc" -eq 0 ]; then say "### $name — PASS (${DETAIL[$name]})";
  else say "### $name — FAIL (exit $rc, ${DETAIL[$name]})"; fi
  return 0
}

# ---- Pré-requisito: Redis real 6387 (sem ele, os testes T02 são pulados
# e o total 451 vira 442 — o gate falharia por motivo errado). ----
if node -e "require('node:net').connect(6387,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" 2>/dev/null; then
  say "pré-requisito: Redis 127.0.0.1:6387 acessível"
  RESULT["pré-requisito"]=0
else
  say "pré-requisito FALHOU: Redis 127.0.0.1:6387 inacessível — suba o Redis antes do gate"
  RESULT["pré-requisito"]=1
fi
if [ -z "${REDISMS_SYSTEM_BINARY:-}" ] || [ ! -x "${REDISMS_SYSTEM_BINARY:-}" ]; then
  say "AVISO: REDISMS_SYSTEM_BINARY não resolvido — suítes BullMQ podem falhar no beforeAll (B-ABS02-03)"
else
  say "REDISMS_SYSTEM_BINARY=$REDISMS_SYSTEM_BINARY"
fi

# ---- 1. typecheck ----
run_step "typecheck" pnpm typecheck

# ---- 2. lint (0 erros; warnings <= MAX_WARNINGS) ----
LINT_LOG="$REPORT_DIR/lint-$STAMP.log"
t0=$(date +%s)
pnpm lint >"$LINT_LOG" 2>&1; rc=$?
t1=$(date +%s)
read -r LINT_ERRORS LINT_WARNINGS <<<"$(node -e '
const fs=require("node:fs");
const t=fs.readFileSync(process.argv[1],"utf8");
let e=0,w=0;
for (const m of t.matchAll(/(\d+) problems \((\d+) errors, (\d+) warnings\)/g)) { e+=+m[2]; w+=+m[3]; }
console.log(e+" "+w);' "$LINT_LOG")"
say "### lint — exit $rc, errors=$LINT_ERRORS warnings=$LINT_WARNINGS (limite $MAX_WARNINGS) ($((t1 - t0))s)"
if [ "$rc" -ne 0 ] || [ "$LINT_ERRORS" -gt 0 ] || [ "$LINT_WARNINGS" -gt "$MAX_WARNINGS" ]; then
  RESULT["lint"]=1
  say "### lint — FAIL"
else
  RESULT["lint"]=0
  say "### lint — PASS"
fi
DETAIL["lint"]="$((t1 - t0))s"
cat "$LINT_LOG" >> "$LOG"

# ---- 3. testes ----
run_step "testes" pnpm test
TESTS_LINE="$(grep -aE 'Tests +[0-9]+ passed' "$LOG" | tail -1 | tr -s ' ')"
say "testes: $TESTS_LINE"

# ---- 4. build ----
run_step "build" pnpm build

# ---- 5. audit (0 vulnerabilidades em qualquer severidade) ----
AUDIT_LOG="$REPORT_DIR/audit-$STAMP.log"
t0=$(date +%s)
pnpm audit >"$AUDIT_LOG" 2>&1; rc=$?
t1=$(date +%s)
if grep -qi "No known vulnerabilities found" "$AUDIT_LOG"; then
  AUDIT_SUMMARY="0 vulnerabilities"
else
  AUDIT_SUMMARY="$(grep -aiE 'vulnerabilit' "$AUDIT_LOG" | head -3 | tr '\n' ' ')"
fi
say "### audit — exit $rc, $AUDIT_SUMMARY ($((t1 - t0))s)"
if [ "$rc" -ne 0 ]; then RESULT["audit"]=1; say "### audit — FAIL"; else RESULT["audit"]=0; say "### audit — PASS"; fi
DETAIL["audit"]="$((t1 - t0))s"
cat "$AUDIT_LOG" >> "$LOG"

# ---- 6. cobertura (pisos bloqueiam; meta 90/80 só é relatada) ----
if [ "$SKIP_COVERAGE" -eq 1 ]; then
  say "### cobertura — PULADA (--skip-coverage)"
  RESULT["cobertura"]="skip"
else
  COV_LOG="$REPORT_DIR/coverage-$STAMP.log"
  t0=$(date +%s)
  pnpm coverage >"$COV_LOG" 2>&1; rc=$?
  t1=$(date +%s)
  cat "$COV_LOG" >> "$LOG"
  if [ "$rc" -ne 0 ]; then
    RESULT["cobertura"]=1
    say "### cobertura — FAIL (a execução falhou, exit $rc)"
  else
    read -r COV_LINES COV_BRANCHES <<<"$(node -e '
const s=require("./coverage/coverage-summary.json").total;
console.log(s.lines.pct+" "+s.branches.pct);')"
    say "### cobertura — linhas ${COV_LINES}% (piso ${COV_LINES_FLOOR}%, meta ${COV_LINES_META}%) | branches ${COV_BRANCHES}% (piso ${COV_BRANCHES_FLOOR}%, meta ${COV_BRANCHES_META}%)"
    if node -e "process.exit((${COV_LINES}>=${COV_LINES_FLOOR} && ${COV_BRANCHES}>=${COV_BRANCHES_FLOOR}) ? 0 : 1)"; then
      RESULT["cobertura"]=0
      say "### cobertura — PASS (pisos mantidos; distância p/ meta: linhas $(node -e "console.log((${COV_LINES_META}-${COV_LINES}).toFixed(2))") p.p., branches $(node -e "console.log((${COV_BRANCHES_META}-${COV_BRANCHES}).toFixed(2))") p.p.)"
    else
      RESULT["cobertura"]=1
      say "### cobertura — FAIL (abaixo do piso)"
    fi
  fi
  DETAIL["cobertura"]="$((t1 - t0))s"
fi

# ---- Agregação (OVERALL calculado ANTES de escrever o relatório — o loop
# que escreve o Markdown não pode rodar num pipeline, senão o OVERALL
# atribuído lá se perde no subshell). ----
OVERALL=0
for k in pré-requisito typecheck lint testes build audit cobertura; do
  r="${RESULT[$k]:-?}"
  case "$r" in 0|skip) ;; *) OVERALL=1 ;; esac
done
{
  echo "# Gates BGO — $STAMP (UTC)"
  echo ""
  echo "| verificação | resultado | detalhe |"
  echo "|---|---|---|"
  for k in pré-requisito typecheck lint testes build audit cobertura; do
    r="${RESULT[$k]:-?}"
    case "$r" in
      0) s="PASS" ;; 1) s="FAIL" ;; skip) s="SKIP" ;; *) s="$r" ;;
    esac
    echo "| $k | $s | ${DETAIL[$k]:-} |"
  done
  echo ""
  echo "OVERALL: $([ "$OVERALL" -eq 0 ] && echo PASS || echo FAIL)"
} > "$MD"
cat "$MD"
# JSON simples (mesmo conteúdo do Markdown acima).
{
  echo "{"
  echo "  \"stamp\": \"$STAMP\","
  echo "  \"overall\": \"$([ "$OVERALL" -eq 0 ] && echo PASS || echo FAIL)\","
  first=1
  for k in pré-requisito typecheck lint testes build audit cobertura; do
    r="${RESULT[$k]:-?}"
    [ "$first" -eq 1 ] && first=0 || echo ","
    printf '  "%s": "%s"' "$k" "$r"
  done
  echo ""
  echo "}"
} > "$JSON"

say "relatório: $MD"
say "json: $JSON"
say "log: $LOG"
if [ "$OVERALL" -eq 0 ]; then say "GATES: PASS"; else say "GATES: FAIL"; fi
exit "$OVERALL"
