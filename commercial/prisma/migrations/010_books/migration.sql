-- CreateTable
CREATE TABLE "Journal" (
    "tenantId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "entry" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "debit" TEXT NOT NULL,
    "credit" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "memo" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Journal_pkey" PRIMARY KEY ("tenantId","source","entry")
);

-- CreateTable
CREATE TABLE "Closing" (
    "tenantId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "balance" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Closing_pkey" PRIMARY KEY ("tenantId","day")
);

-- CreateIndex
CREATE INDEX "Journal_tenantId_day_idx" ON "Journal"("tenantId", "day");

-- AddForeignKey
ALTER TABLE "Journal" ADD CONSTRAINT "Journal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Closing" ADD CONSTRAINT "Closing_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Journal" ADD CONSTRAINT "valid_pair" CHECK (value>0 AND debit<>credit);
CREATE TRIGGER immutable_journal BEFORE UPDATE OR DELETE ON "Journal" FOR EACH ROW EXECUTE FUNCTION immutable_events();
CREATE TRIGGER immutable_closing BEFORE UPDATE OR DELETE ON "Closing" FOR EACH ROW EXECUTE FUNCTION immutable_events();
