-- CreateTable
CREATE TABLE "IngestionRun" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "summary" TEXT NOT NULL DEFAULT '',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "IngestionRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngestionAudit" (
    "id" SERIAL NOT NULL,
    "runId" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "obsDate" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "prevValue" DOUBLE PRECISION,
    "source" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngestionAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IngestionAudit_runId_idx" ON "IngestionAudit"("runId");

-- CreateIndex
CREATE INDEX "IngestionAudit_seriesId_obsDate_idx" ON "IngestionAudit"("seriesId", "obsDate");
