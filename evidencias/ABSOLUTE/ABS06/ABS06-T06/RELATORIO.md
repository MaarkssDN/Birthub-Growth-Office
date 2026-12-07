# ABS06-T06 — Gates automatizados de qualidade

- **Estado: VALIDADA**
- **Data:** 2026-12-06 (noite, -03)
- **Scripts:** `scripts/bgo-gates.sh` (canônico) e `scripts/bgo-gates.ps1`
  (espelho por leitura — não testado; ver T07/B-WIN)
- **Documentação:** `docs/gates.md`
- **Evidências:** `evidencias/ABSOLUTE/ABS06/ABS06-T06/` —
  `gates-20261206T210503Z.md` + `.json` (execução de referência, OVERALL PASS);
  logs completos em `var/gates/gates-20261206T210503Z.log` (gitignored)

## Execução de referência (run 3, 2026-12-06 21:05:03 UTC)

**OVERALL: PASS, exit 0** (duração total ~8 min 20 s).

| Verificação | Resultado | Detalhe |
|---|---|---|
| pré-requisito (Redis 6387) | PASS | acessível |
| typecheck | PASS | 88 s |
| lint | PASS | 43 s — 0 erros / 95 warnings (limite 95) |
| testes | PASS | 161 s — 72 arquivos, **451 passed / 0 failed** |
| build | PASS | 105 s |
| audit | PASS | 1 s — **0 vulnerabilities** |
| cobertura | PASS | 101 s — linhas 80,47% (piso 80%), branches 61,36% (piso 61%) |

Distância para a meta 90%/80% relatada pelo gate: linhas 9,53 p.p.,
branches 18,64 p.p. (a meta não bloqueia — ver `docs/gates.md`).

## O que o gate faz

Roda typecheck → lint (0 erros; warnings ≤ 95, baseline ABS05/ABS06) →
testes → build → audit (0 vulnerabilidades) → cobertura (pisos 80%/61%,
medidos na T05). Exit agregado 0 só se tudo passar. Relatórios JSON +
Markdown + log em `var/gates/`. Sem CI externo (B5): local e manual.
O `.sh` exporta `REDISMS_SYSTEM_BINARY` sozinho (lição da T02/T04);
sem ele as 7 suítes BullMQ falham no `beforeAll` por timeout. Uso:
`./scripts/bgo-gates.sh` (ou `--skip-coverage` / `--max-warnings N` /
`--report-dir DIR`). Detalhes em `docs/gates.md`.

## Execuções anteriores (debugging honesto)

- **Run 1 (20:44:03 UTC): OVERALL FAIL** — testes FAIL (451 passed mas
  2 erros não tratados) + cobertura FAIL (1 teste falho). O erro não
  tratado era a corrida de encerramento do Worker BullMQ (ver abaixo);
  o teste falho era o flake conhecido de
  `tests/queue/abs03-cadence-restart.test.ts` (pré-existente, arquivo
  não tocado nesta onda; 3/3 isolado na T04).
- **Run 2 (20:56:49 UTC): OVERALL FAIL** — testes PASS (a correção do
  Worker funcionou: 451/451, 0 erros), cobertura FAIL "abaixo do piso"
  com linhas 80,47% e branches 61,36% — **bug do próprio gate**:
  `process.exit(!(...))` passa booleano e o Node 24 lança
  `TypeError: The "code" argument must be of type number`. Corrigido
  para `process.exit(cond ? 0 : 1)` (caso passa/falha testado isolado
  antes da re-execução).
- **Run 3 (21:05:03 UTC): OVERALL PASS** — prova de ponta a ponta.

## Correção encontrada ao provar o gate (defeito real, T02)

A corrida de encerramento do Worker BullMQ voltou no run 1 do gate
(2 unhandled `Error: Connection is closed`, atribuídos ao teste de
heartbeat da T02) — a correção da T05 (listener `'error'` + aguardar
escrita de heartbeat) era insuficiente. Reproduções mínimas
descartáveis (`/tmp/repro-fast.ts`, `/tmp/repro-hb.ts`):

- `PersistentQueue` + `startWorker` + `close()` 10 ms depois:
  4 unhandled em 20 iterações; com 300 ms: 0 em 10.
- Fluxo do teste de heartbeat (`startWorkers` → poll → `close`):
  6 unhandled em 20 iterações.
- Causa raiz: fechar o Worker durante a conexão inicial deixa o
  comando bloqueante pendente sem catch no BullMQ 5.58; o ioredis
  rejeita o comando ao fechar o socket (`flushQueue`,
  `event_handler.js:189`).
- Correção (`apps/worker/src/persistent-queue.ts`, `close()`):
  aguardar `worker.waitUntilReady()` antes de `worker.close()`, com
  timeout de 2 s (`.catch` anexado antes do race). Validação: ambos
  os repros 0/20; arquivo T02 isolado 5/5 exit 0 (antes: 2/5 com
  erro); gate run 2 e 3 com testes PASS e 0 erros não tratados.
- O flake de `abs03-cadence-restart.test.ts` continua pré-existente e
  fora de escopo: ele apareceu no run 1 (cobertura) e em 2 de 3
  execuções do lote de 4 arquivos Redis; isolado passa 3/3.
