#!/bin/bash
# ABS08-T04 — comparativo FINAL x ABSOLUTE (recriado após o reset de VM I-ABS08-VM).
# Uso: bash evidencias/ABSOLUTE/ABS08/ABS08-T04/compare.sh
# Saídas: COMPARATIVO-FINAL-ABSOLUTE.csv, final-sha256.txt,
#         absolute-sha256-preliminar.txt (nesta pasta).
# Requer: zip base extraído em /tmp/bgo-final-base/Birthub-Growth-Office/
set -u
BASE=/home/hatch/.bgo-final-base/Birthub-Growth-Office
WORK=~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office
OUTDIR="$WORK/evidencias/ABSOLUTE/ABS08/ABS08-T04"
mkdir -p "$OUTDIR"
list_tree() {
  ( cd "$1" && find . -type f \
    -not -path './.git/*' \
    -not -path './node_modules/*' \
    -not -path '*/node_modules/*' \
    -not -path '*/dist/*' \
    -not -path './var/*' \
    -not -path './coverage/*' \
    -not -name '.env' \
    | sed 's|^\./||' | sort )
}
list_tree "$BASE" > /tmp/t04-final-list.txt
list_tree "$WORK" > /tmp/t04-work-list.txt
( cd "$BASE" && while IFS= read -r f; do sha256sum "$f"; done < /tmp/t04-final-list.txt | awk '{print $1"  "$2}' | sort -k2 ) > /tmp/t04-final-sha.txt
( cd "$WORK" && while IFS= read -r f; do sha256sum "$f"; done < /tmp/t04-work-list.txt | awk '{print $1"  "$2}' | sort -k2 ) > /tmp/t04-work-sha.txt
comm -23 <(awk '{print $2}' /tmp/t04-final-sha.txt) <(awk '{print $2}' /tmp/t04-work-sha.txt) > /tmp/t04-removed.txt
comm -13 <(awk '{print $2}' /tmp/t04-final-sha.txt) <(awk '{print $2}' /tmp/t04-work-sha.txt) > /tmp/t04-added.txt
join -j 2 /tmp/t04-final-sha.txt /tmp/t04-work-sha.txt | awk '$2 != $3 {print $1}' > /tmp/t04-modified.txt
echo "FINAL: $(wc -l < /tmp/t04-final-list.txt) arquivos"
echo "WORK : $(wc -l < /tmp/t04-work-list.txt) arquivos"
echo "ADICIONADOS: $(wc -l < /tmp/t04-added.txt)"
echo "REMOVIDOS  : $(wc -l < /tmp/t04-removed.txt)"
echo "ALTERADOS  : $(wc -l < /tmp/t04-modified.txt)"
echo "IDENTICOS  : $(( $(wc -l < /tmp/t04-final-list.txt) - $(wc -l < /tmp/t04-removed.txt) - $(wc -l < /tmp/t04-modified.txt) ))"
cp /tmp/t04-final-sha.txt "$OUTDIR/final-sha256.txt"
cp /tmp/t04-work-sha.txt "$OUTDIR/absolute-sha256-preliminar.txt"
{ echo "status,arquivo"; while IFS= read -r f; do echo "adicionado,$f"; done < /tmp/t04-added.txt; while IFS= read -r f; do echo "alterado,$f"; done < /tmp/t04-modified.txt; while IFS= read -r f; do echo "removido,$f"; done < /tmp/t04-removed.txt; } > "$OUTDIR/COMPARATIVO-FINAL-ABSOLUTE.csv"
