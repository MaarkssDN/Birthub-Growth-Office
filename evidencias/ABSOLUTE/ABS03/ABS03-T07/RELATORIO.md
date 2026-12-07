# ABS03-T07 — Docs e gates das ondas 19/20

Data: 2026-12-06. Executor-coordenador ABS03.

## Docs

- `docs/onda-19/RELATORIO.md` — critérios de aceite da Onda 19 (8 itens,
  todos atendidos), componentes e decisões (idempotência por vencimento,
  cancelamento por jobId, janela padrão, sem envio no vencimento).
- `docs/onda-20/RELATORIO.md` — critérios de aceite da Onda 20 (8 itens,
  todos atendidos), componentes e decisões (exclusão = anonimização,
  consentimento append-only com `seq`, retenção legal, embeddings por chave,
  papéis).
- `evidencias/ABSOLUTE/MATRIZ-64.csv` — as 8 linhas ABS03-T01..T08 passam
  a **VALIDADA** (dono ABS03-coordenador); total segue 66 linhas (sem linhas
  novas). Correspondência: as 8 linhas da matriz cobrem as tarefas da onda
  (agendador, estados, supressão, relatório, timeline, endpoints do titular,
  consentimento+retenção, purge); as tarefas de execução T06 (E2E), T07
  (docs/gates) e T08 (checkpoint) são a validação/entrega dessas 8 linhas.

## Gates (números reais, logs brutos anexos)

| Gate | Resultado | Log |
|---|---|---|
| typecheck | **exit 0** | `ABS03-T07/typecheck.log` |
| lint | **exit 0 — 0 erros / 95 warnings** (baseline ABS02: 95; nenhum warning novo) | `ABS03-T07/lint.log` |
| testes | **308/308 PASS, 58 arquivos** (baseline 266 + **42 novos** ABS03) | `ABS03-T07/test.log` |
| build | **exit 0** | `ABS03-T07/build.log` |

Novos testes ABS03 (42): cadência 11, restart BullMQ 3, timeline/consentimento
4, LGPD 8, Prisma cadência/LGPD 6, API 9, E2E jornada 1.

## Regressão

**Nenhuma.** Os 266 testes do baseline continuam passando (308 − 42 = 266).
Correções aplicadas nesta onda sem regressão:

- `promoteCompany`/`onboardVoluntaryLead` passam a vincular `leadId`
  (gap pré-existente, sem ele os gates de opt-out/consentimento não
  alcançavam a cadência);
- `PrismaStore.updateLead`: `undefined` explícito em campo anulável vira
  `NULL` (sem isso a anonimização LGPD falharia silenciosamente no Postgres);
- `ConsentRecord.seq` (desempate de `createdAt`);
- chave de idempotência do follow-up por vencimento (dois ciclos);
- 1 warning novo de lint introduzido pela onda (`lead` não usado em
  `anonymizeLeadPatch`) foi **corrigido aqui** (parâmetro removido) — lint
  voltou a 95 warnings.

## Observações

- `REDISMS_SYSTEM_BINARY` segue obrigatório para a suíte completa
  (B-ABS02-03, pré-existente).
- Flake observado (não bloqueante): em 1 de 3 execuções dos 3 arquivos de
  teste com Redis, surgiram "Unhandled Rejection: Connection is closed"
  (ioredis) no teardown em sequência; nas demais execuções, zero. Os testes
  em si passaram em todas as execuções. Registrado como flake de teardown,
  não como falha de produto.

## Estado

**VALIDADA.**
