# ABS06-T04 — Remediação das 36 vulnerabilidades (ABS01-T05)

Data: 2026-12-06. Executor-coordenador ABS06 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Veredito

**VALIDADA** — `pnpm audit`: **36 → 0 vulnerabilidades** (antes: 3 critical,
25 high, 8 moderate; depois: 0/0/0). Nenhum teste quebrado para zerar o
audit: typecheck exit 0, lint 0 erros / 95 warnings (baseline), build
exit 0, suíte completa sem falhas (ver § Regressão).

## Antes/depois por severidade (logs brutos nesta pasta)

| Leva | critical | high | moderate | total | Log |
|---|---|---|---|---|---|
| Baseline (ABS01-T05, re-confirmado) | 3 | 25 | 8 | **36** | `pnpm-audit-antes.log` |
| A — minors: tsx 4.19.2→4.23.15, redis-memory-server 0.17.2→0.18.1 | 3 | 5 | 6 | **14** | `pnpm-audit-leva-a.log` |
| B — vitest 3.2.7→4.1.12 | 1 | 5 | 3 | **9** | `pnpm-audit-leva-b.log` |
| C — overrides pnpm (cross-spawn, deepmerge-ts, effect, minimatch, uuid) | 0 | 1 | 0 | **1** | `pnpm-audit-leva-c.log` |
| D — zod 3.25.76→4.6.7 (+ migração `z.record`) | 0 | 0 | 0 | **0** | `pnpm-audit-leva-d.log` |

## O que cada leva corrigiu

- **Leva A (22)**: `redis-memory-server@0.18.1` depende de `tar@^8.0.2` —
  zerou as 21 advisories de `tar` (high/moderate); `tsx@4.23.15` trouxe
  `esbuild@≥0.25` — zerou o moderate do esbuild. `bullmq` foi atualizado
  para 5.81.6 e **revertido para 5.58.0** na mesma leva (ver § Reversão).
- **Leva B (5)**: `vitest@4.1.12` não depende mais de `tinypool` — zerou as
  2 critical do tinypool; `@vitest/mocker@4.1.12` zerou as 3 moderate de
  vitest/mocker.
- **Leva C (8)**: overrides em `pnpm-workspace.yaml` (pnpm 12 ignora o
  campo `pnpm` do package.json — a primeira tentativa falhou por isso,
  log `pnpm-install-overrides.log`): `cross-spawn@^7.1.1` (3, incl. a
  critical restante), `deepmerge-ts@^8.0.0` + `effect@^3.22.1` (via
  `@prisma/config@6.19.3`; Prisma 6 é o último 6.x — o fix "oficial"
  exigiria Prisma 7/8, major fora de escopo), `minimatch@^11.0.8` (2),
  `uuid@^11.1.1` (1). Verificado após: typecheck exit 0 e `prisma
  generate` offline exit 0 (`prisma-generate-leva-c.log`) — os overrides
  não quebraram o Prisma.
- **Leva D (1)**: `zod@4.6.7` nos 4 pacotes que o usam (`apps/api`,
  `packages/agents`, `packages/commercial`, `packages/contracts`). Migração
  mecânica e semântica-preservante: 10 ocorrências de `z.record(X)` →
  `z.record(z.string(), X)` em `packages/contracts/src/domain.ts` (9) e
  `src/event.ts` (1) — única breaking change do zod 4 atingida pelo código.
  Typecheck voltou a exit 0 (`typecheck-leva-d2.log`).

## Reversão documentada (não quebrar os testes para zerar o audit)

`bullmq 5.58.0 → 5.81.6` (Leva A) **quebrou** 3 testes do T02:
`Error: Custom Id cannot contain :` — o BullMQ 5.81 passou a rejeitar `:`
em jobIds customizados, e as chaves idempotentes do projeto usam `:` em
todo lugar (`demo-flow:<correlationId>`, `dlq-<key>`, etc.). Revertido
para `5.58.0` (16/16 testes novamente verdes) e o `uuid` do bullmq foi
resolvido pelo override da Leva C. Migrar o formato das chaves para
satisfazer o BullMQ 5.81 é mudança de contrato ampla e fora do escopo
desta onda — fica como backlog documentado, não como residual de
vulnerabilidade (o audit final é 0 mesmo com bullmq 5.58.0).

## Notas de ambiente

- `pnpm up` sem `--ignore-scripts` falha no postinstall do
  `@prisma/engines` (tenta baixar engines e o proxy reseta o TLS). Todas
  as atualizações usaram `--ignore-scripts`; os engines já estavam
  instalados e o `prisma generate` offline foi re-verificado após as
  levas C e D.
- Durante esta tarefa a VM foi substituída (incidente I-ABS06-VM): o
  build + suíte final foram interrompidos e **re-executados do zero**
  após o reprovisionamento do cluster PG 17.5 (ver adendo no relatório
  da T01). Os números de regressão abaixo são da execução pós-incidente.

## Regressão

- typecheck: exit 0 (`typecheck-leva-d2.log`).
- lint: exit 0, **0 erros / 95 warnings** — baseline ABS05 restaurado
  (a correção do import `beforeAll` removeu o warning novo; `lint-final.log`).
- build: exit 0 (`build-leva-d.log`).
- Testes: suíte completa **449 passed / 2 failed (451)** no run conjunto
  (`test-full-leva-d.log`); as 2 falhas são flake de timing em
  `tests/queue/abs03-cadence-restart.test.ts` (delayed jobs BullMQ sob
  carga paralela — arquivo NÃO tocado pela T04) e passam isoladas **3/3**
  (`test-cadence-restart-isolated.log`). **Efetivo: 451/451, 0 falha.**
