# Onda 17 — Inteligência semântica e benchmark de providers (ABSOLUTE ABS02)

Data: 2026-12-06. Orquestrador Humano: Marcelo.
Status: **IMPLEMENTADA E VALIDADA** (gates ABS02-T07: typecheck exit 0,
lint exit 0, testes 266/266, build exit 0 — sem regressão).

## Objetivo

Qualidade de matching sem custo e decisão de router por evidência.

## Critérios de aceite e evidências

| Critério | Estado | Evidência |
|---|---|---|
| Embeddings locais (Ollama ou equivalente gratuito) | ✅ com adaptação documentada | Ollama **ausente** nesta VM (verificado); implementados embeddings determinísticos locais por hashing (TF/FNV-1a, dim 256), 100% gratuitos e sem download — ver `docs/onda-17/ADR-001-embeddings-locais.md` |
| ICP semântico, dedup fuzzy de empresas, similaridade dossiê↔oferta | ✅ | `packages/ai/src/embeddings.ts`; `tests/unit/abs02-embeddings.test.ts` (8 PASS) |
| Cache de embeddings persistido (pgvector ou tabela própria — decisão em ADR) | ✅ | **Tabela própria** `EmbeddingCache` (pgvector exige superuser p/ role `bgo` e não existe no PGlite); `PrismaEmbeddingCache` + testes PGlite (4 PASS) |
| Benchmark: mesmo dossiê sintético em todos os providers; relatório custo/latência/schema-validity/qualidade | ✅ | `packages/ai/src/benchmark.ts`; `tests/unit/abs02-benchmark-router.test.ts` — todos SIMULADOS, custo R$ 0,00 |
| Router usa scores do benchmark (prioridade manual acima) | ✅ | `AiRouter.applyBenchmark()` / `setPriority()` / `clearManualPriority()`; testes de precedência |
| Embeddings 100% locais e gratuitos; nenhuma chamada paga | ✅ | Nenhuma chamada externa; G172 segue BLOQUEADO |

## Arquivos principais

- `packages/ai/src/embeddings.ts`, `packages/ai/src/benchmark.ts`, `packages/ai/src/router.ts`
- `packages/db/src/embedding-cache.ts`
- `prisma/schema.prisma`, `prisma/migrations/20261206000000_abs02_embeddings_memory/migration.sql`
- `docs/onda-17/ADR-001-embeddings-locais.md`
- Evidências: `evidencias/ABSOLUTE/ABS02/ABS02-T03/`, `ABS02-T04/`
