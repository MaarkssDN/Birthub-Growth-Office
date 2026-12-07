# Onda 26 — Canais supervisionados (dry-run real) — RELATÓRIO (ABS05-T04)

Data: 2026-12-06. Estado: **VALIDADA**.

## Critérios de aceite

| Critério | Estado | Evidência |
|---|---|---|
| Adapter de e-mail (SMTP configurável) em modo dry-run que registra o que enviaria | ✅ | `packages/commercial/src/channels.ts` (`SupervisedChannels.emailDryRun`): payload completo (from/to/subject/text+html/headers/messageId), `sent: false`, `transport: "none"` |
| Adapter WhatsApp em sandbox (sem envio real) | ✅ | `whatsappDryRun`: template + parâmetros + `wamid.*`, sem transporte |
| Fila de aprovação por mensagem com preview renderizado | ✅ | `requestApproval`/`decideApproval` + rotas `/api/channels/approvals*` |
| Rate-limit por destinatário/domínio | ✅ | 3/hora por destinatário, 20/hora por domínio (mesmos limites da política central) |
| Supressão global | ✅ | `MemoryChannelsStore` (supressão global) + `POST /api/channels/suppressions` |

## Gates (provados por teste)

- **Dry-run prova payload completo sem enviar**: o registro contém o payload integral e
  `sent === false` + `transport === "none"`; os adapters **não possuem cliente SMTP/WhatsApp** —
  não existe código capaz de enviar.
- **Nenhum byte sai sem `approved` + flag**: sem aprovação humana a mensagem é
  `blocked_unapproved`; `requestLiveSend` lança sem flag explícita, sem claim aprovada ou sem
  aprovador nominal — e mesmo com os três, lança "nenhum transporte configurado" (live NÃO
  ativado nesta missão).
- Supressão e rate-limit bloqueiam antes de qualquer payload.

## Testes

- `tests/unit/abs05-channels.test.ts` (7 testes) + `tests/api/abs05-api.test.ts` (fluxo
  aprovação → decisão → dry-run; bloqueio sem aprovação; supressão).
- UI: aba "Enriquecimento" lista os dry-runs registrados (`sent: false` visível).

## Adendo ABS07-T06(c) — persistência dos canais (2026-12-06)

**Estado anterior (limitação conhecida, agora fechada):** API e worker
instanciavam cada um seu `MemoryChannelsStore` — os dry-runs do worker
nunca eram visíveis pela API e nada sobrevivia a um restart. O E2E real
(`scripts/abs06-e2e-real.mjs`) esperava `blocked_unapproved` no worker
porque ele não conseguia verificar a aprovação da API.

**Estado atual:** `PrismaChannelsStore` (`packages/db/src/channels-store.ts`,
migração `20261206030000_abs07_channels_store`, tabelas `ChannelDryRun`,
`ChannelMessageApproval`, `ChannelSuppression`) — API
(`apps/api/src/index.ts`) e worker (`apps/worker/src/index.ts`,
`resolveWorkerStores`) usam o mesmo store no Postgres em modo persistente;
em modo memória o default continua `MemoryChannelsStore`. O worker agora
verifica a aprovação da API e registra o dry-run (`dry_run_recorded`,
`sent: false`); o E2E (`scripts/abs07-e2e-real.mjs`) foi atualizado para
esse desfecho (33/33 PASS).

**Provas:** `tests/api/abs07-channels-store.test.ts` (4 testes) +
`tests/worker/abs07-channels-worker.test.ts` (1 teste) — persistência e
visibilidade entre instâncias contra Postgres real; E2E ao vivo em
`evidencias/ABSOLUTE/ABS07/ABS07-T06/` (`abs07-channels-e2e.mts`,
`channels-e2e.log`). Detalhes no relatório da onda
(`evidencias/ABSOLUTE/ABS07/ABS07-T06/RELATORIO.md`).
