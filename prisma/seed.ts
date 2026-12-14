import bcrypt from "bcryptjs";
import { PrismaClient, RoleUtilisateurAtelier } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient({ log: ["error"] });

const accountSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(1),
});

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Le seed des comptes atelier est désactivé en production.");
  }

  const accounts = [
    {
      name: process.env.ATELIER_DIRECTEUR_SAV_NAME?.trim() || "Directeur SAV",
      email: process.env.ATELIER_DIRECTEUR_SAV_EMAIL,
      password: process.env.ATELIER_DIRECTEUR_SAV_PASSWORD,
      role: RoleUtilisateurAtelier.DIRECTEUR_SAV,
    },
    {
      name: process.env.ATELIER_CHEF_NAME?.trim() || "Chef d'atelier",
      email: process.env.ATELIER_CHEF_EMAIL,
      password: process.env.ATELIER_CHEF_PASSWORD,
      role: RoleUtilisateurAtelier.CHEF_ATELIER,
    },
    {
      name: process.env.ATELIER_RECEPTIONNAIRE_NAME?.trim() || "Réceptionnaire",
      email: process.env.ATELIER_RECEPTIONNAIRE_EMAIL,
      password: process.env.ATELIER_RECEPTIONNAIRE_PASSWORD,
      role: RoleUtilisateurAtelier.RECEPTIONNAIRE,
    },
    {
      name: process.env.ATELIER_DG_NAME?.trim() || "Directeur général",
      email: process.env.ATELIER_DG_EMAIL,
      password: process.env.ATELIER_DG_PASSWORD,
      role: RoleUtilisateurAtelier.DIRECTEUR_GENERAL,
    },
  ];

  let created = 0;
  for (const account of accounts) {
    if (!account.email?.trim() || !account.password) {
      console.info(`Compte ${account.role} ignoré : e-mail et mot de passe explicites requis.`);
      continue;
    }

    const parsed = accountSchema.safeParse({
      name: account.name,
      email: account.email.trim().toLowerCase(),
      password: account.password,
    });
    if (!parsed.success) {
      throw new Error(`Configuration invalide pour le compte ${account.role}.`);
    }

    const existing = await prisma.utilisateurAtelier.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });
    if (existing) {
      console.info(`Compte ${account.role} déjà présent; aucune modification effectuée.`);
      continue;
    }

    await prisma.utilisateurAtelier.create({
      data: {
        nom: parsed.data.name,
        email: parsed.data.email,
        motDePasse: await bcrypt.hash(parsed.data.password, 12),
        role: account.role,
        actif: true,
      },
    });
    created += 1;
    console.info(`Compte ${account.role} créé.`);
  }

  if (created === 0) {
    console.info("Aucun compte créé. Aucune donnée de démonstration ou de rendez-vous n'est insérée.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("Erreur lors du seed des comptes atelier:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
