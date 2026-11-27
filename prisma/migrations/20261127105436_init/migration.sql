-- CreateEnum
CREATE TYPE "TypeContrat" AS ENUM ('GARANTIE', 'CONTRAT_ENTRETIEN', 'HORS_GARANTIE');

-- CreateEnum
CREATE TYPE "LongueurType" AS ENUM ('SOLO', 'ATTELE');

-- CreateEnum
CREATE TYPE "Specialite" AS ENUM ('MECANIQUE', 'DIAGNOSTIC', 'HYDRAULIQUE');

-- CreateEnum
CREATE TYPE "TypeIntervention" AS ENUM ('DIAGNOSTIC', 'REVISION', 'PANNE_MECANIQUE', 'URGENCE');

-- CreateEnum
CREATE TYPE "ConfigurationArrivee" AS ENUM ('SOLO', 'ATTELE');

-- CreateEnum
CREATE TYPE "StatutRDV" AS ENUM ('CONFIRME', 'ARRIVE', 'EN_COURS', 'PRET_RETRAIT', 'CLOTURE', 'ANNULE');

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "raisonSociale" TEXT NOT NULL,
    "ice" TEXT,
    "gestionnaireNom" TEXT NOT NULL,
    "gestionnaireEmail" TEXT NOT NULL,
    "gestionnaireTel" TEXT NOT NULL,
    "chauffeurNom" TEXT,
    "chauffeurTel" TEXT,
    "typeContrat" "TypeContrat" NOT NULL DEFAULT 'HORS_GARANTIE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Camion" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "immatriculation" TEXT NOT NULL,
    "vin" TEXT,
    "marque" TEXT NOT NULL,
    "modele" TEXT NOT NULL,
    "kilometrage" INTEGER NOT NULL DEFAULT 0,
    "longueurType" "LongueurType" NOT NULL DEFAULT 'SOLO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Camion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Travee" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "accepteAttele" BOOLEAN NOT NULL DEFAULT false,
    "estActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Travee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mecanicien" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "specialite" "Specialite" NOT NULL DEFAULT 'MECANIQUE',
    "estDisponible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mecanicien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RendezVous" (
    "id" TEXT NOT NULL,
    "numeroTicket" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "camionId" TEXT NOT NULL,
    "traveeId" TEXT,
    "mecanicienId" TEXT,
    "typeIntervention" "TypeIntervention" NOT NULL,
    "descriptionPanne" TEXT NOT NULL,
    "photoUrl" TEXT,
    "configurationArrivee" "ConfigurationArrivee" NOT NULL DEFAULT 'SOLO',
    "dateDebut" TIMESTAMP(3) NOT NULL,
    "dateFin" TIMESTAMP(3) NOT NULL,
    "dureeMinutes" INTEGER NOT NULL,
    "statut" "StatutRDV" NOT NULL DEFAULT 'CONFIRME',
    "tokenAnnulation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RendezVous_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" TEXT NOT NULL,
    "rendezVousId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "destinataire" TEXT NOT NULL,
    "sujet" TEXT,
    "corps" TEXT NOT NULL,
    "statut" TEXT NOT NULL DEFAULT 'ENVOYE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_ice_key" ON "Client"("ice");

-- CreateIndex
CREATE UNIQUE INDEX "Camion_immatriculation_key" ON "Camion"("immatriculation");

-- CreateIndex
CREATE UNIQUE INDEX "Travee_nom_key" ON "Travee"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "RendezVous_numeroTicket_key" ON "RendezVous"("numeroTicket");

-- CreateIndex
CREATE UNIQUE INDEX "RendezVous_tokenAnnulation_key" ON "RendezVous"("tokenAnnulation");

-- AddForeignKey
ALTER TABLE "Camion" ADD CONSTRAINT "Camion_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_camionId_fkey" FOREIGN KEY ("camionId") REFERENCES "Camion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_traveeId_fkey" FOREIGN KEY ("traveeId") REFERENCES "Travee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RendezVous" ADD CONSTRAINT "RendezVous_mecanicienId_fkey" FOREIGN KEY ("mecanicienId") REFERENCES "Mecanicien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_rendezVousId_fkey" FOREIGN KEY ("rendezVousId") REFERENCES "RendezVous"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
