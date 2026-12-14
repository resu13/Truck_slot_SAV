"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createAtelierSession, destroyAtelierSession } from "@/lib/auth/atelier-session";
import { isAtelierRole } from "@/lib/auth/atelier-role";

export interface LoginActionState {
  error: string | null;
}

const credentialsSchema = z.object({
  email: z.string().trim().email("Saisissez une adresse e-mail valide.").max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1, "Saisissez votre mot de passe.").max(72, "Mot de passe invalide."),
});

export async function loginAtelierAction(
  _previousState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies." };
  }

  try {
    const user = await prisma.utilisateurAtelier.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, nom: true, email: true, motDePasse: true, role: true, actif: true },
    });
    if (!user || !(await bcrypt.compare(parsed.data.password, user.motDePasse))) {
      return { error: "E-mail ou mot de passe incorrect." };
    }
    if (!user.actif) {
      return { error: "Ce compte atelier est désactivé. Contactez un chef d’atelier." };
    }
    if (!isAtelierRole(user.role)) {
      return { error: "Ce rôle ne permet pas d’accéder à l’espace atelier." };
    }

    await createAtelierSession({
      id: user.id,
      nom: user.nom,
      email: user.email,
      role: user.role,
    });
  } catch (error) {
    console.error("Erreur d'authentification atelier:", error);
    return { error: "Le service de connexion est temporairement indisponible." };
  }

  redirect("/sav/rdv");
}

export async function logoutAtelierAction(): Promise<never> {
  await destroyAtelierSession();
  redirect("/atelier/login");
}
