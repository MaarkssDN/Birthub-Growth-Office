# HANDOFF — ABS02 → ABS03

## De → Para

- De: onda ABS02 (coordenador: ABS02-coordenador)
- Para: onda ABS03 (coordenador: a definir)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commit git local atual: ver `git log --oneline -1` (8 commits ABS02 sobre
  `7285250` (ABS01)).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não
  foram tocados; mtime do zip: 2026-12-06 07:10, anterior à onda).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 95 warnings ·
  testes [x] 266/266 (51 arquivos) · Playwright [x] 17/17 (jornada Onda 16).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `packages/ai/src/{prompts,agents,embeddings,benchmark,evaluation}.ts`,
    `packages/ai/src/router.ts`, `packages/ai/src/index.ts`,
    `packages/ai/src/providers/mock.ts`
  - `packages/commercial/src/{orchestrator,opportunity-memory}.ts`,
    `packages/commercial/src/index.ts`, `packages/commercial/package.json`,
    `pnpm-lock.yaml`
  - `packages/contracts/src/event.ts`
  - `packages/db/src/{embedding-cache,opportunity-memory-store}.ts`,
    `packages/db/src/index.ts`
  - `prisma/schema.prisma`,
    `prisma/migrations/20261206000000_abs02_embeddings_memory/migration.sql`
  - `apps/api/src/{app,index}.ts`, `apps/worker/src/mission-jobs.ts`
  - `apps/web/src/api.ts`, `apps/web/src/office/{event-visual,useOfficeEvents}.ts`
  - `scripts/pw-abs02-journey.mjs`, `tests/helpers/pglite-test-db.ts`
  - 8 arquivos de teste novos (`tests/unit/abs02-*.test.ts`,
    `tests/e2e-mock/abs02-journey.test.ts`)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS02-T01 agentTask em steps (Onda 16) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T01/` |
| ABS02-T02 E2E + Playwright (Onda 16) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T02/` |
| ABS02-T03 Embeddings locais (Onda 17) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T03/` |
| ABS02-T04 Benchmark + router (Onda 17) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T04/` |
| ABS02-T05 Memória comercial (Onda 28) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T05/` |
| ABS02-T06 Avaliação de qualidade (Onda 28) | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T06/` |
| ABS02-T07 Docs e gates | VALIDADA | `evidencias/ABSOLUTE/ABS02/ABS02-T07/` |
| ABS02-T08 Checkpoint ABS02 | CONCLUIDA | `evidencias/ABSOLUTE/ABS02/CHECKPOINT-ABS02.md` |

## Backlog herdado (da MATRIZ-128-REVERIFICADA.csv)

- REABERTAS: N11-T01 (G172, credencial), S14-T02 (Windows) — sem alteração.
- PARCIAIS desta onda: nenhuma (8/8 VALIDADA; T08 CONCLUIDA).
- MATRIZ-64: 66 linhas (64 + 2 da Onda 28, ABS02-T09/T10, VALIDADA).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS02-01 | Ollama ausente (sem `nomic-embed-text`) | `docs/onda-17/ADR-001-embeddings-locais.md` | Instalar Ollama p/ migrar embeddings (opt-in documentado) |
| B-ABS02-02 | pgvector exige superuser p/ role `bgo`; inexistente no PGlite | ADR-001 | Manter tabela própria; reavaliar se houver superuser |
| B-ABS02-03 | `redis-memory-server` baixa Redis stable a cada run e trava no proxy | `ABS02-T07/RELATORIO.md` | Usar `REDISMS_SYSTEM_BINARY` (binário local 7.4.0) |
| B-ABS02-04 | Playwright headless_shell-1148 ausente | `scripts/pw-abs02-journey.mjs` | Usar Chrome for Testing 156 existente ou instalar o shell |
| Herdados | B1/B2/B3-G172/B4/B5 | RELATORIO-TECNICO-FINAL §5 | ABS03 não resolve; aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — sem alteração.
- G4 (auditoria independente) e G7 (aprovação humana) — pendentes.
- Onda 19/20 (ABS03): cadências + LGPD — ver CHECKPOINT-ABS02.md (handoff).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json`
   antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.

---

# HANDOFF — ABS03 → ABS04

## De → Para

- De: onda ABS03 (coordenador: ABS03-coordenador)
- Para: onda ABS04 (coordenador: a definir)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commits git locais: `75e08a8` (T01), `39a92bc` (T02–T05), `b937aa3` (T06),
  `43a5906` (T07) + checkpoint ABS03 (T08).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não
  foram tocados).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 95 warnings ·
  testes [x] 308/308 (58 arquivos) · Playwright [ ] N/A (sem UI de cadência/LGPD).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `packages/commercial/src/{cadence,timeline,consent,lgpd}.ts`,
    `packages/commercial/src/{index,opportunity-memory,opportunity-store,orchestrator}.ts`
  - `packages/ai/src/embeddings.ts`
  - `packages/db/src/{cadence-lgpd-stores,embedding-cache,opportunity-memory-store,index,store,scout-store}.ts`
  - `prisma/schema.prisma`, `prisma/migrations/20261206010000_abs03_cadence_lgpd/migration.sql`
  - `apps/worker/src/{cadence-jobs,persistent-queue,index}.ts`
  - `apps/api/src/{app,index}.ts`
  - `tests/helpers/pglite-test-db.ts`
  - 6 arquivos de teste novos (`tests/unit/abs03-*.test.ts`,
    `tests/queue/abs03-cadence-restart.test.ts`, `tests/api/abs03-api.test.ts`,
    `tests/e2e-mock/abs03-journey.test.ts`)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS03-T01 Agendador de follow-ups BullMQ (Onda 19) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T01/` |
| ABS03-T02 Supressão/opt-out e relatório de cadência (Onda 19) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T02/` |
| ABS03-T03 Timeline de relacionamento (Onda 20) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T03/` |
| ABS03-T04 Direitos do titular — exportação (Onda 20) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T04/` |
| ABS03-T05 Correção, exclusão e consentimento (Onda 20) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T05/` |
| ABS03-T06 E2E jornada completa (Ondas 19+20) | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T06/` |
| ABS03-T07 Docs e gates | VALIDADA | `evidencias/ABSOLUTE/ABS03/ABS03-T07/` |
| ABS03-T08 Checkpoint ABS03 | CONCLUIDA | `evidencias/ABSOLUTE/ABS03/CHECKPOINT-ABS03.md` |

## Backlog herdado (da MATRIZ-64)

- MATRIZ-64: 66 linhas; as 8 da ABS03 estão VALIDADA.
- Pendências: UI de cadência/relatório/LGPD (API-only nesta onda); RBAC das
  rotas novas para o papel `auditor` (Onda 22); `pnpm` sumiu do PATH da VM
  (B-ABS03-01).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS03-01 | `pnpm` ausente do PATH durante a onda; reinstalado em `~/.local/bin` (12.26.0; repo pin 12.18.0) | CHECKPOINT-ABS03 | Verificar PATH/provisionamento antes da ABS04 |
| Flake | ioredis "Connection is closed" no teardown em 1/3 execuções dos testes com Redis | ABS03-T07/RELATORIO.md | Observar na ABS04 |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02 | ABS04 não resolve; aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — sem alteração.
- G4 (auditoria independente) e G7 (aprovação humana) — pendentes.
- Onda 21/22 (ABS04): analytics + multi-workspace/RBAC — ver CHECKPOINT-ABS03.md (handoff).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json`
   antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.

---

# HANDOFF — ABS04 → ABS05

## De → Para

- De: onda ABS04 (coordenador: ABS04-coordenador)
- Para: onda ABS05 (coordenador: a definir)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commits git locais: `e04e1db` (T01–T04), `dc0ec15` (T05), `0b63be4` (T06),
  `4a78b80` (T05/T06/T07 + correções P0), `5b16e2e` (artefatos Playwright)
  + checkpoint ABS04 (T08).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não
  foram tocados).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 95 warnings ·
  testes [x] 384/384 (64 arquivos) · Playwright [x] 18/18 (jornada Ondas 21/22).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `packages/commercial/src/{analytics,rbac,workspace-config,auth,store}.ts`,
    `packages/commercial/src/index.ts`
  - `packages/db/src/{workspace-config-store,cadence-lgpd-stores,opportunity-memory-store,scout-store,store,index}.ts`
  - `prisma/schema.prisma`, `prisma/migrations/20261206020000_abs04_workspace_config/migration.sql`
  - `apps/api/src/{app,index}.ts`
  - `apps/web/src/{onda21-views,api,App}.tsx`
  - `scripts/pw-abs04-journey.mjs`
  - `tests/helpers/pglite-test-db.ts`
  - 7 arquivos de teste novos (`tests/unit/abs04-*.test.ts`,
    `tests/api/abs04-api.test.ts`, `tests/e2e-mock/abs04-journey.test.ts`)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS04-T01 Dashboard de funil (Onda 21) | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T01/` |
| ABS04-T02 Cohort, tempo por estágio e exportação (Onda 21) | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T02/` |
| ABS04-T03 Isolamento multi-workspace (Onda 22) | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T03/` |
| ABS04-T04 RBAC granular (Onda 22) | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T04/` |
| ABS04-T05 UI de cadência/LGPD/analytics | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T05/` |
| ABS04-T06 E2E jornada Ondas 21+22 | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T06/` |
| ABS04-T07 Docs e gates | VALIDADA | `evidencias/ABSOLUTE/ABS04/ABS04-T07/` |
| ABS04-T08 Checkpoint ABS04 | CONCLUIDA | `evidencias/ABSOLUTE/ABS04/CHECKPOINT-ABS04.md` |

## Backlog herdado (da MATRIZ-64)

- MATRIZ-64: 66 linhas; as 8 da ABS04 estão VALIDADA.
- Pendências: enforcement de `allowedProviders` no gateway (Onda 29);
  `User.email` @unique global (F-ABS04-03); PDF do relatório executivo (sem
  gerador local sem custo); `infra-bgo.sh` incompatível com o PG 17.5 atual.

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS04-01 | Cluster PG 16 sumiu na troca de VM; novo cluster PG 17.5 subido manualmente como usuário `bgo` | CHECKPOINT-ABS04 | Atualizar `infra-bgo.sh` ou documentar o procedimento na ABS05 |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02 | ABS05 não resolve; aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — sem alteração.
- G4 (auditoria independente) e G7 (aprovação humana) — pendentes.
- Onda 23/24/25/26 (ABS05): enriquecimento/importadores/omnichannel seguro +
  rate limiting centralizado + identidade em tarefas enfileiradas — ver
  CHECKPOINT-ABS04.md (handoff).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json`
   antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.

---

# HANDOFF — ABS05 → ABS06

## De → Para

- De: onda ABS05 (coordenador: ABS05-coordenador)
- Para: onda ABS06 (coordenador: a definir)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commits git locais: `7dd24f2` (T01), `6905cff` (T02), `bb122b9` (T03), `bfe47be` (T04),
  `db03741` (T05), `44541ed` (T06), `6ec71a5` (fiação API/UI + infra + docs)
  + checkpoint ABS05 (T08).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não foram tocados).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 95 warnings ·
  testes [x] 435/444 no run completo (9 skipped = flake de porta 6392, 9/9 isolado — efetivo
  444/444) · Playwright [ ] não rodado nesta onda (sem jornada nova; UI validada por
  typecheck/lint/build + testes de API).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `packages/commercial/src/{cnpj-source,claims-library,enrichment,channels,central-rate-limit,job-identity,observability,index}.ts`
  - `apps/api/src/{app,index}.ts`
  - `apps/worker/src/mission-jobs.ts`
  - `apps/web/src/{App,api,onda23-views}.tsx`
  - `scripts/infra-bgo-pg17.sh` (novo; PG 17.5 + Redis 7.4.0)
  - `tests/worker/persistent.test.ts` (enqueues demo-flow com envelope __identity)
  - 7 arquivos de teste novos (`tests/unit/abs05-*.test.ts`, `tests/api/abs05-api.test.ts`)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS05-T01 Onda 23: spike CNPJ aberta | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T01/` |
| ABS05-T02 Onda 24: biblioteca de conteúdo e claims | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T02/` |
| ABS05-T03 Onda 25: enriquecimento e verificação | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T03/` |
| ABS05-T04 Onda 26: canais supervisionados (dry-run) | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T04/` |
| ABS05-T05 Rate limiting centralizado + identidade em jobs | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T05/` |
| ABS05-T06 Onda 27 (parcial): escala e observabilidade | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T06/` |
| ABS05-T07 Docs e gates | VALIDADA | `evidencias/ABSOLUTE/ABS05/ABS05-T07/` |
| ABS05-T08 Checkpoint ABS05 | CONCLUIDA | `evidencias/ABSOLUTE/ABS05/CHECKPOINT-ABS05.md` |

## Backlog herdado (da MATRIZ-64)

- MATRIZ-64: 66 linhas; as 8 da ABS05 estão VALIDADA.
- Pendências: ingestão real de fatia CNPJ (B-ABS05-01); filas BullMQ dedicadas `ia`/`outreach`
  (dashboard mostra zeros honestos); enforcement de `allowedProviders` no gateway (Onda 29);
  `User.email` @unique global (F-ABS04-03); `infra-bgo.sh` obsoleto (preservado como evidência).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS05-01 | Base CNPJ aberta inalcançável daqui (HEAD → HTTP 404 via proxy); base integral ~8 GB / ~27 GB / 73 mi estabelecimentos | CHECKPOINT-ABS05 | Conector PLANEJADO; fatia filtrada só com download verificado + decisão do Marcelo |
| B-ABS05-02 | Flake de porta no run completo: `tests/api/abs03-api.test.ts` — `Port 6392 already in use` (9 skipped; 9/9 isolado) | CHECKPOINT-ABS05 | Observar na ABS06 |
| B-ABS04-01 | Cluster PG 16 sumiu na troca de VM | CHECKPOINT-ABS05 | Resolvido/registrado: `scripts/infra-bgo-pg17.sh` (PG 17.5); troca 16.15 → 17.5 registrada |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02 | ABS06 não resolve; aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — sem alteração.
- G4 (auditoria independente) e G7 (aprovação humana) — pendentes.
- Ingestão real de fatia CNPJ (B-ABS05-01).
- Onda 27 completa / ABS06: homologação PG/Redis/Prisma + E2E com persistência compartilhada +
  gates automatizados + remediação das 36 vulnerabilidades da ABS01-T05 — ver CHECKPOINT-ABS05.md (handoff).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json` antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.

---

# HANDOFF — ABS06 → ABS07

## De → Para

- De: onda ABS06 (coordenador: ABS06-coordenador)
- Para: onda ABS07 (coordenador: a definir)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commits git locais: `151ee3b` (T01), `541349b` (T02), `3b0c37b` (T01
  addendum I-ABS06-VM), `58d42ce` (T04), `06e02c4` (T03), `acf1bd1` (T05),
  `cec3fab` (T06), `53060fe` (T07) + checkpoint ABS06 (T08).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não foram tocados).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 95 warnings ·
  testes [x] 451/451, 0 erros não tratados (gate run 3, OVERALL PASS) ·
  audit [x] 0 vulnerabilidades · cobertura [x] linhas 80,46% / branches 61,35%
  (meta 90%/80% NÃO atingida).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `apps/worker/src/{dedicated-queues,persistent-queue,mission-jobs}.ts`
  - `apps/api/src/index.ts` (produtor `DedicatedQueueSet`, dashboard real)
  - `packages/commercial/src/queue-port.ts` (`outreach-dispatch`, `countsByQueue`)
  - `scripts/abs06-e2e-real.mjs` (novo), `scripts/bgo-gates.sh` + `bgo-gates.ps1` (novos)
  - `scripts/bgo-setup.ps1` (S14-O01), `scripts/bgo-start.ps1` (porta do Web)
  - `vitest.config.ts` (cobertura v8), `package.json` + `pnpm-lock.yaml`
    (`@vitest/coverage-v8@4.1.12`, tsx/redis-memory-server/vitest4/zod4, overrides)
  - `packages/contracts/src/{domain,event}.ts` (`z.record` → 2 args, zod 4)
  - `docs/gates.md` (novo), `docs/onda-27/RUNBOOK.md` (seção 6, filas)
  - `evidencias/ascension/s14/checklist-windows.md` (S14-O01/O04/O05/O06)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS06-T01 Homologação PG 17.5/Prisma real | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T01/` |
| ABS06-T02 Redis real + filas dedicadas | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T02/` |
| ABS06-T03 E2E com persistência compartilhada | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T03/` |
| ABS06-T04 Remediação das 36 vulnerabilidades | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T04/` |
| ABS06-T05 Cobertura de código | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T05/` |
| ABS06-T06 Gates automatizados | VALIDADA | `evidencias/ABSOLUTE/ABS06/ABS06-T06/` |
| ABS06-T07 Homologação Windows (leitura) | BLOQUEADA (B-WIN) | `evidencias/ABSOLUTE/ABS06/ABS06-T07/` |
| ABS06-T08 Checkpoint ABS06 | CONCLUIDA | `evidencias/ABSOLUTE/ABS06/CHECKPOINT-ABS06.md` |

## Divergência matriz × despacho (ver CHECKPOINT-ABS06)

A MATRIZ-64 planejava T04=Gates, T05=Re-gerar baseline, T06=Remediação,
T07=Cobertura, sem Windows; o despacho executou T04=Remediação,
T05=Cobertura, T06=Gates, T07=Windows (leitura). A matriz foi atualizada
pelo conteúdo executado; **ABS06-T05 da matriz ("Re-gerar baseline
documentada G01-T05") permanece PENDENTE** (não despachada, não
executada). A T07 despachada (Windows, BLOQUEADA) não tem linha na
matriz da ABS06 — a homologação Windows vive em ABS08-T04.

## Backlog para ABS07 (da MATRIZ-64 + desta onda)

- MATRIZ-64: ABS07-T01 49 controles sem nome acessível; T02 trap de foco;
  T03 menu mobile; T04 rig GLB + preload; T05 responsivo/mobile e foco;
  T06 tema claro (P-01); **T07 zerar os 95 warnings de lint (não mais
  100 — contagem atualizada nesta onda)**; T08 checkpoint.
- Desta onda: `PrismaChannelsStore` (dry-runs de outreach do worker hoje
  vivem na memória do processo; backlog T02/T03); correção do
  `bgo-start.sh` (porta do Web, S14-O06); flake
  `tests/queue/abs03-cadence-restart.test.ts`; cobertura rumo a 90%/80%
  (UI, entrypoints, stores contra PG real); migrar o formato das chaves
  idempotentes (`:` rejeitado pelo BullMQ 5.81 — hoje em 5.58.0).
- Infra: PG 17.5 (5437) + Redis 7.4.0 (6387) em loopback — **recriar após
  troca de VM** com `~/workspace/bgo-infra/setup-pg17-bgo.mjs` +
  `scripts/infra-bgo-pg17.sh`. `REDISMS_SYSTEM_BINARY` é exportado pelo
  gate sozinho; sem ele as 7 suítes BullMQ falham no `beforeAll`.

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-WIN | Sem Windows real; PowerShell ausente (`which pwsh powershell` → exit 1); `.ps1` e `bgo-gates.ps1` nunca executados | CHECKPOINT-ABS06, ABS06-T07 | Homologação no Windows do Marcelo (ABS08-T04) |
| B-ABS06-01 | Cobertura abaixo da meta 90%/80% (linhas 80,46%, branches 61,35%) | CHECKPOINT-ABS06, ABS06-T05 | Testes novos em ondas futuras |
| B-ABS06-02 | Flake `abs03-cadence-restart.test.ts` (timing de delayed jobs) | CHECKPOINT-ABS06, ABS06-T06 | Investigar ou tolerar no teste |
| I-ABS06-VM | VM substituída (4ª troca) no meio da T04; cluster PG destruído e recriado; T01 re-homologada | CHECKPOINT-ABS06, ABS06-T01 | Recriar infra após cada troca de VM (scripts acima) |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5, B-ABS05-01 (CNPJ PLANEJADO, 404) | CHECKPOINT-ABS02/ABS05 | Aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — ABS07-T06.
- G4 (auditoria independente — Silas reservado; dossiê em ABS08-T01/T02) e G7 (aprovação humana; checklist em ABS08-T03).
- Ingestão de fatia CNPJ (B-ABS05-01).
- Homologação Windows (B-WIN → ABS08-T04).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json` antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.

# HANDOFF — ABS07 → ABS08

## De → Para

- De: onda ABS07 (coordenador: ABS07-coordenador)
- Para: onda ABS08 (coordenador: a definir — auditoria Silas + empacotamento final)
- Data: 2026-12-06
- Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`

## Estado da árvore

- Commits git locais: `771bfd9` (T01), `20f1cb9` (T02), `27b602a`
  (T02/T03), `c7b42bf` (T01–T04), `0e53d64` (T05), `be2c75f` (T06),
  `9e34b20` (T07) + checkpoint ABS07 (T08).
- Original 434/434: [ ] não re-conferido nesta onda (original e zip base não foram tocados).
- Gates: typecheck [x] exit 0 · build [x] exit 0 · lint [x] 0 erros / 0 warnings
  (`MAX_WARNINGS=0`) · testes [x] 456/456, 0 erros não tratados (gate run
  `20261206T224100Z`, OVERALL PASS) · audit [x] 0 vulnerabilidades ·
  cobertura [x] linhas 80,15% / branches 61,37% (meta 90%/80% NÃO atingida).
- Visual Playwright [x] 23/23 PASS · E2E real [x] 33/33 PASS (apiExit=0, workerExit=0).
- Arquivos alterados nesta onda (fontes, fora evidências):
  - `apps/web/src/{views,App,api,onda12-views,onda13-views,onda14-views}.tsx`
    + `apps/web/src/a11y.ts` (novo, `useFocusTrap`) + `apps/web/src/office/characters.tsx`
    (preload GLB + animação de entrada) + `apps/web/src/styles.css`
    (menu mobile, `.input`/`.input-field`/`.select-input`, `#main:focus`)
  - `apps/api/src/{app,index}.ts` (tipagem, `channelsStore` Prisma)
  - `apps/worker/src/index.ts` (`channels` no `WorkerStores`/`resolveWorkerStores`/`createWorker`)
  - `packages/ai/src/index.ts`, `packages/commercial/src/{icp-engine,icp-store,communication-sandbox,offer-catalog}.ts`,
    `packages/db/src/{onda12-stores.ts,channels-store.ts}` (novo `PrismaChannelsStore`)
  - `prisma/schema.prisma` + `prisma/migrations/20261206030000_abs07_channels_store/`
    (8ª migração; tabelas 38 → 42)
  - `scripts/bgo-gates.sh` (`MAX_WARNINGS` 95 → 0), `scripts/bgo-start.sh`
    (repassa `--port $WEB_PORT` ao vite, SEM `--`), `scripts/abs07-*.{mjs,py,sh}`
    (scanners, fixes de lint, E2E real, reset de senha)
  - `tests/api/abs07-channels-store.test.ts` (novo),
    `tests/worker/abs07-channels-worker.test.ts` (novo),
    `tests/nexus/nexus-n10.test.ts` (Redis 6392 → 6394),
    `tests/helpers/pglite-test-db.ts` (migração nova na lista)
  - `docs/gates.md`, `docs/onda-26/RELATORIO.md`, `README.md` (armadilha da senha do seed)

## Tarefas desta onda

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS07-T01 49 controles sem nome acessível | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T01/` |
| ABS07-T02 Trap de foco + foco na rota | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T02/` |
| ABS07-T03 Menu mobile + `.input` | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T03/` |
| ABS07-T04 Personagens 3D | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T04/` |
| ABS07-T05 Lint zero | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T05/` |
| ABS07-T06 Pendências herdadas | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T06/` |
| ABS07-T07 Docs e gates | VALIDADA | `evidencias/ABSOLUTE/ABS07/ABS07-T07/` |
| ABS07-T08 Checkpoint ABS07 | CONCLUIDA | `evidencias/ABSOLUTE/ABS07/CHECKPOINT-ABS07.md` |

## Backlog herdado (da MATRIZ-64)

- ABS08: auditoria independente do Silas (G4, ABS08-T01/T02) +
  empacotamento final `BIRTHUB-GROWTH-OFFICE-ABSOLUTE.zip` (SHA
  obrigatoriamente diferente do FINAL) + homologação Windows (B-WIN,
  ABS08-T04) + checklist G7 (ABS08-T03).
- P-01 tema claro: proposta com 23 pares AA verificada (23/23 PASS) —
  pronta-para-decisão do Marcelo; NÃO implementar sem decisão.
- B-ABS07-02: seed reescreve `var/bgo-admin-initial-password.txt` a
  partir de testes PGlite (I-ABS07-PW) — corrigir o seed ou isolar o
  arquivo em testes.
- B-ABS07-03: drift schema × migrations (8 `DROP DEFAULT`
  pré-existentes) — avaliar migração de alinhamento.
- `CommercialOfferItem` sem `rejectedBy`/`rejectedReason` (gap de
  contrato+schema).
- Cobertura rumo a 90%/80% (hoje 80,15%/61,37%).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-WIN | Sem Windows real; PowerShell ausente; `.ps1` nunca executados; `bgo-start.ps1` provavelmente com o mesmo problema do `--` | CHECKPOINT-ABS07, ABS07-T06(b) | Homologação no Windows do Marcelo (ABS08-T04) |
| B-ABS07-01 | Cobertura abaixo da meta 90%/80% | CHECKPOINT-ABS07 | Testes novos em ondas futuras |
| B-ABS07-02 | Seed reescreve a senha do owner a partir de testes PGlite | CHECKPOINT-ABS07, ABS07-T07 (I-ABS07-PW) | Corrigir o seed em ABS08 |
| B-ABS07-03 | Drift schema × migrations pré-existente | CHECKPOINT-ABS07, ABS07-T06 | Avaliar migração de alinhamento |
| I-ABS07-VM | VM substituída (5ª troca) no meio da T05; PG/Redis recriados; logs `/tmp` perdidos | CHECKPOINT-ABS07, ABS07-T05 | Recriar infra após cada troca de VM (scripts acima) |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5, B-ABS05-01 (CNPJ PLANEJADO, 404), B-ABS06-02 (flake cadence-restart) | CHECKPOINT-ABS02/ABS05/ABS06 | Aguardam Marcelo/auditor |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — proposta verificada, pronta-para-decisão.
- G4 (auditoria independente — Silas reservado; dossiê em ABS08-T01/T02) e G7 (aprovação humana; checklist em ABS08-T03).
- Ingestão de fatia CNPJ (B-ABS05-01).
- Homologação Windows (B-WIN → ABS08-T04).
- D1–D6 de UX e S01 (pendentes desde o Conductor X).

## Regras (reafirmadas a cada handoff)

1. Uma única frente de edição por vez na mesma árvore; verificar `LOCK.json` antes de editar e atualizar o dono.
2. Nunca editar o original, o evoluído anterior nem o zip base.
3. Sem push/deploy; git local, sem remote.
4. Sem simular homologação, aprovação ou resultado; G4/G7 são do auditor e do Marcelo.
5. Kill switch nasce ligado; Devin bloqueado; R$ 0,00; dados sintéticos; loopback.
6. Antes de declarar qualquer estado, executar e anexar o log bruto.
7. **Após rodar a suíte, `var/bgo-admin-initial-password.txt` pode estar
   obsoleto (I-ABS07-PW)** — se o login falhar, rodar
   `bash scripts/abs07-reset-owner-password.sh` (nunca imprimir a senha).
8. **Prisma offline:** o fetch do Node aborta o TLS pelo proxy — usar
   `pnpm db:generate:offline` e as variáveis `PRISMA_SCHEMA_ENGINE_BINARY`
   + `PRISMA_QUERY_ENGINE_LIBRARY` para `migrate deploy`.
9. **Vitest direto precisa de `REDISMS_SYSTEM_BINARY`** (o gates exporta
   sozinho); sem ele as suítes BullMQ travam no `beforeAll`.
