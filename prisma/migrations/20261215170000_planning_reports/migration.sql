CREATE TYPE "StatutReportPlanning" AS ENUM ('RESERVE', 'A_PLANIFIER', 'ANNULE');

CREATE TABLE "ReportPlanning" (
    "id" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "dateDebut" TIMESTAMP(3) NOT NULL,
    "dateFin" TIMESTAMP(3) NOT NULL,
    "camionId" TEXT NOT NULL,
    "rendezVousId" TEXT,
    "pointageId" TEXT,
    "zoneId" TEXT,
    "traveeId" TEXT,
    "mecanicienId" TEXT,
    "statut" "StatutReportPlanning" NOT NULL DEFAULT 'A_PLANIFIER',
    "motif" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReportPlanning_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReportPlanning_sourceKey_dateDebut_key" ON "ReportPlanning"("sourceKey", "dateDebut");
CREATE INDEX "ReportPlanning_dateDebut_dateFin_statut_idx" ON "ReportPlanning"("dateDebut", "dateFin", "statut");
CREATE INDEX "ReportPlanning_traveeId_dateDebut_dateFin_idx" ON "ReportPlanning"("traveeId", "dateDebut", "dateFin");
CREATE INDEX "ReportPlanning_zoneId_dateDebut_dateFin_idx" ON "ReportPlanning"("zoneId", "dateDebut", "dateFin");
CREATE INDEX "ReportPlanning_mecanicienId_dateDebut_dateFin_idx" ON "ReportPlanning"("mecanicienId", "dateDebut", "dateFin");

ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_camionId_fkey" FOREIGN KEY ("camionId") REFERENCES "Camion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_pointageId_fkey" FOREIGN KEY ("pointageId") REFERENCES "PointageZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "ZoneAtelier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_traveeId_fkey" FOREIGN KEY ("traveeId") REFERENCES "Travee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ReportPlanning" ADD CONSTRAINT "ReportPlanning_mecanicienId_fkey" FOREIGN KEY ("mecanicienId") REFERENCES "Mecanicien"("id") ON DELETE SET NULL ON UPDATE CASCADE;
