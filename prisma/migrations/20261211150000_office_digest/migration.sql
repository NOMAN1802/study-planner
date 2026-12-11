-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "officeDigestMin" INTEGER NOT NULL DEFAULT 540,
ADD COLUMN     "officeDigestOn" BOOLEAN NOT NULL DEFAULT false;
