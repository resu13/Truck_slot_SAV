BEGIN;

UPDATE "UtilisateurAtelier"
SET "role" = 'RECEPTIONNAIRE',
    "actif" = false
WHERE "role"::text = 'TECHNICIEN';

ALTER TABLE "PointageZone"
RENAME COLUMN "technicienEntreeId" TO "utilisateurEntreeId";
ALTER TABLE "PointageZone"
RENAME COLUMN "technicienSortieId" TO "utilisateurSortieId";
ALTER TABLE "PointageZone"
RENAME CONSTRAINT "PointageZone_technicienEntreeId_fkey" TO "PointageZone_utilisateurEntreeId_fkey";
ALTER TABLE "PointageZone"
RENAME CONSTRAINT "PointageZone_technicienSortieId_fkey" TO "PointageZone_utilisateurSortieId_fkey";

ALTER TYPE "RoleUtilisateurAtelier" RENAME TO "RoleUtilisateurAtelier_old";

CREATE TYPE "RoleUtilisateurAtelier" AS ENUM (
  'DIRECTEUR_SAV',
  'CHEF_ATELIER',
  'RECEPTIONNAIRE',
  'DIRECTEUR_GENERAL'
);

ALTER TABLE "UtilisateurAtelier"
ALTER COLUMN "role" TYPE "RoleUtilisateurAtelier"
USING "role"::text::"RoleUtilisateurAtelier";

DROP TYPE "RoleUtilisateurAtelier_old";

COMMIT;
