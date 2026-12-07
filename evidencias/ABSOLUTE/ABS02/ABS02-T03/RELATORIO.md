# ABS02-T03 — Embeddings locais (Onda 17) — RELATÓRIO

Data: 2026-12-06. Executor-coordenador ABS02.

## Verificação do ambiente (nada presumido)

- `which ollama`: ausente. `curl http://127.0.0.1:11434/api/tags`: sem resposta.
  `probeOllama()` em teste: `available: false` com motivo registrado.
- pgvector: listado em `pg_available_extensions` no PG 16, mas
  `CREATE EXTENSION vector` como role `bgo` → `permission denied (Must be
  superuser)`; inexistente no PGlite (banco padrão do projeto).
- Decisão registrada em `docs/onda-17/ADR-001-embeddings-locais.md`.

## Implementado

- `packages/ai/src/embeddings.ts`: hashing TF (FNV-1a, dim 256,
  L2-normalizado), modelo `bgo-hash-tfidf-v1` — 100% local, gratuito, sem
  download, determinístico.
  - ICP semântico (`semanticIcpScore`), dedup fuzzy (`findCompanyDuplicates`,
    exato por CNPJ + fuzzy por cosseno ≥ 0,55), similaridade dossiê↔oferta.
  - `MemoryEmbeddingCache` + `embedCached` (hit/miss) com export/import JSON.
  - `probeOllama()` — caminho Ollama (`nomic-embed-text`) opt-in e BLOQUEADO.
- Cache persistido em **tabela própria** `EmbeddingCache` (Prisma + migration
  `20261206000000_abs02_embeddings_memory`); `PrismaEmbeddingCache` em
  `packages/db/src/embedding-cache.ts`.
- Limitação honesta: similaridade léxica, não semântica profunda (ver ADR).

## Evidência

- `tests/unit/abs02-embeddings.test.ts`: 8 testes PASS (determinismo,
  cosseno, ICP semântico, dedup fuzzy/exato, dossiê↔oferta, cache, Ollama
  bloqueado).
- `tests/unit/abs02-embedding-cache-prisma.test.ts`: 4 testes PASS contra
  PGlite (round-trip, export/import, nova instância lê o mesmo vetor).
- Suíte completa: 266/266 (ver ABS02-T07).

## Estado

**VALIDADA.**
