-- ABS04 (Onda 22): config por workspace — ICP, tarifas, providers permitidos, orçamentos.
-- Um registro por workspace (workspaceId é a PK); sem config, vale o padrão
-- (sem restrição de providers, sem teto de orçamento) — ver defaultWorkspaceConfig.

CREATE TABLE IF NOT EXISTS "WorkspaceConfig" (
    "workspaceId" TEXT NOT NULL,
    "icpProfileId" TEXT,
    "tariffsVersion" TEXT,
    "allowedProviders" JSONB NOT NULL DEFAULT '[]',
    "budgets" JSONB NOT NULL DEFAULT '{}',
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkspaceConfig_pkey" PRIMARY KEY ("workspaceId")
);

-- FK para Workspace (a tabela existe desde a migration init_onda01).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'WorkspaceConfig_workspaceId_fkey'
  ) THEN
    ALTER TABLE "WorkspaceConfig"
      ADD CONSTRAINT "WorkspaceConfig_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
