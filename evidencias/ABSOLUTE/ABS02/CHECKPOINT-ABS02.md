# CHECKPOINT ABS02 — Fechamento da onda

Data: 2026-12-06. Executor-coordenador ABS02 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
Commits git locais: `aeb1874` (T01), `794b69a` (T03/T04), `e82a990` (T05),
`d118afe` (T06) + commits T02/T07/T08 (ver `git log`).

## Estados das 8 tarefas

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS02-T01 agentTask em steps (Onda 16) | **VALIDADA** | `evidencias/ABSOLUTE/ABS02/ABS02-T01/RELATORIO.md` + `docs/onda-16/RELATORIO.md` |
| ABS02-T02 E2E jornada + Playwright (Onda 16) | **VALIDADA** | `ABS02-T02/RELATORIO.md` + `pw-abs02-journey.json` (17/17) + `tests/e2e-mock/abs02-journey.test.ts` (6 PASS) |
| ABS02-T03 Embeddings locais (Onda 17) | **VALIDADA** | `ABS02-T03/RELATORIO.md` + `docs/onda-17/ADR-001-embeddings-locais.md` |
| ABS02-T04 Benchmark + router (Onda 17) | **VALIDADA** | `ABS02-T04/RELATORIO.md` |
| ABS02-T05 Memória comercial (Onda 28) | **VALIDADA** | `ABS02-T05/RELATORIO.md` + `docs/onda-28/RELATORIO.md` |
| ABS02-T06 Avaliação de qualidade (Onda 28) | **VALIDADA** | `ABS02-T06/RELATORIO.md` |
| ABS02-T07 Docs e gates | **VALIDADA** | `ABS02-T07/RELATORIO.md` + logs brutos (`typecheck/lint/test/build.log`) |
| ABS02-T08 Checkpoint ABS02 | **CONCLUIDA** | Este arquivo |

Correspondência com a MATRIZ-64: as 8 linhas ABS02-T01..T08 da matriz
(ondas 16–17) estão **VALIDADA**; a Onda 28 (memória + avaliação) não
constava no desdobramento original da matriz, então foram acrescentadas
2 linhas (ABS02-T09/T10, também VALIDADA) — a matriz passa de 64 para
66 linhas, documentado aqui.

## Números reais (nada declarado sem execução)

- Gates: typecheck exit 0; lint exit 0 (**0 erros / 95 warnings**, baseline
  100 — nenhum warning novo em arquivos ABS02); testes **266/266, 51 arquivos**
  (baseline 215 + **51 novos**); build exit 0.
- Novos testes: prompts 9, embeddings 8, benchmark/router 5, memória 6,
  avaliação 9, office-events 4, Prisma (PGlite) 4, E2E jornada 6 = **51**.
- Playwright jornada Onda 16: **17/17 PASS** (Chromium headless, Chrome for
  Testing 156; API+Web em modo dev, persistência memory).
- Benchmark: 7 providers, mesmo dossiê sintético; mock único sucesso
  (schema válido); demais registram falha honesta (sem credencial); custo
  real R$ 0,00; ranking determinístico.
- Infra verificada: PG 16 cluster `bgo:5437` online; Redis 7.4.0 em 6387
  (PONG); Ollama ausente (probe registra o bloqueio).

## Bloqueios reais

| # | Bloqueio | Evidência |
|---|---|---|
| B-ABS02-01 | Ollama ausente nesta VM (sem `nomic-embed-text`) | ADR-001; `probeOllama()` em teste |
| B-ABS02-02 | pgvector: `CREATE EXTENSION` negado p/ role `bgo` (exige superuser); inexistente no PGlite | ADR-001 |
| B-ABS02-03 | `redis-memory-server` baixa o Redis stable (23,4 MB) a cada execução e trava no proxy de egresso — 4 arquivos de teste falham sem `REDISMS_SYSTEM_BINARY` | ABS02-T07/RELATORIO.md (pré-existente; com o binário local 7.4.0, 26/26 passam) |
| B-ABS02-04 | Playwright: headless_shell-1148 esperado pelo playwright-core 1.49.1 não instalado; usado o Chrome for Testing 156 existente | `scripts/pw-abs02-journey.mjs` |
| Herdados | B1 (P1001), B2 (Windows), B3/G172, B4 (sem Docker/auditor/credenciais), B5 (sem CI) — sem alteração | RELATORIO-TECNICO-FINAL §5 |

## Handoff para a ABS03

- Próxima onda: ABS03 (ondas 19–20: cadências + LGPD), conforme MATRIZ-64.
- Base de partida: esta árvore, após o checkpoint (commits ABS02).
- Pontos de atenção:
  - A Onda 19 (cadências) vai precisar do `pledge.followup` com estados
    `pending → drafted → approved → scheduled` — o `agentTask` do Pledge já
    existe por step (esta onda) e a memória comercial já registra follow-ups.
  - A Onda 20 (LGPD) vai precisar de purge auditado — a memória comercial
    (`OpportunityMemory`) e o cache de embeddings são dados por
    oportunidade/texto e devem entrar no escopo de exportação/exclusão.
  - `prisma/migrations/20261206000000_abs02_embeddings_memory/` já está no
    helper de testes (`tests/helpers/pglite-test-db.ts`); a ABS03 deve
    manter a lista sincronizada se criar novas migrations.
  - `REDISMS_SYSTEM_BINARY` continua obrigatório p/ a suíte completa.
- **Nada nesta onda é GO.** G4 (auditor independente) e G7 (Marcelo) seguem
  pendentes; Windows real não homologado; inferência real BLOQUEADA (G172).
