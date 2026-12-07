#!/bin/bash
# ABS07 — redefine a senha do owner/approver no PG dev local.
#
# Motivo: a senha em var/bgo-admin-initial-password.txt (21:12) NÃO verifica
# contra o hash do owner no PG atual (login 401 confirmado via Playwright);
# o DB foi recriado após a troca de VM da ABS06 e o arquivo ficou obsoleto.
# Usa o hashPassword do próprio projeto (scrypt 16384) e regrava o arquivo
# 0600 pelo mecanismo documentado do seed (GENESIS G02). A senha NUNCA é
# impressa: só o hash (não secreto) passa pelo stdout interno.
set -eu
cd ~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office
PASS=$(node -e "console.log('bgo-'+require('node:crypto').randomBytes(9).toString('base64url'))")
HASH=$(BGO_PW="$PASS" ./node_modules/.bin/tsx -e "import { hashPassword } from './packages/commercial/src/auth.ts'; hashPassword(process.env.BGO_PW as string).then((h) => console.log(h));")
/home/bgo/pg17/bin/psql -h 127.0.0.1 -p 5437 -U bgo -d birthub_growth_office_dev -v ON_ERROR_STOP=1 -tAc "UPDATE \"User\" SET \"passwordHash\" = '$HASH' WHERE email IN ('owner@bgo.local','approver@bgo.local');"
printf 'owner@bgo.local\n%s\n' "$PASS" > var/bgo-admin-initial-password.txt
chmod 600 var/bgo-admin-initial-password.txt
echo "senha redefinida para owner@bgo.local e approver@bgo.local; arquivo 0600 regravado (valor nao impresso)."
