-- AlterTable
ALTER TABLE "Cadence" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "CommercialDraftHistory" ALTER COLUMN "claimRefs" DROP DEFAULT;

-- AlterTable
ALTER TABLE "CommercialIcpProfile" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "CommercialOfferItem" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "EmbeddingCache" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "OpportunityMemory" ALTER COLUMN "interactions" DROP DEFAULT,
ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "RetentionPolicy" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "WorkspaceConfig" ALTER COLUMN "updatedAt" DROP DEFAULT;

