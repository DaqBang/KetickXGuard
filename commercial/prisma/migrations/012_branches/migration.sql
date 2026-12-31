-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "branchLimit" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "Tenant_parentId_idx" ON "Tenant"("parentId");

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Tenant" ADD CONSTRAINT "branch_bounds" CHECK ("branchLimit" BETWEEN 0 AND 50 AND ("parentId" IS NULL OR ("parentId"<>id AND "branchLimit"=0)));
