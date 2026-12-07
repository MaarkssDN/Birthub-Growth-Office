#!/bin/bash
# ABS08-T06 — empacotamento BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip
# Regras (mesmas da S16, relatorio-s16.md): pasta única `Birthub-Growth-Office/`
# na raiz do ZIP; excluídos node_modules/, dist/, var/, .env real, binários
# Prisma, coverage/, .git/. Incluídos: fontes, docs, evidências, scripts,
# README, RELATORIO-TECNICO-FINAL.md, manifesto SHA-256.
# O manifesto fica em evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt
# (dentro do pacote); o próprio manifesto não está listado nele (única
# exceção admitida, como na S16). O SHA do ZIP e o parecer do Silas NÃO
# podem estar dentro do ZIP que eles descrevem/auditam: vão como sidecars
# (o parecer é excluído do stage por --exclude abaixo).
# CORREÇÃO P0-01 (2026-12-07, re-empacotamento): o primeiro empacotamento
# (T06, 07:10:14Z) rodou ANTES de a T08 atualizar matrizes/lock (07:11Z) e
# antes de o CHECKPOINT-ABS08.md existir — o ZIP saiu com matrizes e lock
# desatualizados (58/5/2 PENDENTE) e sem o checkpoint. Por isso este script
# agora tem PRÉ-VOO (seção 0): falha sem empacotar se o checkpoint não
# existir, se alguma matriz ainda tiver PENDENTE, ou se o lock ABS08 não
# estiver liberado. Empacotar é o ÚLTIMO passo da onda, nunca o anterior
# ao checkpoint. O CHECKPOINT-ABS08.md vai DENTRO do pacote (ele existe na
# árvore antes do re-empacotamento); o parecer do Silas continua fora.
# Uso: bash evidencias/ABSOLUTE/ABS08/ABS08-T06/package.sh
set -u
export PATH="$HOME/.local/bin:$PATH"
WORK=~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office
STAGE_PARENT=/home/hatch/.bgo-package-stage
STAGE="$STAGE_PARENT/Birthub-Growth-Office"
OUTDIR="$WORK/evidencias/ABSOLUTE/ABS08/ABS08-T06"
ZIP=~/workspace/BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip
FINAL_SHA=9d9066929b17e6b4e3f892cbc1c9b63f3704f6d399a8352dbe6541d9d6939855
mkdir -p "$OUTDIR"
LOG="$OUTDIR/package.log"
: > "$LOG"
say() { printf '%s\n' "$*" | tee -a "$LOG"; }
say "ABS08-T06 — empacotamento — início $(date -u +%Y-%m-%dT%H:%M:%SZ)"
say "origem: $WORK"
say "stage: $STAGE"
say "destino: $ZIP"

# 0. PRÉ-VOO (correção P0-01): o empacotamento só roda com a onda fechada.
# Falha sem empacotar se qualquer condição abaixo não for atendida.
CHECKPOINT="$WORK/evidencias/ABSOLUTE/ABS08/CHECKPOINT-ABS08.md"
MATRIZ="$WORK/evidencias/ABSOLUTE/ABS08/MATRIZ-64-CONSOLIDADA.csv"
MATRIZ_MESTRA="$WORK/evidencias/ABSOLUTE/MATRIZ-64.csv"
LOCKF="$WORK/evidencias/ABSOLUTE/LOCK.json"
[ -f "$CHECKPOINT" ] || { say "PRÉ-VOO FALHOU: CHECKPOINT-ABS08.md ausente na árvore"; exit 1; }
say "pré-voo: CHECKPOINT-ABS08.md presente: OK"
python3 - "$MATRIZ" "$MATRIZ_MESTRA" <<'PYEOF' || { say "PRÉ-VOO FALHOU: matrizes fora do estado final"; exit 1; }
import csv, collections, sys
for f in sys.argv[1:]:
    rows = list(csv.DictReader(open(f, encoding='utf-8')))
    col = 'estado_final' if 'estado_final' in rows[0] else 'estado_inicial'
    c = collections.Counter(r[col] for r in rows)
    assert len(rows) == 66, (f, len(rows))
    assert c == {'VALIDADA': 59, 'CONCLUIDA': 6, 'BLOQUEADA': 1}, (f, dict(c))
    print(f"pré-voo: {f} -> 66 linhas, 59 VALIDADA / 6 CONCLUIDA / 1 BLOQUEADA / 0 PENDENTE: OK")
PYEOF
python3 - "$LOCKF" <<'PYEOF' || { say "PRÉ-VOO FALHOU: lock ABS08 não liberado"; exit 1; }
import json, sys
lock = json.load(open(sys.argv[1], encoding='utf-8'))
abs08 = [l for l in lock['locks'] if l.get('onda') == 'ABS08' and l.get('dono') == 'ABS08-coordenador']
assert len(abs08) == 1 and abs08[0]['estado'] == 'liberado' and abs08[0].get('fim') == '2026-12-07', abs08
print("pré-voo: lock ABS08 liberado, fim 2026-12-07: OK")
PYEOF

# 1. stage limpo (rsync com as exclusões do empacotamento S16)
# Exclusão do parecer do Silas: ele audita o ZIP por hash e não pode estar
# dentro do artefato auditado (sidecar). O checkpoint NÃO é excluído: ele
# vai dentro do pacote desde o re-empacotamento P0-01.
rm -rf "$STAGE_PARENT"
mkdir -p "$STAGE"
rsync -a --delete \
  --exclude 'node_modules' --exclude 'dist' --exclude 'var' \
  --exclude 'coverage' --exclude '.git' --exclude '.env' \
  --exclude 'evidencias/ABSOLUTE/ABS08/PARECER-SILAS-*.md' \
  "$WORK/" "$STAGE/" >>"$LOG" 2>&1
say "stage: $(find "$STAGE" -type f | wc -l) arquivos copiados"
[ -f "$STAGE/evidencias/ABSOLUTE/ABS08/CHECKPOINT-ABS08.md" ] || { say "STAGE FALHOU: checkpoint não chegou ao stage"; exit 1; }
[ ! -f "$STAGE/evidencias/ABSOLUTE/ABS08/PARECER-SILAS-ABSOLUTE.md" ] || { say "STAGE FALHOU: parecer do Silas dentro do stage"; exit 1; }
say "stage: CHECKPOINT-ABS08.md dentro, parecer do Silas fora: OK"

# 2. manifesto (gerado FORA do stage e copiado para dentro: se o redirect
# criasse o arquivo dentro do stage antes do `find`, o manifesto listaria
# a si mesmo com o hash do arquivo vazio — foi o que aconteceu na 1ª
# tentativa da T06, com 1 divergência na verificação). O arquivo temporário
# fica em $STAGE_PARENT (fora da árvore empacotada), nunca em $OUTDIR:
# na T06 ele foi gerado em $OUTDIR e a cópia temporária ficou na árvore
# (correção P0-01).
MANIFESTO="$STAGE/evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt"
MANIFESTO_TMP="$STAGE_PARENT/manifesto-absolute-sha256.txt"
( cd "$STAGE" && find . -type f | sed 's|^\./||' | sort | while IFS= read -r f; do sha256sum "$f"; done | awk '{print $1"  "$2}' ) > "$MANIFESTO_TMP"
cp "$MANIFESTO_TMP" "$MANIFESTO"
say "manifesto: $(wc -l < "$MANIFESTO") entradas -> evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt"

# 3. zip (pasta única Birthub-Growth-Office/ na raiz)
rm -f "$ZIP" "$ZIP.sha256"
( cd "$STAGE_PARENT" && zip -r -q "$ZIP" Birthub-Growth-Office ) >>"$LOG" 2>&1
say "zip: $(du -h "$ZIP" | cut -f1) bytes=$(stat -c%s "$ZIP")"

# 4. verificação
SHA=$(sha256sum "$ZIP" | awk '{print $1}')
say "SHA-256: $SHA"
printf '%s  BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip\ntamanho: %s bytes\n' "$SHA" "$(stat -c%s "$ZIP")" > "$ZIP.sha256"
say "sidecar: $ZIP.sha256"
if [ "$SHA" = "$FINAL_SHA" ]; then
  say "ERRO FATAL: SHA idêntico ao FINAL — a entrega está errada"
  exit 1
fi
say "SHA diferente do FINAL ($FINAL_SHA): OK"
unzip -t -q "$ZIP" >>"$LOG" 2>&1 && say "unzip -t: OK (sem erros)" || { say "unzip -t: FALHOU"; exit 1; }
ENTRIES=$(unzip -l "$ZIP" | tail -1 | awk '{print $2}')
FILES=$(unzip -l "$ZIP" | grep -c "Birthub-Growth-Office/")
say "entradas no zip: $ENTRIES"
# 5. verificação do manifesto contra o conteúdo do zip
VERIFY_DIR=/home/hatch/.bgo-package-verify
rm -rf "$VERIFY_DIR"
mkdir -p "$VERIFY_DIR"
unzip -q "$ZIP" -d "$VERIFY_DIR" >>"$LOG" 2>&1
( cd "$VERIFY_DIR/Birthub-Growth-Office" && while IFS= read -r line; do
  expect_hash=$(printf '%s' "$line" | awk '{print $1}')
  rel=$(printf '%s' "$line" | awk '{print $2}')
  actual=$(sha256sum "$rel" | awk '{print $1}')
  [ "$expect_hash" = "$actual" ] || echo "DIVERGENTE: $rel"
done < evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt ) > "$OUTDIR/manifesto-check.txt" 2>&1
DIVERG=$(grep -c DIVERGENTE "$OUTDIR/manifesto-check.txt" || true)
say "manifesto: $DIVERG divergências"
[ "$DIVERG" = "0" ] || { say "manifesto: FALHOU"; exit 1; }
# arquivos no zip fora do manifesto (só o próprio manifesto é admitido)
( cd "$VERIFY_DIR/Birthub-Growth-Office" && find . -type f | sed 's|^\./||' | sort > /tmp/verify-files.txt )
awk '{print $2}' "$MANIFESTO" | sort > /tmp/verify-manifest.txt
EXTRA=$(comm -13 /tmp/verify-manifest.txt /tmp/verify-files.txt | tee "$OUTDIR/manifesto-extras.txt" | wc -l)
say "arquivos no zip fora do manifesto: $EXTRA"
if [ "$EXTRA" -eq 1 ] && grep -qx "evidencias/ABSOLUTE/ABS08/manifesto-absolute-sha256.txt" "$OUTDIR/manifesto-extras.txt"; then
  say "extra admitido (o próprio manifesto): OK"
else
  say "extras inesperados: FALHOU"; exit 1
fi
# higiene: nada de .bak/.sqlite/.db/.env/segredo no zip
if unzip -l "$ZIP" | grep -iE "\.(bak|sqlite|db|env|pem|key)$|/\.env$|password\.txt" ; then
  say "higiene: FALHOU (arquivo proibido no zip)"; exit 1
fi
say "higiene: OK (sem .bak/.sqlite/.db/.env/.pem/.key/password.txt)"
say "ABS08-T06 — OVERALL: PASS"
