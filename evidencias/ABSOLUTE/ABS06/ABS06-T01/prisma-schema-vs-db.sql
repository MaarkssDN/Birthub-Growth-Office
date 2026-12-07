-- AlterTable
ALTER TABLE "public"."CommercialIcpProfile" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."CommercialDraftHistory" ALTER COLUMN "claimRefs" SET DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "public"."CommercialOfferItem" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."EmbeddingCache" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."OpportunityMemory" ALTER COLUMN "interactions" SET DEFAULT '[]',
ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."Cadence" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."RetentionPolicy" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."WorkspaceConfig" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

