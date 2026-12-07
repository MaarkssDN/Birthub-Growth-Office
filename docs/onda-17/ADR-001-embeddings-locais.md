# ADR-001 — Embeddings locais: hashing determinístico (sem Ollama, sem pgvector)

- **Data:** 2026-12-06. **Onda:** 17 (ABSOLUTE ABS02). **Status:** aceito.
- **Contexto:** a Onda 17 pede embeddings locais via Ollama (`nomic-embed-text`)
  para ICP semântico, dedup fuzzy de empresas e similaridade dossiê↔oferta,
  com cache persistido (pgvector ou tabela própria).

## Verificações executadas (nada presumido)

| Verificação | Resultado |
|---|---|
| `which ollama` | ausente nesta VM |
| `curl http://127.0.0.1:11434/api/tags` | sem resposta (connection refused) |
| `probeOllama()` (teste unitário) | `available: false`, motivo registrado |
| `pg_available_extensions` no PG 16 (cluster `bgo:5437`) | `vector` listado como **disponível** |
| `CREATE EXTENSION vector` como role `bgo` | **ERROR: permission denied — Must be superuser** |
| pgvector no PGlite (banco padrão do projeto) | inexistente (sem extensão) |

## Decisão

1. **Embeddings determinísticos por hashing (TF + FNV-1a, dim 256, L2-normalizado)**,
   modelo `bgo-hash-tfidf-v1`, em `packages/ai/src/embeddings.ts`. Zero custo,
   zero download, zero credencial, 100% local. Determinístico: mesmo texto →
   mesmo vetor, sempre.
2. **Cache persistido em tabela própria `EmbeddingCache`** (Prisma + migration
   `20261206000000_abs02_embeddings_memory`), não pgvector: o pgvector exigiria
   superuser no PG real (a role `bgo` não tem) e não existe no PGlite.
   `PrismaEmbeddingCache` (`@bgo/db`) + `MemoryEmbeddingCache` (testes).
3. **Ollama (`nomic-embed-text`) como opt-in documentado e BLOQUEADO** até
   haver Ollama instalado: `probeOllama()` sonda sem instalar nada; o
   caminho de migração é trocar `embedText` por chamada a
   `POST /api/embeddings` quando o probe reportar o modelo instalado.

## Limitação honesta

Hashing TF é similaridade **léxica** (tokens compartilhados), não semântica
profunda de um modelo neural. Para a escala local do BGO (centenas de
empresas, ICP por palavras-chave) é suficiente e auditável; a migração para
`nomic-embed-text` fica como evolução quando houver Ollama.

## Consequências

- ICP semântico, dedup fuzzy e similaridade dossiê↔oferta funcionam hoje,
  sem nenhuma dependência externa (testes em `tests/unit/abs02-embeddings.test.ts`).
- Nenhuma chamada externa é feita; custo R$ 0,00 mantido.
- Se o Marcelo instalar o Ollama, basta implementar o adapter sobre
  `probeOllama()` + `POST /api/embeddings` e re-rodar o benchmark (T04).
