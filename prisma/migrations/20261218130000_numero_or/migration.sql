ALTER TABLE "RendezVous"
  ADD COLUMN "orRenseigneAt" TIMESTAMP(3),
  ADD COLUMN "orRenseigneParId" TEXT;

ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_orRenseigneParId_fkey"
  FOREIGN KEY ("orRenseigneParId") REFERENCES "UtilisateurAtelier"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "HistoriqueNumeroOR" (
  "id" TEXT NOT NULL,
  "rendezVousId" TEXT NOT NULL,
  "ancienneValeur" TEXT,
  "nouvelleValeur" TEXT NOT NULL,
  "motif" TEXT,
  "auteurId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HistoriqueNumeroOR_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HistoriqueNumeroOR_rendezVousId_createdAt_idx"
  ON "HistoriqueNumeroOR"("rendezVousId", "createdAt");
ALTER TABLE "HistoriqueNumeroOR" ADD CONSTRAINT "HistoriqueNumeroOR_rendezVousId_fkey"
  FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HistoriqueNumeroOR" ADD CONSTRAINT "HistoriqueNumeroOR_auteurId_fkey"
  FOREIGN KEY ("auteurId") REFERENCES "UtilisateurAtelier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
