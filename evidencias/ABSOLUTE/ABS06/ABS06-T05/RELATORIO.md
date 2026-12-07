# ABS06-T05 — Cobertura de código

- **Estado: VALIDADA** (medição real; a meta NÃO foi atingida — ver distância)
- **Data:** 2026-12-06 (noite, -03)
- **Evidências:** `evidencias/ABSOLUTE/ABS06/ABS06-T05/` — `coverage-2.log`
  (execução válida), `coverage-summary.json`, `coverage.log` (primeira
  execução, com 1 erro não tratado — ver correção abaixo)

## Justificativa da dependência

`@vitest/coverage-v8` **4.1.12** (devDependency, exata — mesma versão do
vitest 4.1.12) foi adicionada porque é a única forma de medir cobertura
com o runner do projeto; custo R$ 0,00. A primeira instalação trouxe a
5.1.2 (peer mismatch com o vitest 4.1.12, detectado por
`pnpm peers check`); foi fixada para 4.1.12 e o peer check passou limpo
("No peer dependency issues found"). Subir o vitest para 5.x só por causa
da cobertura seria uma mudança de risco fora do escopo desta tarefa.
Configuração em `vitest.config.ts` (provider v8, reporters text +
json-summary + html, include `apps/*/src` + `packages/*/src`) e script
`pnpm coverage` (`vitest run --coverage`).

## Resultado (execução válida — coverage-2.log, 2026-12-06 20:39:33 UTC)

- **Testes: 451 passed / 0 failed (72 arquivos), exit 0, 0 erros não tratados.**
- Duração 103,88 s (transform 19,29 s, import 84,18 s, testes 160,67 s).
- **Total: statements 76,23% | branches 61,35% | functions 70,83% | lines 80,46%.**
  (linhas: 4.791/5.957 cobertas; branches: 3.582/5.838; funções: 985/1.389)

### Por pacote (linhas / branches)

| Pacote | Statements | Branches | Funções | Linhas |
|---|---|---|---|---|
| apps/api/src | 70,09% | 53,12% | 69,66% | 76,49% (1.116/1.459) |
| apps/web/src | 36,09% | 23,23% | 6,19% | 39,18% (114/291) |
| apps/worker/src | 64,64% | 51,60% | 62,73% | 69,82% (273/391) |
| packages/agents/src | 91,86% | 75,53% | 100,00% | 90,28% (65/72) |
| packages/ai/src | 83,31% | 65,34% | 85,19% | 85,22% (611/717) |
| packages/commercial/src | 87,79% | 74,23% | 85,21% | 91,77% (2.130/2.321) |
| packages/contracts/src | 98,15% | 90,48% | 100,00% | 100,00% (103/103) |
| packages/db/src | 60,34% | 46,90% | 64,32% | 63,47% (351/553) |
| packages/observability/src | 47,76% | 35,56% | 36,84% | 56,86% (29/51) |
| packages/ui/src | 100,00% | 95,65% | 100,00% | 100,00% (11/11) |

## Distância para a meta 90%/80% (linhas/branches) — honesta

- **Linhas: 80,46% — 9,54 p.p. abaixo da meta de 90%.**
- **Branches: 61,35% — 18,65 p.p. abaixo da meta de 80%.**
- **Meta NÃO atingida.** Maiores pesos no déficit:
  - `apps/web/src` (39,18% linhas): não há testes de UI — Playwright
    headless_shell ausente aqui (bloqueio herdado B-ABS02-04). O
    `apps/web/src/api.ts` (545 linhas) está em 0%.
  - `apps/api/src/index.ts` (194 linhas) em 0%: entrypoint, nunca
    importado pelos testes (os testes importam `app.ts` via factory).
  - `packages/db/src` (63,47%): stores Prisma/PGlite com caminhos só
    exercidos contra banco real (scout-store 46,56%, onda12-stores 46,15%).
  - `packages/observability/src` (56,86%): `metrics.ts` 12,5%.
  - `apps/worker/src/index.ts` 16,48%: entrypoint do worker.
- Fechar a distância exigiria testes novos (UI/E2E de navegador,
  entrypoints, stores contra PG real) — trabalho de onda futura, não
  desta tarefa. Nenhum número foi maquiado: os percentuais acima são os
  do `coverage-summary.json` gerado pelo Vitest.

## Correção encontrada pela medição (defeito real, corrigido nesta onda)

A **primeira** execução de cobertura (`coverage.log`, 20:33:15 UTC)
terminou com **451 passed mas exit 1**: 1 erro não tratado —
`Error: Connection is closed` (ioredis), atribuído a
`tests/worker/abs06-dedicated-queues.test.ts` (teste de heartbeat).
Causa: corrida no encerramento — o timer de heartbeat (5 s) podia
disparar uma escrita em voo enquanto `close()` fechava as conexões, e
a instância raw `new Redis()` de `PersistentQueue` não tinha listener
de `'error'` (o ioredis emite o evento quando o socket fecha; sem
listener, vira exceção não capturada).

Correção (nesta onda, com regressão validada):
- `apps/worker/src/persistent-queue.ts`: listener `this.redis.on("error",
  () => undefined)` com comentário (não esconde falhas — os comandos
  continuam rejeitando a promise, visível a quem dá await/catch);
  `close()` aguarda a escrita de heartbeat em voo antes de fechar.
- `apps/worker/src/dedicated-queues.ts`: flag `heartbeatClosed` + escrita
  em voo aguardada em `close()`.
- Validação: typecheck exit 0; segunda execução de cobertura exit 0,
  451/451, **0 erros não tratados** (`grep Unhandled coverage-2.log` = 0).

## Adendo (ABS06-T06) — a corrida voltou e foi corrigida de verdade

A correção acima (listener `'error'` + aguardar escrita de heartbeat)
reduziu o sintoma, mas a corrida **voltou** na primeira execução do
gate (T06): 2 erros não tratados no `pnpm test` puro, mesmo arquivo.
Investigação com reproduções mínimas (`/tmp/repro-fast.ts`,
`/tmp/repro-hb.ts` — descartáveis, fora do repo):

- Reprodução isolada do fluxo do teste de heartbeat
  (`startWorkers` → poll `readHeartbeat` → `close`): 6 unhandled em
  20 iterações. Reprodução mínima de `PersistentQueue` + `startWorker`
  + `close()` 10 ms depois: 4 unhandled em 20 iterações; com 300 ms de
  espera: 0 em 10.
- Causa raiz: fechar o Worker do BullMQ **durante a conexão inicial**
  deixa o comando bloqueante pendente sem catch no BullMQ 5.58 — o
  ioredis rejeita o comando com "Connection is closed" ao fechar o
  socket (`flushQueue` em `event_handler.js`).
- Correção definitiva (T06, em `apps/worker/src/persistent-queue.ts`,
  `close()`): aguardar `worker.waitUntilReady()` antes de
  `worker.close()`, com timeout de 2 s (o `.catch` é anexado antes do
  race para a rejeição tardia não virar unhandled). Validação: ambos
  os repros 0/20, arquivo T02 isolado 5/5 exit 0 (antes: 2/5 com erro),
  gate completo verde (ver T06).
- O listener `'error'` e o aguardo da escrita de heartbeat (T05)
  foram mantidos — são defesa em profundidade, não a correção raiz.
