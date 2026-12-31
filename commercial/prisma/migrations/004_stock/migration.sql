-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "reserve" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Purchase" (
    "tenantId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "supplier" TEXT NOT NULL,
    "units" INTEGER NOT NULL,
    "received" INTEGER NOT NULL DEFAULT 0,
    "cost" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateTable
CREATE TABLE "Serial" (
    "tenantId" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "sale" TEXT,

    CONSTRAINT "Serial_pkey" PRIMARY KEY ("tenantId","serial")
);

-- CreateIndex
CREATE INDEX "Serial_tenantId_sku_location_idx" ON "Serial"("tenantId", "sku", "location");

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_tenantId_sku_fkey" FOREIGN KEY ("tenantId", "sku") REFERENCES "Product"("tenantId", "sku") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Serial" ADD CONSTRAINT "Serial_tenantId_sku_fkey" FOREIGN KEY ("tenantId", "sku") REFERENCES "Product"("tenantId", "sku") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Product" ADD CONSTRAINT "reserve_valid" CHECK ("reserve" >= 0);
ALTER TABLE "Purchase" ADD CONSTRAINT "po_valid" CHECK (units>0 AND received BETWEEN 0 AND units AND cost>0);
ALTER TABLE "Serial" ADD FOREIGN KEY ("tenantId","purchaseId") REFERENCES "Purchase"("tenantId","id");
ALTER TABLE "Serial" ADD FOREIGN KEY ("tenantId","sale") REFERENCES "Operation"("tenantId","id");
