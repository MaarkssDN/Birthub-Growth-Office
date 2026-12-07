# CHECKPOINT ABS05 — Fechamento da onda

Data: 2026-12-06. Executor-coordenador ABS05 (única frente de edição).
Árvore: `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
Commits git locais: `7dd24f2` (T01), `6905cff` (T02), `bb122b9` (T03), `bfe47be` (T04),
`db03741` (T05), `44541ed` (T06), `6ec71a5` (fiação API/UI + infra + docs)
+ este checkpoint (T08).

## Estados das 8 tarefas

| Tarefa | Estado | Evidência |
|---|---|---|
| ABS05-T01 Onda 23: spike CNPJ aberta | **VALIDADA** | `ABS05-T01/RELATORIO.md` + `packages/commercial/src/cnpj-source.ts` + `tests/unit/abs05-cnpj.test.ts` (5) + API + `docs/onda-23/RELATORIO.md`. Conector **PLANEJADO** (ingestão integral inviável; 0 bytes baixados). |
| ABS05-T02 Onda 24: biblioteca de conteúdo e claims | **VALIDADA** | `ABS05-T02/RELATORIO.md` + `packages/commercial/src/claims-library.ts` + `tests/unit/abs05-claims.test.ts` (10) + API + `docs/onda-24/RELATORIO.md` |
| ABS05-T03 Onda 25: enriquecimento e verificação | **VALIDADA** | `ABS05-T03/RELATORIO.md` + `packages/commercial/src/enrichment.ts` + `tests/unit/abs05-enrichment.test.ts` (8) + API + UI `onda23-views.tsx` + `docs/onda-25/RELATORIO.md` |
| ABS05-T04 Onda 26: canais supervisionados (dry-run) | **VALIDADA** | `ABS05-T04/RELATORIO.md` + `packages/commercial/src/channels.ts` + `tests/unit/abs05-channels.test.ts` (7) + API + `docs/onda-26/RELATORIO.md` |
| ABS05-T05 Rate limiting centralizado + identidade em jobs | **VALIDADA** | `ABS05-T05/RELATORIO.md` + `central-rate-limit.ts` + `job-identity.ts` + `tests/unit/abs05-rate-limit-identity.test.ts` (9, incl. Redis real 6387 compartilhado e falsificação no worker) |
| ABS05-T06 Onda 27 (parcial): escala e observabilidade | **VALIDADA** | `ABS05-T06/RELATORIO.md` + `packages/commercial/src/observability.ts` + `tests/unit/abs05-observability.test.ts` (9) + API + `docs/onda-27/RELATORIO.md` + `docs/onda-27/RUNBOOK.md` |
| ABS05-T07 Docs e gates | **VALIDADA** | `ABS05-T07/RELATORIO.md` + `docs/onda-23/` a `docs/onda-27/` + logs brutos |
| ABS05-T08 Checkpoint ABS05 | **CONCLUIDA** | Este arquivo |

Correspondência com a MATRIZ-64: as 8 linhas ABS05-T01..T08 estão **VALIDADA**; a matriz
segue com 66 linhas (sem linhas novas). Nota de mapeamento: os títulos da matriz dividem o
conteúdo de outra forma (T02 = CRUD claims, T03 = templates/Beacon, T04 = domínio, T05 =
score/confiança, T06 = adapters, T07 = fila de aprovação, T08 = rate limiting) — todos
cobertos pelas tarefas T02–T05 desta onda. A Onda 27 parcial (T06 da onda) não tem linha
própria na matriz; fica registrada neste checkpoint e na T07.

## Números reais (nada declarado sem execução)

- Gates: typecheck exit 0; lint exit 0 (**0 erros / 95 warnings**, idêntico ao baseline
  ABS04 — zero warnings novos); testes **435 passed / 0 failed / 9 skipped (444),
  70 arquivos** no run completo + **9/9 isolado** no arquivo flake (efetivo 444/444);
  build exit 0.
- Novos testes: CNPJ 5, claims 10, enriquecimento 8, canais 7, observabilidade 9,
  rate-limit/identidade 9, API ABS05 12 = **60** (384 + 60 = 444).
- Baseline pré-onda (árvore intacta): 383/384 — 1 falha = flake conhecido `EADDRINUSE
  127.0.0.1:5446` (pglite-persistence, documentado na ABS04); não reapareceu no run final.
- Infra verificada: PG **17.5** em 127.0.0.1:5437 + Redis **7.4.0** em 127.0.0.1:6387 (PONG),
  via o novo `scripts/infra-bgo-pg17.sh status`.

## Achados corrigidos nesta onda (com teste que prova)

1. **Gate de identidade publicava evento inválido** — `recordAudit` com `publishEvent`
   padrão publicava `audit.denied.v1` sem `reason` no payload do evento (erro de schema do
   eventBus). Corrigido com `publishEvent: false` (o registro append-only permanece).
2. **Regex de placeholders do Beacon não casava `:`** — `{{claim:claim-name}}` não era
   substituído. Corrigido (regex inclui `:` e `-`).
3. **Limites de rate-limit do briefing estavam errados** — o briefing citava "60/h por
   agente"; o código real tem 20/h por ator (`ai-task`/`ai-diagnose`). A política central
   preserva os limites reais; a divergência está registrada no relatório da T05.
4. **Teste novo de claims** chamava `approvedClaim` sobre claim já existente — corrigido
   para transicionar a claim existente.

## Bloqueios reais

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-ABS05-01 | Base CNPJ aberta inalcançável daqui: `HEAD` no diretório da RFB e na pasta `2026-11/` → HTTP 404 via proxy de egresso; base integral ~8 GB compactados / ~27 GB / 73 mi estabelecimentos | ABS05-T01/RELATORIO.md + `docs/onda-23/RELATORIO.md` | Conector PLANEJADO; ingestão de fatia filtrada só com download verificado + decisão do Marcelo (ABS06+ ou onda futura) |
| B-ABS05-02 | Flake de porta no run completo: `tests/api/abs03-api.test.ts` — `Port 6392 already in use` (redis-memory-server, colisão entre arquivos em paralelo) | ABS05-T07/RELATORIO.md + `test.log` + `test-abs03-isolated.log` (9/9 isolado) | Observar na ABS06; mesma família do flake 5446 da ABS04 |
| Herdados | B-ABS02-01/02/03/04, B1/B2/B3-G172/B4/B5 | CHECKPOINT-ABS02 | ABS06 não resolve; aguardam Marcelo/auditor |
| Herdados | B-ABS04-01 (cluster PG 16 sumiu) | — | **Resolvido/registrado nesta onda**: novo script `scripts/infra-bgo-pg17.sh` (PG 17.5); troca de versão 16.15 → 17.5 registrada como incidente |
| Flake | ioredis "Connection is closed" no teardown | 0 ocorrências nesta onda | observar na ABS06 |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — sem alteração.
- G4 (auditoria independente) e G7 (aprovação humana) — pendentes.
- Ingestão real de fatia CNPJ (B-ABS05-01) — aguardando decisão.
- `User.email` @unique global (F-ABS04-03) e `EmbeddingCache` sem workspaceId (F-ABS04-04)
  seguem como limitações registradas; enforcement de `allowedProviders` no gateway fica
  para a Onda 29.

## Handoff para a ABS06

- Próxima onda: ABS06 (homologação Postgres/Redis/Prisma + E2E com persistência compartilhada
  + gates automatizados + remediação das 36 vulnerabilidades da ABS01-T05).
- Base de partida: esta árvore, após o checkpoint (commits ABS05).
- Pontos de atenção:
  - O conector CNPJ está PLANEJADO (`CNPJ_SOURCE_REGISTRY.mode`); nenhuma rota baixa a base.
    `POST /api/cnpj/filter` só opera sobre linhas fornecidas pelo chamador (≤ 1000).
  - `verifyDomain` em modo seguro: `allowUnsafe` é 403 na API. Não liberar sem autorização
    expressa do Marcelo.
  - Canais: modo live NÃO existe (sem transporte; `requestLiveSend` sempre lança). Dry-runs
    registrados em memória por workspace.
  - Rate limiting central: em produção (`BGO_REDIS_URL`) o backend é o Redis 6387; em testes
    é memória. O cliente RESP mínimo (`RespRedisClient`) fala INCR/PEXPIRE/PING — sem ioredis
    no `@bgo/commercial`.
  - Identidade de jobs: todo job de missão enfileirado pela API carrega `__identity`; o
    worker rejeita sem identidade/forjado/stale. `tests/worker/persistent.test.ts` foi
    atualizado para o novo contrato (3 enqueues de `demo-flow` com envelope).
  - Filas dedicadas `ia`/`outreach` ainda não existem no BullMQ — o dashboard as mostra com
    zeros/`null` honestos; a ABS06 deve criá-las na homologação do Redis persistente.
  - `infra-bgo.sh` (ABS01) está obsoleto (usa `pg_ctlcluster 16`); o vigente é
    `scripts/infra-bgo-pg17.sh`. Não apagar o antigo (evidência histórica).
  - Flakes de porta em paralelo (5446 PGlite, 6392 redis-memory-server): se reaparecerem,
    re-rodar isolado e registrar; não são regressão sem evidência de mudança no arquivo.
- **Nada nesta onda é GO.** G4 (auditor independente) e G7 (Marcelo) seguem pendentes;
  Windows real não homologado; inferência real BLOQUEADA (G172); nenhum envio externo real
  aconteceu (dry-run only, `sent: false` em todos os registros).
