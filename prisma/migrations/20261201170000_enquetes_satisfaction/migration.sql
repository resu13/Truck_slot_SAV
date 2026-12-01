CREATE TABLE "EnqueteSatisfaction" (
    "id" TEXT NOT NULL,
    "rendezVousId" TEXT NOT NULL,
    "noteGlobale" INTEGER NOT NULL,
    "noteAccueil" INTEGER NOT NULL,
    "noteDelai" INTEGER NOT NULL,
    "noteQualiteIntervention" INTEGER NOT NULL,
    "recommandeAtelier" BOOLEAN NOT NULL,
    "commentaire" TEXT,
    "soumisLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnqueteSatisfaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EnqueteSatisfaction_rendezVousId_key"
ON "EnqueteSatisfaction"("rendezVousId");

CREATE INDEX "EnqueteSatisfaction_soumisLe_idx"
ON "EnqueteSatisfaction"("soumisLe");

CREATE INDEX "EnqueteSatisfaction_noteGlobale_idx"
ON "EnqueteSatisfaction"("noteGlobale");

ALTER TABLE "EnqueteSatisfaction"
ADD CONSTRAINT "EnqueteSatisfaction_rendezVousId_fkey"
FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
