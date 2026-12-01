ALTER TYPE "TypeContrat" RENAME VALUE 'GARANTIE' TO 'GARANTIE_CONSTRUCTEUR';
ALTER TYPE "TypeContrat" RENAME VALUE 'CONTRAT_ENTRETIEN' TO 'CONTRAT_SERVICECARE';

ALTER TYPE "Specialite" RENAME VALUE 'MECANIQUE' TO 'MECANIQUE_LOURDE';
ALTER TYPE "Specialite" RENAME VALUE 'DIAGNOSTIC' TO 'DIAGNOSTIC_MAN_CATS';
ALTER TYPE "Specialite" RENAME VALUE 'HYDRAULIQUE' TO 'HYDRAULIQUE_CARROSSERIE';
ALTER TYPE "Specialite" ADD VALUE 'POLYVALENT';

ALTER TABLE "Mecanicien"
  ADD COLUMN "estActif" BOOLEAN NOT NULL DEFAULT true,
  ALTER COLUMN "specialite" SET DEFAULT 'MECANIQUE_LOURDE';

ALTER TABLE "RendezVous"
  ADD COLUMN "numeroBonCommande" TEXT;

UPDATE "RendezVous"
SET "numeroTicket" = replace("numeroTicket", 'TS-', 'MAN-')
WHERE "numeroTicket" LIKE 'TS-%';

CREATE INDEX "RendezVous_dateDebut_dateFin_idx"
  ON "RendezVous"("dateDebut", "dateFin");
CREATE INDEX "RendezVous_traveeId_dateDebut_dateFin_idx"
  ON "RendezVous"("traveeId", "dateDebut", "dateFin");
CREATE INDEX "RendezVous_mecanicienId_dateDebut_dateFin_idx"
  ON "RendezVous"("mecanicienId", "dateDebut", "dateFin");
