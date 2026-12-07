# ABS02-T07 — Docs e gates das ondas 16/17/28 — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Docs produzidos

- `docs/onda-16/RELATORIO.md` — critérios de aceite + evidências da Onda 16.
- `docs/onda-17/RELATORIO.md` + `docs/onda-17/ADR-001-embeddings-locais.md`
  (decisão: hashing determinístico; tabela própria; Ollama opt-in BLOQUEADO).
- `docs/onda-28/RELATORIO.md` — critérios de aceite + evidências da Onda 28.
- `evidencias/ABSOLUTE/ABS02/ABS02-T0X/RELATORIO.md` (X = 1..6) — um por tarefa.
- `evidencias/ABSOLUTE/MATRIZ-64.csv` — 8 linhas ABS02 atualizadas (ver abaixo).

## Gates (números reais, logs brutos neste diretório)

| Gate | Resultado | Log |
|---|---|---|
| typecheck (`pnpm typecheck`) | **exit 0** | `typecheck.log` |
| lint (`pnpm lint`) | **exit 0, 0 erros, 95 warnings** | `lint.log` |
| testes (`npx vitest run`, com `REDISMS_SYSTEM_BINARY`) | **266 passed, 0 failed, 0 skipped — 51 arquivos** | `test.log` |
| build (`pnpm build`) | **exit 0** | `build.log` |

Baseline ABS01: 215 testes, lint 0 erros / 100 warnings. Esta onda: **+51
testes, 0 regressão**; warnings 100 → 95 (nenhum warning novo em arquivos
ABS02 — a redução vem da contagem por pacote após a correção do
`no-fallthrough` em `event-visual.ts`).

## Ressalva de infra (pré-existente, não é regressão)

Sem `REDISMS_SYSTEM_BINARY`, os 4 arquivos dependentes de
`redis-memory-server` (bullmq, nexus-n10, nexus-n11, worker/persistent)
falham no `beforeAll`: o pacote baixa o Redis stable (23,4 MB) a cada
execução e o download trava no proxy de egresso (~21% em 60 s, hook
timeout). Com o binário local 7.4.0 (`REDISMS_SYSTEM_BINARY=.../redis-linux/redis-server`,
o mesmo procedimento documentado no RELATORIO-TECNICO-FINAL), os 4 passam
(26/26) e a suíte fica 266/266. Nada disso foi tocado nesta onda.

## Estado

**VALIDADA.**
