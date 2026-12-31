ALTER TABLE "User" ADD COLUMN "factor" TEXT,
 ADD COLUMN "pending" TEXT,
 ADD COLUMN "pendingUntil" TIMESTAMP(3),
 ADD COLUMN "lastStep" BIGINT,
 ADD COLUMN "recovery" TEXT;
