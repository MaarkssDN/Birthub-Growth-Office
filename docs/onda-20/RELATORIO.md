# Onda 20 — Relacionamento e LGPD operacional

Data: 2026-12-06 (ABSOLUTE ABS03). Estado: **implementada e validada localmente**
(não é GO — G4/G7 pendentes).

## Objetivo

Base de relacionamento auditável com direitos do titular completos: timeline
de interações, exportação, correção, exclusão (anonimização), consentimento
por canal com provenance, retenção configurável e purge auditado.

## Critérios de aceite

| # | Critério | Estado | Evidência |
|---|---|---|---|
| 20.1 | Timeline por lead/oportunidade (importado, contatado, respondeu, opt-out, …), persistida e auditável, com endpoint de leitura | ✅ | `tests/unit/abs03-timeline-consent.test.ts`, `tests/api/abs03-api.test.ts` |
| 20.2 | Exportação do titular em JSON legível com TODOS os dados dele (contato, oportunidades, OpportunityMemory, EmbeddingCache, consentimentos, timeline) | ✅ | `tests/unit/abs03-lgpd.test.ts` + API + E2E — contadores conferidos contra as fontes |
| 20.3 | Correção com whitelist de campos e validação | ✅ | `PATCH /api/privacy/leads/:id` (400 fora da whitelist / e-mail inválido) |
| 20.4 | Exclusão LGPD executável e testada (anonimização) | ✅ | `DELETE /api/privacy/leads/:id` (só owner): lead anonimizado, memória e embeddings apagados |
| 20.5 | Auditoria append-only preservada após anonimização | ✅ | timeline mantém todos os eventos + `deletion`; audit `privacy.deletion` allowed; `PrismaStore.updateLead` corrigido (undefined explícito → NULL) |
| 20.6 | Consentimento por canal com provenance; exigido antes de qualquer contato futuro (bloqueio testado) | ✅ | `POST/GET /api/privacy/leads/:id/consent`; gate no schedule e no worker |
| 20.7 | Retenção configurável por tipo de dado; purge auditado | ✅ | `GET/PUT /api/privacy/retention`, `POST /api/privacy/purge`, `GET /api/privacy/purges`; `PurgeRecord` por lote |
| 20.8 | OpportunityMemory e EmbeddingCache entram no escopo LGPD | ✅ | exportação inclui ambos; exclusão e purge os apagam |

## Componentes

- Domínio: `packages/commercial/src/timeline.ts` (append-only, PII redigida),
  `consent.ts` (provenance, gate), `lgpd.ts` (export, anonimização, retenção,
  purge).
- Persistência: tabelas `TimelineEvent`, `ConsentRecord` (coluna `seq` para
  desempate de `createdAt`), `RetentionPolicy`, `PurgeRecord`;
  `PrismaTimelineStore`, `PrismaConsentStore`, `PrismaRetentionStore`,
  `PrismaPurgeStore`; `PrismaEmbeddingCache.delete/listEntries`,
  `PrismaOpportunityMemoryStore.delete`.
- API: `GET /api/opportunities/:id/timeline`, `GET /api/leads/:id/timeline`,
  `GET /api/privacy/leads/:id/export`, `PATCH /api/privacy/leads/:id`,
  `DELETE /api/privacy/leads/:id`, `POST/GET /api/privacy/leads/:id/consent`,
  `GET/PUT /api/privacy/retention`, `POST /api/privacy/purge`,
  `GET /api/privacy/purges`.

## Decisões

- **Exclusão = anonimização, não apagamento físico.** O lead perde os
  identificadores; memória e embeddings do titular são apagados; timeline,
  consentimentos e auditoria são preservados (base legal de cumprimento de
  obrigação + desenho append-only do projeto). PII é redigida na escrita da
  timeline.
- **Consentimento append-only**: revogar é registrar `granted: false`; o
  último registro por canal vale, desempatado por `seq` monotônico.
- **Retenção legal**: timeline e consentimento têm `retentionDays = null` e
  nunca são purgados automaticamente; o purge pula esses tipos
  (`skippedLegalHold`).
- **Embeddings associados por chave**: a chave do cache é o hash do texto;
  a exportação/exclusão calcula as chaves dos textos do titular (o cache não
  guarda `leadId`).
- **Papéis**: exclusão, purge e alteração de retenção exigem `owner`;
  exportação/correção/consentimento exigem owner/operator/approver.

## Pendências (não bloqueiam a onda)

- Auditoria de exportação de dados para fins forenses (Onda 29).
- UI do titular/operador para os direitos (fluxos API-only nesta onda).
