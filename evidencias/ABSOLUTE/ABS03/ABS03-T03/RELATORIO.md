# ABS03-T03 — Timeline de relacionamento (Onda 20)

Data: 2026-12-06. Executor-coordenador ABS03.

## Objetivo

Timeline de interações por lead/oportunidade (importado, contatado,
respondeu, opt-out), persistida e auditável, com endpoint de leitura e teste
de consistência.

## Implementado

- **`packages/commercial/src/timeline.ts`**: `TimelineKind` (15 tipos:
  imported, contacted, responded, opt-out, draft_created, draft_approved,
  followup_scheduled, followup_due, followup_blocked, export, correction,
  deletion, consent_granted, consent_revoked, purge), `MemoryTimelineStore`
  **append-only por desenho** (não expõe update/delete/remove), PII redigida
  nos detalhes na entrada (`sanitizeMemoryText`, como na memória comercial).
- **`packages/db/src/cadence-lgpd-stores.ts`**: `PrismaTimelineStore`
  (mesma semântica; equivalência provada em PGlite).
- **API**: `GET /api/opportunities/:id/timeline` e
  `GET /api/leads/:id/timeline` (404 quando o sujeito não existe).
- Todos os fluxos das Ondas 19/20 escrevem na timeline: `draft_created`,
  `draft_approved`, `followup_scheduled`, `followup_due`,
  `followup_blocked`, `opt-out`, `consent_granted/revoked`, `export`,
  `correction`, `deletion`.

## Testes (números reais)

- `tests/unit/abs03-timeline-consent.test.ts` — **4/4 PASS**: jornada
  importado → contatado → respondeu → opt-out em ordem nos dois índices;
  PII redigida nos detalhes; store sem update/delete.
- `tests/unit/abs03-prisma-cadence-lgpd.test.ts` — PrismaTimelineStore:
  append + leitura por lead/oportunidade em ordem (PGlite).
- `tests/api/abs03-api.test.ts` — endpoints de leitura retornam os eventos
  em ordem; o opt-out (evento do lead) não vaza para a timeline da
  oportunidade sem `opportunityId` (comportamento verificado, não bug).

## Estado

**VALIDADA.**
