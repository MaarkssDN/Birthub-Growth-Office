# ABS05-T04 — Onda 26: canais supervisionados (dry-run real) — RELATÓRIO

Data: 2026-12-06. Estado: **VALIDADA**.

## O que foi feito

- `packages/commercial/src/channels.ts` (`SupervisedChannels` + `MemoryChannelsStore`):
  - Adapter de e-mail em **dry-run**: constrói o payload completo (from/to/subject/text+html/
    headers/messageId) e o registra; `sent: false`, `transport: "none"`, `mode: "dry-run"`.
    **Não existe cliente SMTP no código** — nada pode ser enviado por engano.
  - Adapter WhatsApp em sandbox: template + parâmetros + `wamid.*`, mesma disciplina.
  - Fila de aprovação por mensagem com preview renderizado (`requestApproval`/`decideApproval`).
  - Rate-limit por destinatário (3/hora) e por domínio (20/hora); supressão global.
  - `requestLiveSend`: lança sem flag explícita, sem claim aprovada ou sem aprovador nominal —
    e mesmo com os três, lança "nenhum transporte configurado". **Live NÃO ativado.**
- Rotas: `POST /api/channels/approvals`, `POST /api/channels/approvals/:id/decide`,
  `POST /api/channels/email/dry-run`, `POST /api/channels/whatsapp/dry-run`,
  `GET /api/channels/dry-runs`, `POST /api/channels/suppressions`.

## Gates provados

- Dry-run prova payload completo sem enviar (teste assertando payload integral + `sent: false`).
- Nenhum byte sai sem `approved` + flag (teste de `blocked_unapproved` e dos 4 lançamentos
  de `requestLiveSend`).

## Testes

- `tests/unit/abs05-channels.test.ts` (7 testes) + 2 testes de API.
- Detalhe em `docs/onda-26/RELATORIO.md`.

## Commit

- `bfe47be` (T04) + `6ec71a5` (fiação API).
