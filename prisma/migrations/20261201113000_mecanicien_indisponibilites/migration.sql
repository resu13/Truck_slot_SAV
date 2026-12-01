CREATE TABLE "IndisponibiliteMecanicien" (
    "id" TEXT NOT NULL,
    "mecanicienId" TEXT NOT NULL,
    "dateDebut" TIMESTAMP(3) NOT NULL,
    "dateFin" TIMESTAMP(3) NOT NULL,
    "motif" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndisponibiliteMecanicien_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "IndisponibiliteMecanicien_mecanicienId_dateDebut_dateFin_idx"
    ON "IndisponibiliteMecanicien"("mecanicienId", "dateDebut", "dateFin");

ALTER TABLE "IndisponibiliteMecanicien"
    ADD CONSTRAINT "IndisponibiliteMecanicien_mecanicienId_fkey"
    FOREIGN KEY ("mecanicienId") REFERENCES "Mecanicien"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
