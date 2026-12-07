# ABS08-T05 — Validação de extração limpa — RELATÓRIO

- Driver: `validate-clean.sh` (nesta pasta; log-mestre `validate-clean.log`).
  Tentativas 1 e 2 preservadas em `validate-clean-tentativa1.log` e
  `validate-clean-tentativa2.log`.
- Stage: cópia limpa da árvore (mesmas exclusões do empacotamento S16:
  `node_modules/`, `dist/`, `var/`, `coverage/`, `.git/`, `.env` real) em
  `/home/hatch/.bgo-clean-extract/Birthub-Growth-Office/` (1004 arquivos).
  Infra: Postgres 17.5 em 127.0.0.1:5437 + Redis 7.4.0 em 127.0.0.1:6387.

## Tentativa 3 — OVERALL PASS (2026-12-07 06:54:41Z–07:03:45Z)

| passo | resultado | detalhe |
|---|---|---|
| stage | PASS | 1004 arquivos copiados |
| install | PASS | 6 s (`pnpm install --frozen-lockfile`) |
| generate-offline | PASS | 22 s |
| build | PASS | 98 s |
| migrate-pglite | PASS | 12 s |
| typecheck | PASS | 130 s |
| lint | PASS | 58 s (0 erros / 0 warnings) |
| testes | PASS | 172 s — **458 passed / 0 failed (458), 75/75 arquivos** |
| pg-real-stop | PASS | Postgres 5437 parado; porta livre |
| start | PASS | API 4181 + Web 4180 + worker via `scripts/bgo-start.sh` |
| health | PASS | `{"ok":true,"mode":"postgres","persistence":"postgres","workspace":"birthub-growth"}` |
| password-file | PASS | `var/bgo-admin-initial-password.txt` existe (0600, 2 linhas) |
| login | PASS | `owner@bgo.local`, token presente |
| me | PASS | `{"email":"owner@bgo.local","name":"Proprietário BGO","role":"owner"}` |
| web preview | PASS | HTTP 200 em 127.0.0.1:4180 |
| stop | PASS | API parada após `bgo-stop.sh` |
| pg-real-start | PASS | Postgres 5437 de volta |

A senha do login NÃO foi registrada em nenhum log (só a existência do arquivo
e o e-mail/role do usuário).

## Tentativa 1 — FAIL (06:32:18Z)

`install` falhou com `No space left on device (os error 28)`: o stage estava
em `/tmp` (tmpfs de 512 MB, 100% cheio) e o store do pnpm foi para
`/tmp/.pnpm-store`. Efeito cascata: generate/build/testes/start falharam por
falta do `node_modules`/build. Correção: stage movido para disco persistente
(`/home/hatch/.bgo-clean-extract/`, 143 GB livres; store padrão do pnpm no
mesmo filesystem, hard links funcionam). Log preservado em
`validate-clean-tentativa1.log`.

## Tentativa 2 — FAIL (06:33:41Z–06:44:42Z)

- `install`, `generate-offline`, `build`, `typecheck`, `lint`: PASS.
- `testes`: FAIL — 7 arquivos com `Error: Hook timed out in 60000ms`
  (beforeAll do `redis-memory-server`): `REDISMS_SYSTEM_BINARY` não estava
  exportado no script de validação (o `bgo-gates.sh` exporta sozinho;
  bloqueio B-ABS02-03, documentado em `README.md:83` e `docs/gates.md:68`).
  419 passed / 39 skipped.
- `start`: PASS, `health`: ok, mas `persistence: memory` e arquivo de senha
  AUSENTE → login não testado. Causas (duas, encadeadas):
  1. O PGlite embutido usa a porta 5437 por padrão e o Postgres real da
     infra ocupava a 5437 → `EADDRINUSE` → fallback para memória.
  2. Mesmo com a porta livre, o PGlite sobe VAZIO: a API NÃO aplica
     migrations sozinha; sem schema, `PrismaStore.init()` falha
     (`The table public.Workspace does not exist`) → fallback para memória.
- Correções aplicadas ao driver: exportar `REDISMS_SYSTEM_BINARY` antes de
  `pnpm test`; parar o PG real antes do start e religá-lo depois do stop;
  rodar `pnpm db:migrate:pglite` (passo documentado no README) após o build.
  Log preservado em `validate-clean-tentativa2.log`.

## Observações

- O caminho validado é o out-of-box documentado no README (sem `.env`,
  sem `DATABASE_URL`): `install → generate offline → build → migrate-pglite
  → start`, com o PGlite embutido em `var/pglite` e a senha inicial gerada
  em `var/bgo-admin-initial-password.txt`.
- A API em modo memória é fail-closed para login sem `BGO_SEED_OWNER_PASSWORD`
  (o start em memória não gera arquivo de senha): comportamento por desenho,
  não defeito.
- `README.md:65` diz "as 4 migrations"; hoje são 8 diretórios de migration
  (4 originais + 4 da ABSOLUTE). O comando `pnpm db:migrate:pglite` aplica
  todos os `migration.sql` em ordem; o comentário do README está
  desatualizado (cosmético, registrado aqui; não alterado nesta onda).

## Status

ABS08-T05 **VALIDADA**.
