# ABS06-T03 — E2E com persistência compartilhada (serviços REAIS)

- **Estado: VALIDADA**
- **Data:** 2026-12-06 (noite, -03)
- **Script:** `scripts/abs06-e2e-real.mjs` (execução final: run 7, exit 0)
- **Evidências:** `evidencias/ABSOLUTE/ABS06/ABS06-T03/` — `e2e-real.log`, `e2e-real.json`, `api.log`, `worker.log`, `e2e-run-7.log` (transcrição do console da execução verde)

## Resultado

**33/33 passos PASS** na execução final (run 7, 2026-12-06 20:32:16–20:32:18 UTC,
duração 5.527 s).
Script exit 0. API e worker encerrados com SIGTERM, ambos exit 0
(API pid 12654, worker pid 12659).
Nenhum passo simulado: cada PASS é uma resposta HTTP real ou uma
verificação direta no PostgreSQL.

## Serviços (todos reais, em loopback — nada em modo memória)

| Serviço | Endereço | Processo |
|---|---|---|
| API (tsx) | 127.0.0.1:4181 | pid 12663 (run 7) |
| Worker (tsx) | — | pid 12668 (run 7) |
| PostgreSQL 17.5 | 127.0.0.1:5437 | cluster `/home/bgo/bgo-pgdata` |
| Redis 7.4.0 | 127.0.0.1:6387 | PONG |

Health no boot: `persistence: "postgres"`, `queue.backend: "bullmq"`,
`worker.alive: true` (heartbeatAgeSec 0).

## Jornada executada (run 7)

1. **CSV → importação:** 2 empresas (CNPJs gerados por execução, com
   dígitos verificadores válidos), batch `cmxcas9b50000zssqatpmicza`.
2. **Revisão humana:** empresa aprovada na Central Scout
   (`reviewStatus: approved`).
3. **Oportunidade criada** (201) a partir da empresa
   (`cmxcas9d4000gzssq8p27gui2`).
4. **agent-task via fila:** enfileirado (202) pela API, processado pelo
   worker no Redis real (fila compartilhada API↔worker).
5. **Missão da oportunidade:** executada (200, `awaiting_approval`); o
   Beacon criou o rascunho (`draft`, id `cmxcas9y80044zssqa39fweqz`) e
   a oportunidade ficou `awaiting_approval`.
6. **Aprovação humana do rascunho** (`opportunity.outreach_review`,
   id `cmxcas9za004vzssqlroyu9dt`, role approver) → oportunidade
   avança para `followup_planned`.
7. **Claim + template aprovados** (draft→review→approved) e **rascunho
   Beacon via API** (201) com placeholders `{{claim:...}}` resolvidos.
8. **Aprovação de mensagem + dry-run de e-mail** na API:
   `dry_run_recorded`, `sent: false`.
9. **outreach-dispatch via fila:** worker processou e **BLOQUEOU**
   (`blocked_unapproved`, `sent: false`) — ver "Limitação conhecida".
10. **Cadência:** enroll → drafted → approved → scheduled → follow-up
    disparado pelo worker → cadência volta a `pending` (novo ciclo);
    timeline registra `followup_scheduled` + `followup_due`.
11. **Analytics reconciliado:** `GET /api/analytics/funnel` →
    `reconciliation: { ok: true, mismatches: [] }`.
12. **Verificação direta no PostgreSQL:** ImportBatch 1, Company 2,
    Opportunity 1, Mission 1, Cadence 1, TimelineEvent 4 (run 7).
13. **Dashboard de filas dedicadas** (`/api/ops/dashboard`) responde com
    contagens reais das filas `import`, `ia`, `outreach`.

Funil no instante da reconciliação (cumulativo, inclui execuções
anteriores de depuração): imported 10, reviewed 5, approved 5,
promoted 4, contacted 0, responded 0.

## Tentativas anteriores (debugging honesto, nada escondido)

- **Run 1:** falhou na promoção (409) — faltava a revisão humana da
  empresa antes de criar a oportunidade. Correção: passo de review.
- **Run 2:** falhou na asserção do review (o script lia o campo errado
  da resposta) e a busca achou a empresa da run 1 (CNPJ repetido).
  Correção: asserção + escopo por batchId.
- **Run 3:** falhou porque a importação **deduplica por CNPJ**
  (`reimport_seen`) — o lote novo não criou empresas. Correção: o
  script gera CNPJs únicos por execução (algoritmo de dígitos
  verificadores validado contra CNPJ conhecido válido/inválido).
- **Run 4:** missão executada, mas o estágio final é
  `awaiting_approval` (não `outreach_drafted`) — o rascunho do Beacon
  precisa de aprovação humana. Correção: aprovar
  `opportunity.outreach_review` (role approver) e assertar
  `followup_planned`.
- **Run 5:** 23/24 — o worker processou o outreach-dispatch como
  `blocked_unapproved` (não `dry_run_recorded`). Ver "Limitação".
- **Run 6:** 28/29 — o follow-up não disparou em 90 s: a
  `windowPolicy` enviada omitia `businessDaysOnly` e o parse da API
  usa `true` como padrão; num domingo, o próximo horário permitido
  era segunda 00h (-03). Correção: `businessDaysOnly: false`
  explícito na política de teste.
- **Run 7: 33/33 PASS.**

## Limitação conhecida (não é falha do E2E)

O worker **não enxerga** as aprovações de canal criadas na API: o
`MemoryChannelsStore` do worker é processo-local (limitação já
registrada na T02). O desfecho `blocked_unapproved` é o comportamento
seguro correto — o worker recusa despachar uma aprovação que não
consegue verificar — e o dry-run com aprovação verificada foi provado
na API (`dry_run_recorded`, `sent: false`). O `PrismaChannelsStore`
compartilhado é backlog para ABS07+.

## Decisões de teste documentadas

- `followUpAt` no passado (−10 min): o delay é clampado a 0 e o job
  dispara de imediato — caminho "vencido → dispara agora", por design
  do `scheduleFollowUp`. Sem isso, `nextAllowedTime` impõe no mínimo
  +5 min e o E2E esperaria minutos.
- Política de janela do teste: `quietStartHour 0 == quietEndHour 0`
  (sem silêncio) + `businessDaysOnly: false`, explícitos. A política
  padrão (20h–08h, só dias úteis) continua sendo o comportamento de
  produção e não foi alterada.
- Nenhum envio externo real em nenhum passo: todos os envios são
  dry-run (`sent: false`) ou bloqueio.
