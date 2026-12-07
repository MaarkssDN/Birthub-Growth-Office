-- ABS02 (Ondas 17/28): cache de embeddings locais + memória comercial por oportunidade.
-- Decisão ADR-001: tabela própria (não pgvector) — pgvector exige superuser
-- para CREATE EXTENSION no PG real e não existe no PGlite (banco padrão).

CREATE TABLE IF NOT EXISTS "EmbeddingCache" (
    "key" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "vector" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmbeddingCache_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "EmbeddingCache_model_updatedAt_idx" ON "EmbeddingCache"("model", "updatedAt");

CREATE TABLE IF NOT EXISTS "OpportunityMemory" (
    "opportunityId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "interactions" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OpportunityMemory_pkey" PRIMARY KEY ("opportunityId")
);

CREATE INDEX IF NOT EXISTS "OpportunityMemory_workspaceId_updatedAt_idx" ON "OpportunityMemory"("workspaceId", "updatedAt");
