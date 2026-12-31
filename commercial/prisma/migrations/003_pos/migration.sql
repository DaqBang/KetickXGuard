-- CreateTable
CREATE TABLE "Product" (
    "tenantId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL,
    "minimum" INTEGER NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("tenantId","sku")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "cashier" TEXT NOT NULL,
    "opened" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed" TIMESTAMP(3),
    "opening" INTEGER NOT NULL,
    "expected" INTEGER NOT NULL,
    "counted" INTEGER,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateTable
CREATE TABLE "Operation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "shiftId" TEXT,
    "actor" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "cash" INTEGER NOT NULL,
    "card" INTEGER NOT NULL,
    "qr" INTEGER NOT NULL,
    "lines" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "original" TEXT,
    "signature" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Operation_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateTable
CREATE TABLE "Movement" (
    "tenantId" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "units" INTEGER NOT NULL,

    CONSTRAINT "Movement_pkey" PRIMARY KEY ("tenantId","operationId","sku")
);

-- CreateIndex
CREATE INDEX "Operation_tenantId_createdAt_idx" ON "Operation"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Operation_tenantId_original_key" ON "Operation"("tenantId", "original");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_tenantId_shiftId_fkey" FOREIGN KEY ("tenantId", "shiftId") REFERENCES "Shift"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_tenantId_operationId_fkey" FOREIGN KEY ("tenantId", "operationId") REFERENCES "Operation"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Movement" ADD CONSTRAINT "Movement_tenantId_sku_fkey" FOREIGN KEY ("tenantId", "sku") REFERENCES "Product"("tenantId", "sku") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "one_active_shift" ON "Shift" ("tenantId","cashier") WHERE "closed" IS NULL;
ALTER TABLE "Product" ADD CONSTRAINT "nonnegative_stock" CHECK (stock >= 0 AND price > 0 AND minimum >= 0);
ALTER TABLE "Operation" ADD FOREIGN KEY ("tenantId","original") REFERENCES "Operation" ("tenantId",id);
CREATE TRIGGER immutable_operations BEFORE UPDATE OR DELETE ON "Operation" FOR EACH ROW EXECUTE FUNCTION immutable_events();
CREATE TRIGGER immutable_movements BEFORE UPDATE OR DELETE ON "Movement" FOR EACH ROW EXECUTE FUNCTION immutable_events();
