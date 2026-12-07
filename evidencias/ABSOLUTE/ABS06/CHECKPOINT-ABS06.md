# CHECKPOINT — ABS06 (Birthub Growth Office, missão ABSOLUTE)

- **Data:** 2026-12-06 (noite, -03)
- **Coordenador:** ABS06-coordenador (única frente de edição na árvore)
- **Árvore:** `~/workspace/Birthub-Growth-Office-ABSOLUTE-work/Birthub-Growth-Office/`
- **Commits desta onda:** `151ee3b` (T01), `541349b` (T02), `3b0c37b`
  (T01 addendum I-ABS06-VM), `58d42ce` (T04), `06e02c4` (T03),
  `acf1bd1` (T05), `cec3fab` (T06), `53060fe` (T07) + checkpoint (T08)
- **Veredito da onda:** 7 de 8 tarefas VALIDADA/CONCLUIDA; 1 BLOQUEADA
  (T07 Windows, B-WIN). **Nada é GO:** G4 pendente (sem auditor
  independente), G7 pendente do Marcelo, Windows não homologado,
  inferência real BLOQUEADA (G172), nenhum envio externo real.

## Estado das tarefas

| Tarefa (despacho) | Estado | Evidência |
|---|---|---|
| ABS06-T01 Homologação PG 17.5/Prisma real | **VALIDADA** | `evidencias/ABSOLUTE/ABS06/ABS06-T01/` |
| ABS06-T02 Redis real + filas dedicadas | **VALIDADA** | `evidencias/ABSOLUTE/ABS06/ABS06-T02/` |
| ABS06-T03 E2E com persistência compartilhada | **VALIDADA** | `evidencias/ABSOLUTE/ABS06/ABS06-T03/` |
| ABS06-T04 Remediação das 36 vulnerabilidades | **VALIDADA** | `evidencias/ABSOLUTE/ABS06/ABS06-T04/` |
| ABS06-T05 Cobertura de código | **VALIDADA** (medição; meta não atingida) | `evidencias/ABSOLUTE/ABS06/ABS06-T05/` |
| ABS06-T06 Gates automatizados | **VALIDADA** | `evidencias/ABSOLUTE/ABS06/ABS06-T06/` |
| ABS06-T07 Homologação Windows (leitura) | **BLOQUEADA** (B-WIN) | `evidencias/ABSOLUTE/ABS06/ABS06-T07/` |
| ABS06-T08 Checkpoint ABS06 | **CONCLUIDA** | este arquivo |

## Números reais (nada inventado)

- **Testes: 451 passed / 0 failed, 72 arquivos, 0 erros não tratados**
  (gate run 3, 2026-12-06 21:05 UTC). Baseline ABS05: 435 passed + 9
  skipped (444); agora 451/451 sem skips — os 7 testes novos são os da
  T02 (filas dedicadas). Regressão: nenhuma.
- **Lint: 0 erros / 95 warnings** (baseline mantida; 6 pacotes).
- **Typecheck: exit 0. Build: exit 0.**
- **Audit: 36 → 0 vulnerabilidades** (3 critical, 25 high, 8 moderate →
  0 em qualquer severidade; `pnpm audit` exit 0).
- **Cobertura: linhas 80,46% / branches 61,35%** (statements 76,23%,
  funções 70,83%). Meta 90%/80% **não atingida**: linhas −9,54 p.p.,
  branches −18,65 p.p. (variação de arredondamento entre execuções:
  80,46–80,47% / 61,35–61,36%).
- **T01:** `prisma migrate deploy` 7/7 no PG 17.5 real; `migrate status`
  "up to date"; 38 tabelas / 375 constraints / 78 índices; drill
  backup/restore verificado por contagem (dump 75.778 bytes, restore
  exit 0, contagens idênticas). `prisma migrate validate` **não existe**
  no Prisma 6.19.3 (validação equivalente via status + `migrate diff`).
- **T02:** 4 filas BullMQ dedicadas (`bgo-jobs`, `bgo-import`, `bgo-ia`,
  `bgo-outreach`) + `bgo-cadence`; 7/7 testes sobre Redis 7.4.0 real
  (persistência após restart, estado compartilhado API↔worker, rate
  limiting centralizado, identidade de jobs, heartbeat agregado).
- **T03:** E2E `scripts/abs06-e2e-real.mjs` — **33/33 passos PASS**:
  CSV → revisão humana → oportunidade → agent-task → missão Beacon →
  aprovação humana → claim/template aprovados → rascunho Beacon →
  dry-run (`sent: false`) → cadência → follow-up → analytics
  reconciliado (`reconciliation.ok=true`, 0 mismatches) → verificação
  direta no PG. API pid 12654 + worker pid 12659, SIGTERM exit 0.
- **T06:** gate `scripts/bgo-gates.sh` — **OVERALL PASS** (run 3):
  typecheck 88 s, lint 43 s, testes 161 s, build 105 s, audit 1 s,
  cobertura 101 s.

## Divergência matriz × despacho (registrada, não escondida)

A MATRIZ-64 planejava a ABS06 com outra numeração (T04=Gates,
T05=Re-gerar baseline, T06=Remediação, T07=Cobertura) e sem tarefa
Windows; o despacho recebido executou T04=Remediação, T05=Cobertura,
T06=Gates, T07=Windows (leitura). A matriz foi atualizada pelo
**título/conteúdo executado**: T01/T02/T03/T04(Gates)/T06(Remediação)/
T07(Cobertura) VALIDADA, T08 CONCLUIDA; **T05 da matriz ("Re-gerar
baseline documentada G01-T05") permanece PENDENTE** — não foi
despachada nesta onda e não foi executada; o título da T01 foi
corrigido de "Postgres 16" para "Postgres 17.5" (o cluster é 17.5
desde a ABS04). A T07 despachada (Windows, BLOQUEADA) não tem linha
na matriz da ABS06 — a homologação Windows vive em ABS08-T04; o
trabalho de leitura desta onda é precursor e está registrado aqui e
na T07.

## Incidentes desta onda

- **I-ABS06-VM (2026-12-06 ~20:15):** runtime reiniciado, **VM
  substituída (4ª troca do projeto)** no meio da T04. `/home/bgo`
  sumiu (binários PG 17.5, data dir, usuário `bgo`); build da T04
  interrompido. Recuperação: download direto do asset theseus-rs
  `postgresql-17.5.0` (SHA256 `3d4f6354…ac6b534`) para
  `~/workspace/bgo-infra/`, usuário `bgo` recriado, cluster 5437
  recriado; **T01 re-homologada no novo cluster** (logs sufixo
  `-reprov`), veredito mantido VALIDADA. Cluster anterior e seus dados
  de drill deixaram de existir.
- **I-ABS06-T01 (causado pelo coordenador, corrigido):** primeiro
  `migrate diff --from-migrations` rodado com `--shadow-database-url`
  = próprio banco de homologação; o Prisma tratou-o como shadow e
  apagou `_prisma_migrations` (38→37 tabelas). Corrigido com
  `prisma migrate resolve --applied` ×7; drill refeito. Lição: nunca
  usar o banco real como shadow-database-url.
- **Corrida de encerramento do Worker BullMQ (T05→T06):** a primeira
  execução de cobertura terminou 451 passed mas exit 1 (1 unhandled
  `Error: Connection is closed`); a primeira correção (listener
  `'error'` + aguardar escrita de heartbeat) foi insuficiente — a
  corrida voltou no run 1 do gate (2 unhandled). Causa raiz: fechar o
  Worker durante a conexão inicial deixa o comando bloqueante
  pendente sem catch no BullMQ 5.58. Correção definitiva:
  `worker.waitUntilReady()` antes de `worker.close()` (timeout 2 s)
  em `PersistentQueue.close()` — repros 0/20, T02 isolado 5/5 exit 0,
  gate verde.

## Defeitos reais corrigidos nesta onda (além do escopo nominal)

- BullMQ 5.81.6 rejeita `:` em jobIds (quebrou 3 testes T02) —
  revertido para 5.58.0 na T04; migrar o formato das chaves idempotentes
  é backlog.
- `bgo-start.ps1`: porta do Web não era honrada (`BGO_WEB_PORT`
  ignorado; vite fixo na 4180) — corrigido repassando `--port` ao vite
  (precedência do último `--port` verificada no Linux). O espelho
  Linux `bgo-start.sh` tem o mesmo problema (S14-O06, não corrigido
  aqui — fora do escopo da T07).

## Limitações conhecidas (não são falhas escondidas)

- Dry-runs de outreach do worker vivem na memória do processo do
  worker (`MemoryChannelsStore`); a API lista só os seus — falta
  `PrismaChannelsStore` (backlog ABS07+). No E2E, o worker bloqueou
  corretamente o dispatch (`blocked_unapproved`, `sent: false`).
- Cobertura abaixo da meta (ver acima); maiores pesos: `apps/web/src`
  39,18% (sem testes de UI — Playwright ausente, B-ABS02-04),
  entrypoints `index.ts` em 0%, `packages/db/src` 63,47%.
- Flake pré-existente: `tests/queue/abs03-cadence-restart.test.ts`
  (timing de delayed jobs; 3/3 isolado; apareceu no run 1 do gate e
  em 2/3 execuções do lote de 4 arquivos Redis).
- `pnpm audit` NÃO cobre o que não está no lockfile; bullmq 5.58.0
  mantido por compatibilidade (ver acima).

## Bloqueios reais (com evidência; nada simulado)

| # | Bloqueio | Evidência | Próximo passo |
|---|---|---|---|
| B-WIN | Sem Windows real aqui; PowerShell ausente (`which pwsh powershell` → exit 1); `.ps1` e `bgo-gates.ps1` nunca executados | ABS06-T07, `evidencias/ascension/s14/checklist-windows.md` | Homologação no Windows do Marcelo (ABS08-T04) |
| B-ABS06-01 | Cobertura abaixo da meta 90%/80% | ABS06-T05 | Testes novos (UI, entrypoints, stores contra PG real) em ondas futuras |
| B-ABS06-02 | Flake `abs03-cadence-restart.test.ts` | ABS06-T06 (run 1 do gate) | Investigar timing do delayed job ou tolerância do teste |
| B-ABS02-03 | `redis-memory-server` baixa Redis e trava no proxy (sem `REDISMS_SYSTEM_BINARY` as 7 suítes BullMQ falham no `beforeAll`) | T02/T04 | O gate exporta a variável sozinho; nada a fazer aqui |
| Herdados | B-ABS02-01 (Ollama ausente), B-ABS02-02 (pgvector exige superuser), B-ABS02-04 (Playwright headless_shell ausente), B1/B2/B3-G172/B4/B5, B-ABS05-01 (CNPJ PLANEJADO, 404) | CHECKPOINT-ABS02/ABS05 | Aguardam Marcelo/auditor; ABS06 não resolve |
| G172 | Inferência real BLOQUEADA (sem credenciais externas); modo SIMULADO | T03 (missão com `simulated: true`) | Decisão do Marcelo |

## Decisões pendentes do Marcelo

- P-01 tema claro (app dark-only) — ABS07-T06 a decide/implementa.
- G4 (auditoria independente — Silas reservado; dossiê em ABS08-T01/T02) e G7 (aprovação humana; checklist em ABS08-T03).
- Ingestão de fatia CNPJ (B-ABS05-01).
- Homologação Windows (B-WIN → ABS08-T04).

## Handoff para ABS07

Ver `evidencias/ABSOLUTE/HANDOFF.md` (seção ABS06→ABS07). Resumo:
acessibilidade (49 controles sem nome, trap de foco, menu mobile),
personagens 3D (rig GLB + preload), responsivo/mobile e foco, tema
claro (P-01), **zerar os 95 warnings de lint (não mais 100)**,
`PrismaChannelsStore` (backlog T02/T03), correção do
`bgo-start.sh` (porta do Web, S14-O06), flake do cadence-restart,
cobertura rumo a 90%/80%. Base desta onda: commits acima; gates
verdes (`./scripts/bgo-gates.sh`); infra PG 17.5 (5437) + Redis 7.4.0
(6387) em loopback — **recriar após troca de VM** com
`~/workspace/bgo-infra/setup-pg17-bgo.mjs` + `scripts/infra-bgo-pg17.sh`.
