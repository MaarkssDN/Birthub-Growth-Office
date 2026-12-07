# ABS08-T01 — Correção I-ABS07-PW + `.ps1` — relatório de gates

- Código (pronto desde 2026-12-06, ver `STATUS-INTERROMPIDO.md`): `packages/db/src/store.ts`
  (`seedStaticData()` não grava `var/bgo-admin-initial-password.txt` em runtime de teste),
  `scripts/bgo-start.ps1` (removido o `--`), `scripts/bgo-start.sh` (comentário), `README.md` (nota da armadilha),
  `tests/unit/abs08-seed-password-file.test.ts` (novo, 2/2 PASS isolado).
- Infra da retomada: Postgres 17.12 reinstalado nesta VM (o cluster 17.5 do usuário `bgo` não existia
  mais após a troca de VM; recriado com o mesmo layout documentado em `scripts/infra-bgo-pg17.sh`:
  usuário `bgo`, data dir `/home/bgo/bgo-pgdata`, porta 5437, role/db `bgo`, binários via
  symlink `/home/bgo/pg17/bin` → `/usr/lib/postgresql/17/bin`). Redis 7.4.0 em 6387 (binário local).
  Versão do Postgres difere da homologada na ABS06 (17.5 → 17.12, mesma major, patch posterior);
  registrado aqui e no relatório final.

## Prova da senha do owner (I-ABS07-PW)

| momento | SHA-256 de `var/bgo-admin-initial-password.txt` |
|---|---|
| antes dos gates (run 1) | `97dff8ae955e1ae278409874a6018724fb6b5e4ac687cb86a99d7bbc74b7b6cb` |
| depois dos gates (run 1) | `97dff8ae955e1ae278409874a6018724fb6b5e4ac687cb86a99d7bbc74b7b6cb` |

**Idênticos: rodar a suíte completa NÃO invalida mais a senha do owner.**
Arquivos: `pass-before-gates.sha256`, `pass-after-gates.sha256` (nesta pasta).
Login de confirmação: previsto na T05 (validação de extração limpa, start → health → login).

## Gates — run 1 (2026-12-07 05:10:33Z–05:19:04Z, OVERALL FAIL)

Relatório: `gates/gates-20261207T051033Z.md` + `.json`; log bruto `gates/gates-20261207T051033Z.log`;
log de stdout `gates-full.log`.

| verificação | resultado | detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | PASS | |
| typecheck | PASS | 86 s |
| lint | PASS | 27 s, 0 erros / 0 warnings |
| testes | FAIL | 143 s — **456 passed / 2 failed (458)** |
| build | PASS | 74 s |
| audit | PASS | 1 s — 0 vulnerabilities |
| cobertura | FAIL | execução falhou (exit 1) — sem `coverage-summary.json` |

## Causa das 2 falhas — dependência de horário (NÃO é regressão de código)

Ambos os testes usam política de janela com **quiet hours 02h–03h (America/Sao_Paulo)** e
`followUpAt` 10 min no passado, esperando `followup_due` em até 10 s:

- `tests/api/abs03-api.test.ts:206` — `windowPolicy: { quietStartHour: 2, quietEndHour: 3, businessDaysOnly: false }`
- `tests/e2e-mock/abs03-journey.test.ts:126` — mesma política

O run 1 ocorreu **segunda-feira 2026-12-07, 02:10–02:19 (-03)** — DENTRO da janela de silêncio.
`nextAllowedTime()` (`packages/commercial/src/cadence.ts`) empurra o vencimento para depois das
03:00, então o delayed job BullMQ só venceria ~40 min depois e o `waitFor` (10 s) expira.
Comportamento do produto está correto (quiet hours respeitadas); o teste é frágil ao horário
de execução — o comentário no teste diz "hoje é domingo" (a ABS03 rodou num domingo, durante o dia).

Reproduzido em isolamento (05:17Z): os mesmos 2 testes falham sozinhos (8 passed / 2 failed),
confirmando que não é flake de carga da suíte completa.

### Terceira falha, só na cobertura

Na execução `pnpm coverage` (mesma suíte, instrumentação v8): **455 passed / 3 failed**.
O terceiro é `tests/queue/abs03-cadence-restart.test.ts:99`:
`countsAfter.main.completed >= 1` retornou 0, embora `followup_due` já estivesse na timeline
e a cadência já estivesse `pending`. Ou seja: o handler executou e fez todo o trabalho, mas o
`counts()` leu o bookkeeping de conclusão do BullMQ antes de ele ser registrado — corrida
entre o fim do handler e a marcação do job como `completed`, ampliada pela lentidão da
instrumentação de cobertura. Na execução sem cobertura, esse teste PASSOU.

## Ação

- **Nenhuma alteração de código ou de teste foi feita para "fazer passar".**
- Re-rodar os gates completos do zero após as 03:00 (-03), fora da janela de silêncio
  dos testes (run 2, nesta pasta). Se a corrida do `counts()` voltar a falhar só sob
  cobertura, registrar como flake de teste com evidência e avaliar correção mínima
  de robustez do teste (aguardar o contador com o mesmo `waitFor`), sem tocar no
  código do produto.

## Gates — run 2 (2026-12-07 06:03:02Z–06:17:56Z, OVERALL FAIL)

Relatório: `gates/gates-20261207T060302Z.md` + `.json`; log bruto `gates/gates-20261207T060302Z.log`;
log de stdout `gates-full-run2.log`. Hash da senha do owner: antes = depois =
`97dff8ae955e1ae278409874a6018724fb6b5e4ac687cb86a99d7bbc74b7b6cb` (prova mantida;
arquivos `pass-before-gates-run2.sha256` / `pass-after-gates-run2.sha256`).

| verificação | resultado | detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | FAIL | Redis 6387 fora do ar no início do run (ver incidente abaixo) |
| typecheck | PASS | 87 s |
| lint | PASS | 66 s, 0 erros / 0 warnings |
| testes | FAIL | 284 s — **445 passed / 1 failed / 12 skipped (458)** |
| build | PASS | 140 s |
| audit | PASS | 1 s — 0 vulnerabilities |
| cobertura | FAIL | 312 s — linhas **78,34%** (piso 80%) / branches **60,69%** (piso 61%) |

Confirmação da hipótese do horário: os 2 testes de quiet hours (02h–03h) **PASSARAM** no
run 2 (03:03–03:10 -03, fora da janela). As falhas restantes são outras duas causas,
ambas fora do código do produto:

1. **`tests/unit/abs03-prisma-cadence-lgpd.test.ts` — arquivo inteiro falhou (6 testes
   pulados): `Error: listen EADDRINUSE: address already in use 127.0.0.1:5446`.**
   A porta 5446 era reivindicada como "dedicada" por DOIS arquivos:
   `tests/unit/pglite-persistence.test.ts` (`const PORT = 5446`) e
   `tests/unit/abs03-prisma-cadence-lgpd.test.ts` (`startTestPostgres(5446)`).
   Em paralelo, o segundo a ligar falha. No run 1 não colidiram (ordem/tempo).
2. **`tests/queue/abs03-cadence-restart.test.ts:99` — corrida do contador, de novo:**
   `countsAfter.main.completed >= 1` leu 0 embora `followup_due` já estivesse na
   timeline e a cadência já estivesse `pending`. Desta vez no run SEM cobertura.
   É a mesma corrida documentada no run 1 (bookkeeping do BullMQ após o handler).

A cobertura caiu abaixo dos pisos (78,34% / 60,69% vs 80,46% / 61,35% na ABS06)
porque, com o Redis 6387 fora do ar, 6 testes pularam
(`abs06-dedicated-queues`: 5 skipped; `abs05-rate-limit-identity`: 1 skipped) —
o código que eles cobrem ficou sem cobertura nesta execução.

## Incidente I-ABS08-VM — reset da VM durante o run 2 (~06:02–06:03Z)

Entre o run 1 (05:10–05:19Z) e o run 2 (06:03Z), a célula/VM foi resetada
(replay de OS-intent do sistema; `apt-get install postgresql` do próprio replay
visível no `ps`, além de outro executor do Birthub 360 rodando em paralelo nesta
VM). Efeitos constatados às 03:17 (-03):

- `/home/bgo/` inteiro sumiu (usuário, cluster PG 17.12, symlink `pg17/`); o
  processo `sleep` que aguardava as 03:02 foi morto com SIGTERM — por isso o
  run 2 precisou ser lançado manualmente às 03:03.
- `/tmp/` limpo: `/tmp/bgo-redis/`, `/tmp/bgo-final-base/`, `/tmp/bgo-compare.sh`,
  `/tmp/bgo-t05-validate.sh` perdidos (scripts recriados a partir desta
  retomada; a extração da base para a T04 será refeita na T06 se necessário —
  o comparativo e seus hashes já estavam salvos na árvore, em `ABS08-T04/`).
- `/usr/lib/postgresql/17/` removido; o replay instalou o PostgreSQL 16 do Ubuntu.
- **Sobreviveu** (overlay persistente `~/workspace/`): a árvore de trabalho
  inteira (inclui evidências dos runs 1 e 2), `~/workspace/bgo-infra/pg17/`
  (binários oficiais PG **17.5** do reprovisionamento ABS06) e
  `~/workspace/Birthub-Growth-Office/redis-linux/` (Redis 7.4.0).
- **Reprovisionamento (esta retomada):** usuário `bgo` recriado; cluster novo
  com os binários 17.5 de `~/workspace/bgo-infra/pg17` (symlink
  `/home/bgo/pg17/bin` → `~/workspace/bgo-infra/pg17/bin`), porta 5437,
  role/db `bgo`; Redis 7.4.0 na 6387 via `scripts/infra-bgo-pg17.sh`.
  Verificado: `PostgreSQL 17.5` + `PONG`. A versão volta a ser exatamente a
  homologada na ABS06 (17.5) — a 17.12 do run 1 era um patch posterior e não
  será mais usada. `chmod o+x /home/hatch /home/hatch/workspace` foi necessário
  para o usuário `bgo` atravessar os diretórios (modo 2770 pós-reset).

## Correções de robustez dos testes (somente testes; sem tocar no produto)

Aplicadas após o run 2, verificadas em isolamento (10/10 PASS, 38 s):

1. `tests/unit/pglite-persistence.test.ts`: `PORT 5446 → 5442` (5442 livre;
   5441, 5443–5450 ocupadas). Elimina a colisão EADDRINUSE.
2. `tests/queue/abs03-cadence-restart.test.ts`: o `countsAfter.main.completed >= 1`
   passou a aguardar com o `waitFor` já existente no arquivo (até 15 s).
   O que é verificado não muda; só se tolera o atraso do bookkeeping do BullMQ
   após o handler resolver (a execução do job continua provada pela timeline +
   estado `pending`, verificados antes).

## Gates — run 3

A rodar do zero após as correções acima e com a infra reprovisionada
(`gates/gates-<stamp>.md/.json/.log`, `gates-full-run3.log`,
`pass-before/after-gates-run3.sha256`).

### Run 3 — resultado (2026-12-07 06:20:57Z–06:32:06Z, OVERALL PASS)

Relatório: `gates/gates-20261207T062057Z.md` + `.json`; log bruto
`gates/gates-20261207T062057Z.log`; stdout `gates-full-run3.log`.
Hash da senha do owner: antes = depois =
`97dff8ae955e1ae278409874a6018724fb6b5e4ac687cb86a99d7bbc74b7b6cb`
(`pass-before-gates-run3.sha256` / `pass-after-gates-run3.sha256`) — prova
final da I-ABS07-PW, confirmada nos 3 runs.

| verificação | resultado | detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | PASS | |
| typecheck | PASS | 144 s |
| lint | PASS | 53 s, 0 erros / 0 warnings |
| testes | PASS | 167 s — **458 passed / 0 failed (458), 75/75 arquivos** |
| build | PASS | 103 s |
| audit | PASS | 1 s — 0 vulnerabilities |
| cobertura | PASS | 198 s — linhas **80,21%** (piso 80%) / branches **61,41%** (piso 61%) / functions 71,04% / statements 76,04% |

Cobertura acima dos pisos, mas com margem estreita (linhas +0,21 p.p.; branches
+0,41 p.p. sobre o piso; abaixo da meta aspiracional 90%/80%). O piso é a
realidade medida na ABS06 (80,46%/61,35%); a leve queda reflete o código novo
das ondas ABS02–ABS08 sem cobertura proporcional. Registrado; não bloqueia.

## Status

ABS08-T01 **VALIDADA**: código pronto; prova da senha CONFIRMADA nos runs 1, 2 e 3
(hash inalterado); gates completos **PASS** no run 3 (458/458, lint 0/0, audit 0,
cobertura acima dos pisos).
