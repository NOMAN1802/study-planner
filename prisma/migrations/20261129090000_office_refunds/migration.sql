-- AlterTable
ALTER TABLE "MoneyCategory" ADD COLUMN "refundable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "MoneyEntry" ADD COLUMN "refundOfId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "MoneyEntry_refundOfId_key" ON "MoneyEntry"("refundOfId");

-- AddForeignKey
ALTER TABLE "MoneyEntry" ADD CONSTRAINT "MoneyEntry_refundOfId_fkey" FOREIGN KEY ("refundOfId") REFERENCES "MoneyEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Office expense (refundable) and Office refund for everyone who already has categories.
INSERT INTO "MoneyCategory" ("id", "userId", "name", "kind", "color", "refundable", "sortOrder", "updatedAt")
SELECT gen_random_uuid(), u."userId", 'Office expense', 'EXPENSE', '#1d4ed8', true,
       COALESCE((SELECT MAX(c."sortOrder") FROM "MoneyCategory" c WHERE c."userId" = u."userId" AND c."kind" = 'EXPENSE'), -1) + 1,
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "userId" FROM "MoneyCategory") u;

INSERT INTO "MoneyCategory" ("id", "userId", "name", "kind", "color", "refundable", "sortOrder", "updatedAt")
SELECT gen_random_uuid(), u."userId", 'Office refund', 'INCOME', '#1d4ed8', true,
       COALESCE((SELECT MAX(c."sortOrder") FROM "MoneyCategory" c WHERE c."userId" = u."userId" AND c."kind" = 'INCOME'), -1) + 1,
       CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "userId" FROM "MoneyCategory") u;
