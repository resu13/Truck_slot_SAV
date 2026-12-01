import "server-only";

import { Prisma, StatutRDV } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const satisfactionAnswersSchema = z.object({
  noteGlobale: z.number().int().min(1).max(5),
  noteAccueil: z.number().int().min(1).max(5),
  noteDelai: z.number().int().min(1).max(5),
  noteQualiteIntervention: z.number().int().min(1).max(5),
  recommandeAtelier: z.boolean(),
  commentaire: z.string().trim().max(2000).nullable(),
});

export type SatisfactionAnswers = z.infer<typeof satisfactionAnswersSchema>;

export const satisfactionSurveySelect = {
  id: true,
  rendezVousId: true,
  noteGlobale: true,
  noteAccueil: true,
  noteDelai: true,
  noteQualiteIntervention: true,
  recommandeAtelier: true,
  commentaire: true,
  soumisLe: true,
} satisfies Prisma.EnqueteSatisfactionSelect;

export async function enregistrerEnqueteSatisfaction(
  token: string,
  answers: SatisfactionAnswers
) {
  const rdv = await prisma.rendezVous.findUnique({
    where: { tokenAnnulation: token },
    select: {
      id: true,
      statut: true,
      enqueteSatisfaction: { select: satisfactionSurveySelect },
    },
  });

  if (!rdv) return { status: "not_found" as const };
  if (rdv.statut !== StatutRDV.PRET_RETRAIT && rdv.statut !== StatutRDV.CLOTURE) {
    return { status: "not_eligible" as const };
  }
  if (rdv.enqueteSatisfaction) {
    return { status: "already_submitted" as const, survey: rdv.enqueteSatisfaction };
  }

  try {
    const survey = await prisma.enqueteSatisfaction.create({
      data: { rendezVousId: rdv.id, ...answers },
      select: satisfactionSurveySelect,
    });
    return { status: "saved" as const, survey };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const survey = await prisma.enqueteSatisfaction.findUnique({
        where: { rendezVousId: rdv.id },
        select: satisfactionSurveySelect,
      });
      if (survey) return { status: "already_submitted" as const, survey };
    }
    throw error;
  }
}
