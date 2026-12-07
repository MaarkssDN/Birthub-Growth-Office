#!/bin/bash
# ASCENSION S16 — validação do pacote BIRTHUB-GROWTH-OFFICE-FINAL.zip a
# partir de extração limpa (NÃO da árvore de trabalho).
# Uso: bash evidencias/ascension/s16/validate-zip.sh
# Passos: extrair o ZIP → conferir o manifesto → install → generate
# offline → typecheck → build → testes completos. Logs por etapa em
# evidencias/ascension/s16/validate-zip-*.log; mestre em validate-zip.log.
# A senha de teste é gerada por execução e NUNCA escrita em log.
set -u
ZIP="$HOME/workspace/BIRTHUB-GROWTH-OFFICE-FINAL.zip"
DST="$HOME/workspace/Birthub-Growth-Office/s16-validate-zip"
EV="$HOME/workspace/Birthub-Growth-Office/Birthub-Growth-Office-evoluido/evidencias/ascension/s16"
export REDISMS_SYSTEM_BINARY="$HOME/workspace/Birthub-Growth-Office/redis-linux/redis-server"
export BGO_PRISMA_ENGINES_DIR="$HOME/workspace/Birthub-Growth-Office/prisma-engines-linux"

step() { echo "=== S16 $1 — $(date -u +%H:%M:%S) ==="; }
fail() { echo "FALHOU: $1" >&2; exit 1; }

step "00-zip-info"
{
  ls -la "$ZIP"
  sha256sum "$ZIP"
  unzip -l "$ZIP" | tail -3
} > "$EV/validate-zip-00.log" 2>&1
cat "$EV/validate-zip-00.log"

step "01-extracao"
rm -rf "$DST"
mkdir -p "$DST"
unzip -q "$ZIP" -d "$DST" > "$EV/validate-zip-01.log" 2>&1 || fail "unzip"
ROOT="$DST/Birthub-Growth-Office"
[ -d "$ROOT" ] || fail "pasta Birthub-Growth-Office ausente no ZIP"
echo "extraído em $ROOT — $(find "$ROOT" -type f | wc -l) arquivos" | tee -a "$EV/validate-zip-01.log"

step "02-manifesto"
cd "$ROOT" || fail "cd ROOT"
# O manifesto lista os arquivos do pacote (caminhos relativos à raiz do
# projeto); ele próprio é a única exceção admitida como "arquivo extra".
MAN="evidencias/ascension/s16/manifesto-final-sha256.txt"
sha256sum -c "$MAN" > "$EV/validate-zip-02.log" 2>&1
echo "manifesto: $(grep -c ': OK' "$EV/validate-zip-02.log") OK, $(grep -cv ': OK' "$EV/validate-zip-02.log") divergências" | tee -a "$EV/validate-zip-02.log"
grep -v ": OK" "$EV/validate-zip-02.log" | head -5
LISTED="$(wc -l < "$MAN")"
PRESENT="$(find . -type f | sed 's|^\./||' | grep -v -e "node_modules/" -e "^var/" -e "/dist/" -e "^dist/" -e "^coverage/" -e "^\.git/" -e "^\.env$" | grep -v -e "manifesto-final-sha256.txt" | wc -l)"
echo "arquivos listados no manifesto: $LISTED; arquivos presentes (exceto o manifesto): $PRESENT" | tee -a "$EV/validate-zip-02.log"
[ "$LISTED" = "$PRESENT" ] || echo "ATENÇÃO: contagem divergente (ver acima)" | tee -a "$EV/validate-zip-02.log"

step "03-install"
if ! pnpm install --prefer-offline > "$EV/validate-zip-03.log" 2>&1; then
  echo "install padrão falhou — tentando --ignore-scripts" | tee -a "$EV/validate-zip-03.log"
  pnpm install --ignore-scripts --prefer-offline >> "$EV/validate-zip-03.log" 2>&1 || fail "pnpm install"
fi
tail -3 "$EV/validate-zip-03.log"

step "04-generate"
pnpm db:generate:offline > "$EV/validate-zip-04.log" 2>&1 || fail "generate offline"
tail -3 "$EV/validate-zip-04.log"

step "05-typecheck"
pnpm typecheck > "$EV/validate-zip-05.log" 2>&1 || fail "typecheck"
echo "TYPECHECK-EXIT:0" | tee -a "$EV/validate-zip-05.log"

step "06-build"
pnpm build > "$EV/validate-zip-06.log" 2>&1 || fail "build"
echo "BUILD-EXIT:0" | tee -a "$EV/validate-zip-06.log"

step "07-test"
pnpm test > "$EV/validate-zip-07.log" 2>&1 || fail "test"
tail -4 "$EV/validate-zip-07.log"

step "08-limpeza"
du -sh "$DST"
rm -rf "$DST"
echo "cópia de validação removida: $DST"
echo "S16 VALIDAÇÃO DO ZIP CONCLUÍDA — ver logs em $EV"
