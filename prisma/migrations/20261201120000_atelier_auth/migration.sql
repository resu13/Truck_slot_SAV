CREATE TYPE "RoleUtilisateurAtelier" AS ENUM ('CHEF_ATELIER', 'RECEPTIONNAIRE');

CREATE TABLE "UtilisateurAtelier" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "motDePasse" TEXT NOT NULL,
    "role" "RoleUtilisateurAtelier" NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UtilisateurAtelier_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UtilisateurAtelier_email_key" ON "UtilisateurAtelier"("email");
