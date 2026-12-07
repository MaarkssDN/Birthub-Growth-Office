# ABS03-T05 — Direitos do titular: correção, exclusão e consentimento (Onda 20)

Data: 2026-12-06. Executor-coordenador ABS03.

## Objetivo

Endpoints de correção e exclusão (anonimização preservando a auditoria
append-only); registro de consentimento por canal com provenance;
consentimento exigido antes de qualquer contato futuro (bloqueio testado).
Retenção configurável por tipo de dado; purge auditado.

## Implementado

- **Correção** — `PATCH /api/privacy/leads/:id` com whitelist explícita
  (`name, email, phone, company, interest`; validação de e-mail);
  fora da whitelist → **400**. Registra timeline `correction` + audit.
- **Exclusão** — `DELETE /api/privacy/leads/:id` (**só owner**, 403 para os
  demais): anonimiza o lead (`[titular anonimizado]`, e-mail/telefone/
  interesse removidos, empresa anonimizada, status `suppressed`), apaga
  `OpportunityMemory` e `EmbeddingCache` do titular e **preserva** a
  timeline e a auditoria append-only (evento `deletion` com
  `auditPreserved: true`). Retorna os contadores do que foi apagado.
  - Correção necessária: `PrismaStore.updateLead` ignorava `undefined`
    (o Prisma não persiste `undefined`), o que faria a anonimização falhar
    silenciosamente no Postgres. Agora `undefined` explícito em campo
    anulável vira `NULL` (mesma semântica do store em memória).
- **Consentimento** — `POST /api/privacy/leads/:id/consent` (canal +
  `granted` + `legalBasis` + `source` → provenance completa) e
  `GET /api/privacy/leads/:id/consent` (último por canal + histórico).
  O histórico é append-only; o último registro por canal vale, desempatado
  por `seq` monotônico (coluna `seq SERIAL` no Prisma + contador em
  memória) — corrige empate de `createdAt` no mesmo milissegundo,
  encontrado por teste que falhou antes da correção.
- **Gate de contato** — `requireConsentForChannel` é exigido no agendamento
  de follow-up e revalidado pelo worker ao vencer o job (bloqueio testado
  nas T01/T02).
- **Retenção** — `GET/PUT /api/privacy/retention` (PUT só owner): padrões
  lead 730d, memória 365d, embedding 180d; timeline/consent `null`
  (retenção legal — nunca purgados automaticamente).
- **Purge** — `POST /api/privacy/purge` (só owner) + `GET /api/privacy/purges`:
  `purgeExpired` anonimiza leads expirados, apaga memórias/embeddings
  expirados, registra `PurgeRecord` por lote e pula a retenção legal.

## Testes (números reais)

- `tests/unit/abs03-timeline-consent.test.ts` — consentimento: último
  registro vale por canal; revogação derruba o gate; canais independentes.
- `tests/unit/abs03-lgpd.test.ts` — **8/8**: correção (whitelist/e-mail),
  anonimização (preserva id/workspace/provenance), exclusão (memória+
  embedding apagados, timeline preservada), retenção (defaults + legal hold),
  purge (só o expirado; `PurgeRecord` com ator/motivo), retenção inválida
  recusada.
- `tests/unit/abs03-prisma-cadence-lgpd.test.ts` — `PrismaConsentStore`
  (grant → revoke no mesmo instante: `latest` é o revoke), retenção e
  purge no Postgres (PGlite), `delete` de memória/embeddings.
- `tests/api/abs03-api.test.ts` — correção válida/inválida; exclusão 403
  para operator e 200 para owner com anonimização conferida campo a campo
  e auditoria (`privacy.deletion` allowed) preservada; retenção PUT 403/200;
  purge com `skippedLegalHold: [timeline, consent]`.

## Estado

**VALIDADA.**
