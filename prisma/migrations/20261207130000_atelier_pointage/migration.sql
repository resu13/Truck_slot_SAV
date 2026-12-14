ALTER TYPE "RoleUtilisateurAtelier" ADD VALUE 'TECHNICIEN';
ALTER TYPE "RoleUtilisateurAtelier" ADD VALUE 'DIRECTEUR_GENERAL';
ALTER TYPE "StatutRDV" ADD VALUE 'EN_COURS_ATELIER';
ALTER TYPE "StatutRDV" ADD VALUE 'TERMINE_ATELIER';

CREATE TYPE "TypeZoneAtelier" AS ENUM ('TRAVEE', 'POSTE', 'FOSSE');
CREATE TYPE "StatutPointageZone" AS ENUM ('EN_COURS', 'CLOTURE', 'A_VERIFIER', 'CORRIGE');

ALTER TABLE "RendezVous"
  ADD COLUMN "tempsPrevuRdvMin" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "heureRestitutionPrevue" TIMESTAMP(3),
  ADD COLUMN "heureArriveeAtelier" TIMESTAMP(3);

UPDATE "RendezVous"
SET "tempsPrevuRdvMin" = "dureeMinutes",
    "heureRestitutionPrevue" = "dateFin",
    "heureArriveeAtelier" = CASE WHEN "statut" = 'ARRIVE' THEN "updatedAt" ELSE NULL END;

CREATE TABLE "ZoneAtelier" (
  "id" TEXT NOT NULL,
  "nom" TEXT NOT NULL,
  "type" "TypeZoneAtelier" NOT NULL,
  "traveeId" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ZoneAtelier_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ZoneAtelier_traveeId_fkey" FOREIGN KEY ("traveeId") REFERENCES "Travee"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "ZoneAtelier" ("id", "nom", "type", "traveeId", "active", "updatedAt")
SELECT 'zone_' || md5("id"), "nom", 'TRAVEE', "id", "estActive", CURRENT_TIMESTAMP FROM "Travee";

CREATE TABLE "PointageZone" (
  "id" TEXT NOT NULL,
  "rendezVousId" TEXT,
  "camionId" TEXT NOT NULL,
  "zoneId" TEXT NOT NULL,
  "technicienEntreeId" TEXT NOT NULL,
  "technicienSortieId" TEXT,
  "typeIntervention" "TypeIntervention" NOT NULL,
  "tempsPrevuRdvMin" INTEGER,
  "estimationInitialeMin" INTEGER NOT NULL,
  "estimationCouranteMin" INTEGER NOT NULL,
  "ecartPlanificationMin" INTEGER,
  "entreeAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sortieAt" TIMESTAMP(3),
  "dureeReelleMin" INTEGER,
  "ecartExecutionMin" INTEGER,
  "statut" "StatutPointageZone" NOT NULL DEFAULT 'EN_COURS',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PointageZone_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PointageZone_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "PointageZone_camionId_fkey" FOREIGN KEY ("camionId") REFERENCES "Camion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PointageZone_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "ZoneAtelier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PointageZone_technicienEntreeId_fkey" FOREIGN KEY ("technicienEntreeId") REFERENCES "UtilisateurAtelier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PointageZone_technicienSortieId_fkey" FOREIGN KEY ("technicienSortieId") REFERENCES "UtilisateurAtelier"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "HistoriqueRevisionEstimation" (
  "id" TEXT NOT NULL,
  "pointageId" TEXT NOT NULL,
  "ancienneEstimationMin" INTEGER NOT NULL,
  "nouvelleEstimationMin" INTEGER NOT NULL,
  "motif" TEXT NOT NULL,
  "auteurId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HistoriqueRevisionEstimation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "HistoriqueRevisionEstimation_pointageId_fkey" FOREIGN KEY ("pointageId") REFERENCES "PointageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "HistoriqueRevisionEstimation_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "UtilisateurAtelier"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "AuditCorrectionPointage" (
  "id" TEXT NOT NULL,
  "pointageId" TEXT NOT NULL,
  "champModifie" TEXT NOT NULL,
  "ancienneValeur" TEXT,
  "nouvelleValeur" TEXT,
  "motif" TEXT NOT NULL,
  "auteurId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditCorrectionPointage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuditCorrectionPointage_pointageId_fkey" FOREIGN KEY ("pointageId") REFERENCES "PointageZone"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AuditCorrectionPointage_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "UtilisateurAtelier"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ConfigurationPointage" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "seuilVerificationHeures" INTEGER NOT NULL DEFAULT 12,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConfigurationPointage_pkey" PRIMARY KEY ("id")
);
INSERT INTO "ConfigurationPointage" ("id", "seuilVerificationHeures") VALUES (1, 12);

CREATE UNIQUE INDEX "ZoneAtelier_type_nom_key" ON "ZoneAtelier"("type", "nom");
CREATE INDEX "ZoneAtelier_active_type_idx" ON "ZoneAtelier"("active", "type");
CREATE INDEX "PointageZone_camionId_statut_idx" ON "PointageZone"("camionId", "statut");
CREATE INDEX "PointageZone_zoneId_statut_idx" ON "PointageZone"("zoneId", "statut");
CREATE INDEX "PointageZone_rendezVousId_idx" ON "PointageZone"("rendezVousId");
CREATE INDEX "PointageZone_entreeAt_idx" ON "PointageZone"("entreeAt");
CREATE UNIQUE INDEX "PointageZone_camion_one_active_key" ON "PointageZone"("camionId") WHERE "statut" IN ('EN_COURS', 'A_VERIFIER');
CREATE INDEX "HistoriqueRevisionEstimation_pointageId_createdAt_idx" ON "HistoriqueRevisionEstimation"("pointageId", "createdAt");
CREATE INDEX "AuditCorrectionPointage_pointageId_createdAt_idx" ON "AuditCorrectionPointage"("pointageId", "createdAt");
