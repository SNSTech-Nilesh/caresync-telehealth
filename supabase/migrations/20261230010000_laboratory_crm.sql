-- Lab CRM: price list, turnaround, order stages with timestamps, and the doctor's details sent with each order.
-- Adds columns only: existing rows keep their values (NULL until set).
-- AlterTable
ALTER TABLE "LabTest" ADD COLUMN "price" INTEGER,
ADD COLUMN "turnaroundHours" INTEGER;

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN "doctorPhone" TEXT,
ADD COLUMN "dueAt" TIMESTAMP(3),
ADD COLUMN "indication" TEXT,
ADD COLUMN "labNote" TEXT,
ADD COLUMN "price" INTEGER,
ADD COLUMN "processingAt" TIMESTAMP(3),
ADD COLUMN "sampleCollectedAt" TIMESTAMP(3);
