# ABS01-T04 — Baseline de gates

Data: 2026-12-06. Executor-coordenador ABS01. Logs brutos neste diretório.

## Comandos

```
pnpm install --ignore-scripts
BGO_PRISMA_ENGINES_DIR=~/workspace/Birthub-Growth-Office/prisma-engines-linux pnpm db:generate:offline
pnpm typecheck
pnpm build
pnpm lint
REDISMS_SYSTEM_BINARY=~/workspace/Birthub-Growth-Office/redis-linux/redis-server pnpm test
REDISMS_SYSTEM_BINARY=... npx vitest run --coverage
```

## Resultados

| Gate | Resultado | Baseline esperado | Veredito |
|---|---|---|---|
| `pnpm install --ignore-scripts` | exit 0 (Done in 2.8s, store em cache) | exit 0 | OK |
| `db:generate:offline` | exit 0 | exit 0 | OK |
| `typecheck` | exit 0 | exit 0 | OK |
| `build` | exit 0 | exit 0 | OK |
| `lint` | exit 0, **100 warnings**, 0 errors | 0 erros, 100 warnings | OK — idêntico ao baseline |
| `vitest` (1ª rodada) | **214 passed, 1 failed (215), 42/43 arquivos** | 215 passed, 0 failed, 43 arquivos | FALHA ISOLADA — ver abaixo |
| `vitest` (retry do arquivo) | `tests/nexus/nexus-n10.test.ts` **7/7 PASS** | — | Flake confirmado |
| `vitest` (2ª rodada completa) | **215 passed, 0 failed, 43 arquivos** | 215 passed | OK — baseline confirmado |
| `vitest --coverage` | **BLOQUEADO** — `MISSING DEPENDENCY Cannot find dependency '@vitest/coverage-v8'` | (sem número de cobertura no RELATORIO-TECNICO-FINAL) | BLOQUEADO — ver abaixo |

## A falha da 1ª rodada (flake, não regressão)

- Teste: `tests/nexus/nexus-n10.test.ts > demo-flow via enqueue → missão
  awaiting_approval; idempotência; restart do worker` — **timeout de 90.000 ms**.
- Stderr associado: `[ioredis] Unhandled error event: connect ECONNREFUSED
  127.0.0.1:6392` (porta efêmera do Redis embutido do teste).
- Retry isolado do arquivo: **7/7 PASS, exit 0** (`test-n10-retry.log`).
- Re-execução completa da suíte: **215/215, 43/43 arquivos, exit 0**
  (`test-rerun-full.log`, duração 57,88 s).
- Conclusão: timeout sob carga da VM (CPU compartilhada 1,5 core) durante o
  restart do worker dentro do teste. Nenhuma alteração de código foi feita
  entre as rodadas. **Não é regressão.** Registrado como flake conhecido;
  a ABS06 deve avaliar elevar o timeout desse teste.

## Cobertura — BLOQUEADA

`@vitest/coverage-v8` **não é dependência declarada** do projeto (ausente de
`package.json` e de `vitest.config.ts`); por isso `vitest --coverage` falha
antes de medir qualquer coisa. O RELATORIO-TECNICO-FINAL original também não
registra números de cobertura para o BGO. Não foram inventados números.
Para medir cobertura é preciso adicionar a dependência (altera
`package.json`/`pnpm-lock.yaml`) — decisão deixada para a ABS06.

## Veredito T04

**VALIDADA com ressalva.** Todos os gates de baseline passam (typecheck,
build, lint 0/100, testes 215/215 em re-execução completa). Ressalvas: flake
de timeout no teste N10 demo-flow (re-produzido como PASS) e cobertura não
mensurável sem nova dependência.
