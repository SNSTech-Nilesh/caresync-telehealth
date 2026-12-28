-- The doctor's public profile: details, record, articles and pictures. Only adds tables; nothing existing is changed.
-- CreateTable
CREATE TABLE "DoctorPage" (
    "doctorId" TEXT NOT NULL,
    "practisingSince" INTEGER,
    "languages" TEXT,
    "treats" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorPage_pkey" PRIMARY KEY ("doctorId")
);

-- CreateTable
CREATE TABLE "DoctorEntry" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "place" TEXT,
    "period" TEXT,
    "body" TEXT,
    "link" TEXT,
    "imageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorImage" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "caption" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DoctorImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DoctorEntry_imageId_key" ON "DoctorEntry"("imageId");

-- CreateIndex
CREATE INDEX "DoctorEntry_doctorId_kind_idx" ON "DoctorEntry"("doctorId", "kind");

-- CreateIndex
CREATE INDEX "DoctorImage_doctorId_kind_idx" ON "DoctorImage"("doctorId", "kind");

-- AddForeignKey
ALTER TABLE "DoctorPage" ADD CONSTRAINT "DoctorPage_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorEntry" ADD CONSTRAINT "DoctorEntry_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorEntry" ADD CONSTRAINT "DoctorEntry_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "DoctorImage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorImage" ADD CONSTRAINT "DoctorImage_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "DoctorPage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorImage" ENABLE ROW LEVEL SECURITY;
