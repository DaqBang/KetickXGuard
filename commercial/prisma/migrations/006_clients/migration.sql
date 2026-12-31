-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "portalExpiry" TIMESTAMP(3),
ADD COLUMN     "portalHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Client_portalHash_key" ON "Client"("portalHash");

