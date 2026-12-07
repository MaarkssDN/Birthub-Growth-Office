-- ABS03 (Ondas 19/20): cadência comercial supervisionada + LGPD operacional.
-- Timeline e auditoria são append-only: sem update/delete por desenho.

CREATE TABLE IF NOT EXISTS "Cadence" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "leadId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "windowPolicy" JSONB NOT NULL,
    "nextFollowUpAt" TIMESTAMP(3),
    "jobId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Cadence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Cadence_opportunityId_key" ON "Cadence"("opportunityId");
CREATE INDEX IF NOT EXISTS "Cadence_workspaceId_state_idx" ON "Cadence"("workspaceId", "state");

CREATE TABLE IF NOT EXISTS "TimelineEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "leadId" TEXT,
    "kind" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "details" JSONB,
    "correlationId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TimelineEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TimelineEvent_leadId_occurredAt_idx" ON "TimelineEvent"("leadId", "occurredAt");
CREATE INDEX IF NOT EXISTS "TimelineEvent_opportunityId_occurredAt_idx" ON "TimelineEvent"("opportunityId", "occurredAt");

CREATE TABLE IF NOT EXISTS "ConsentRecord" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "provenance" JSONB NOT NULL,
    "seq" SERIAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConsentRecord_leadId_channel_createdAt_idx" ON "ConsentRecord"("leadId", "channel", "createdAt");

CREATE TABLE IF NOT EXISTS "RetentionPolicy" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "retentionDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RetentionPolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RetentionPolicy_workspaceId_dataType_key" ON "RetentionPolicy"("workspaceId", "dataType");

CREATE TABLE IF NOT EXISTS "PurgeRecord" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "dataType" TEXT NOT NULL,
    "subjectRef" TEXT,
    "purgedCount" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PurgeRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PurgeRecord_workspaceId_occurredAt_idx" ON "PurgeRecord"("workspaceId", "occurredAt");
