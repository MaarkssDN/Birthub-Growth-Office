# ABS03-T04 — Direitos do titular: exportação (Onda 20)

Data: 2026-12-06. Executor-coordenador ABS03.

## Objetivo

Endpoint de exportação de dados do titular (todos os dados dele: contato,
interações, OpportunityMemory, EmbeddingCache, consentimentos), em formato
legível (JSON), com teste provando completude vs. tabelas-fonte.

## Implementado

- **`packages/commercial/src/lgpd.ts`**: `buildSubjectExport` —
  `lgpd-export-v1` com lead, oportunidades, `opportunityMemory`, `embeddings`,
  `consents`, `timeline` e `counts` por fonte (para conferência).
- **`GET /api/privacy/leads/:id/export`**: agrega as fontes (oportunidades
  do lead, memórias, embeddings associados por chave `modelo:sha256(texto)`,
  consentimentos, timeline), registra timeline `export` + audit
  `privacy.export`, retorna o JSON.
- **Associação de embeddings ao titular**: a chave do cache é o hash do
  texto; a API calcula as chaves dos textos do titular (nome, empresa,
  interesse, justificativas, textos de memória) e inclui as entradas
  presentes. Documentado como decisão (o cache não guarda `leadId`).
- **`packages/db`**: `PrismaEmbeddingCache.delete/listEntries` e
  `PrismaOpportunityMemoryStore.delete` (necessários à exclusão/purge).

## Testes de completude (números reais)

- `tests/unit/abs03-lgpd.test.ts` — export montado das fontes: contadores
  `{ opportunities: 1, opportunityMemory: 1, embeddings: 1, consents: 1,
  timeline: 2 }` e cada lista com o tamanho do contador correspondente.
- `tests/api/abs03-api.test.ts` — export via API: os 5 contadores batem com
  as fontes diretas (memória, cache, consentimentos, timeline); a chave do
  embedding exportado é exatamente `embeddingCacheKey(company)`; a
  exportação em si vira evento `export` na timeline.
- `tests/e2e-mock/abs03-journey.test.ts` — na jornada completa, o export
  retorna `{ opportunities: 1, opportunityMemory: 1, embeddings: 1,
  consents: 4, timeline: 10 }` (4 consents = grant + revogação dos 3 canais
  no opt-out; 10 eventos de timeline — contagem conferida evento a evento).

## Estado

**VALIDADA.**
