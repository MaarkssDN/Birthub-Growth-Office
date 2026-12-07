# CHECKPOINT ABS03 — Fechamento da onda

Data: 2026-12-06. Executor-coordenador ABS03 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
Commits git locais: `75e08a8` (T01), `39a92bc` (T02–T05), `b937aa3` (T06),
`43a5906` (T07) + este checkpoint (T08).

## Estados das 8 tarefas

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS03-T01 Agendador de follow-ups BullMQ (Onda 19) | **VALIDADA** | `evidencias/ABSOLUTE/ABS03/ABS03-T01/RELATORIO.md` + `tests/unit/abs03-cadence.test.ts` (11) + `tests/queue/abs03-cadence-restart.test.ts` (3) |
| ABS03-T02 Supressão/opt-out e relatório de cadência (Onda 19) | **VALIDADA** | `ABS03-T02/RELATORIO.md` + `tests/api/abs03-api.test.ts` |
| ABS03-T03 Timeline de relacionamento (Onda 20) | **VALIDADA** | `ABS03-T03/RELATORIO.md` + `tests/unit/abs03-timeline-consent.test.ts` |
| ABS03-T04 Direitos do titular — exportação (Onda 20) | **VALIDADA** | `ABS03-T04/RELATORIO.md` + `tests/unit/abs03-lgpd.test.ts` + API/E2E |
| ABS03-T05 Correção, exclusão e consentimento (Onda 20) | **VALIDADA** | `ABS03-T05/RELATORIO.md` + `tests/unit/abs03-lgpd.test.ts` + `tests/unit/abs03-prisma-cadence-lgpd.test.ts` |
| ABS03-T06 E2E jornada completa (Ondas 19+20) | **VALIDADA** | `ABS03-T06/RELATORIO.md` + `tests/e2e-mock/abs03-journey.test.ts` (1) |
| ABS03-T07 Docs e gates | **VALIDADA** | `ABS03-T07/RELATORIO.md` + `docs/onda-19/RELATORIO.md` + `docs/onda-20/RELATORIO.md` + logs brutos |
| ABS03-T08 Checkpoint ABS03 | **CONCLUIDA** | Este arquivo |

Correspondência com a MATRIZ-64: as 8 linhas ABS03-T01..T08 da matriz
(agendador, estados, supressão, relatório, timeline, endpoints do titular,
consentimento+retenção, purge) estão **VALIDADA**; a matriz segue com 66
linhas (sem linhas novas). As tarefas de execução T06 (E2E), T07 (docs/gates)
e T08 (checkpoint) são a validação/entrega dessas 8 linhas.

## Números reais (nada declarado sem execução)

- Gates: typecheck exit 0; lint exit 0 (**0 erros / 95 warnings**, baseline
  ABS02 — nenhum warning novo); testes **308/308, 58 arquivos** (baseline
  266 + **42 novos**); build exit 0.
- Novos testes: cadência 11, restart BullMQ 3, timeline/consentimento 4,
  LGPD 8, Prisma cadência/LGPD 6, API 9, E2E jornada 1 = **42**.
- Playwright: **não aplicável** — sem UI de cadência/LGPD no web app nesta
  onda (fluxos API-only; registrado na T06).
- Infra verificada: PG 16 cluster `bgo:5437` online; Redis 7.4.0 em 6387
  (PONG via `redis-cli` do infra-bgo.sh); `REDISMS_SYSTEM_BINARY` segue
  obrigatório para a suíte completa (B-ABS02-03).
- Migração aplicada e validada: `20261206010000_abs03_cadence_lgpd`
  (Cadence, TimelineEvent, ConsentRecord, RetentionPolicy, PurgeRecord);
  helper de testes PGlite sincronizado; Prisma Client regenerado offline
  (6.19.3).

## Achados corrigidos nesta onda (com teste que prova)

1. **Idempotência do follow-up por cadência** — a chave
   `cadence-followup:<cadenceId>` deduplicava o segundo ciclo da mesma
   cadência (job "fantasma"). Corrigido: chave por vencimento
   (`...:<nextFollowUpAt>`) + cancelamento pelo `jobId` armazenado.
2. **Gap pré-existente: `leadId` não vinculado** — `promoteCompany` /
   `onboardVoluntaryLead` não ligavam a oportunidade ao lead; sem isso os
   gates de opt-out/consentimento não alcançavam a cadência. Corrigido no
   domínio (memória + Prisma) e no onboarding.
3. **`PrismaStore.updateLead` ignorava `undefined`** — a anonimização LGPD
   falharia silenciosamente no Postgres. Corrigido: `undefined` explícito
   em campo anulável vira `NULL`.
4. **Empate de `createdAt` no consentimento** — dois registros no mesmo
   milissegundo faziam `latest()` devolver o grant em vez do revoke.
   Corrigido com `seq` monotônico (coluna `seq SERIAL` + contador em memória).

## Bloqueios reais

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS03-01 | `pnpm` sumiu do PATH da VM durante a onda (binário ausente; reinstalado localmente em `~/.local/bin`, pnpm 12.26.0; `packageManager` do repo: 12.18.0) | — | Verificar o PATH/provisionamento da VM antes da ABS04 |
| Herdados | B-ABS02-01 (Ollama ausente), B-ABS02-02 (pgvector/superuser), B-ABS02-03 (redis-memory-server), B-ABS02-04 (Playwright headless_shell), B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02 | sem alteração |
| Flake | "Unhandled Rejection: Connection is closed" (ioredis) no teardown em sequência em 1 de 3 execuções dos arquivos com Redis; testes passaram em todas | ABS03-T07/RELATORIO.md | observar na ABS04; não é falha de produto |

## Handoff para a ABS04

- Próxima onda: ABS04 (ondas 21–22: analytics + multi-workspace/RBAC),
  conforme MATRIZ-64.
- Base de partida: esta árvore, após o checkpoint (commits ABS03).
- Pontos de atenção:
  - O relatório semanal de cadência (`GET /api/cadence/report`) é a semente
    do dashboard de funil da Onda 21 — os números já reconciliam com as
    fontes; a Onda 21 deve estender o mesmo padrão (teste de consistência).
  - A timeline (`TimelineEvent`) e os `AuditEvent`s são as fontes de
    cohort/tempo-por-estágio da Onda 21; o `PurgeRecord` alimenta a
    auditoria de retenção.
  - O RBAC da Onda 22 deve cobrir as novas rotas: hoje a LGPD usa
    owner (exclusão/purge/retenção) e owner/operator/approver (demais);
    o papel `auditor` (read-only) ainda não existe como restrição nessas
    rotas — a Onda 22 deve mapear cada rota nova para os 4 papéis.
  - `OpportunityMemory` e `EmbeddingCache` já entram no escopo LGPD
    (exportação/exclusão/purge) — a Onda 21 não deve somar métricas de
    dados anonimizados como se fossem ativos.
  - `tests/helpers/pglite-test-db.ts` já inclui a migration ABS03; a ABS04
    deve manter a lista sincronizada se criar novas migrations.
  - `REDISMS_SYSTEM_BINARY` continua obrigatório p/ a suíte completa.
  - Pendência de UI: cadência/relatório/LGPD são API-only — a Onda 21
    (dashboard) é o momento natural de dar superfície visual a esses dados.
- **Nada nesta onda é GO.** G4 (auditor independente) e G7 (Marcelo) seguem
  pendentes; Windows real não homologado; inferência real BLOQUEADA (G172).
