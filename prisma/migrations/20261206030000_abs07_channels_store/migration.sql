-- ABS07-T06(c): canais supervisionados persistidos (ChannelDryRun,
-- ChannelMessageApproval, ChannelSuppression).
CREATE TABLE "ChannelDryRun" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "sent" BOOLEAN NOT NULL DEFAULT false,
    "transport" TEXT NOT NULL DEFAULT 'none',
    "mode" TEXT NOT NULL DEFAULT 'dry-run',
    "approvalId" TEXT,
    "correlationId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "blockedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChannelDryRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChannelDryRun_workspaceId_createdAt_idx" ON "ChannelDryRun"("workspaceId", "createdAt");

CREATE TABLE "ChannelMessageApproval" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "preview" TEXT NOT NULL,
    "subject" TEXT,
    "templateKey" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "claimKeys" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requestedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decisionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "ChannelMessageApproval_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChannelMessageApproval_workspaceId_status_idx" ON "ChannelMessageApproval"("workspaceId", "status");

CREATE TABLE "ChannelSuppression" (
    "id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChannelSuppression_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ChannelSuppression_recipient_key" ON "ChannelSuppression"("recipient");
