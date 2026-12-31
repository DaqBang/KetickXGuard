-- CreateTable
CREATE TABLE "Job" (
    "tenantId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "technician" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "evidence" TEXT,
    "warranty" TEXT,
    "cost" INTEGER NOT NULL DEFAULT 0,
    "materials" JSONB NOT NULL,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("tenantId","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Job_tenantId_documentId_key" ON "Job"("tenantId", "documentId");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_tenantId_documentId_fkey" FOREIGN KEY ("tenantId", "documentId") REFERENCES "Document"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

