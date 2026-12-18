import { TypeIntervention } from "@prisma/client";
import { z } from "zod";
import { OPERATIONS_DUREES_AUTORISEES } from "@/lib/man-authorized-reference";

export const activePointageStatuses = ["EN_COURS", "A_VERIFIER"] as const;

export const pointageActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ENTRER"),
    zoneId: z.string().min(1),
    estimationMin: z.number().int().min(1).max(1440),
    rendezVousId: z.string().min(1).optional(),
    camionId: z.string().min(1).optional(),
    typeIntervention: z.nativeEnum(TypeIntervention).optional(),
    transitionPointageId: z.string().min(1).optional(),
    motifSortie: z.string().trim().min(3).max(1000).optional(),
    gammeMan: z.enum(["TGX", "TGS", "TGM", "TGL", "TGE"]).optional(),
    codesOperations: z.array(
      z.string().trim().toUpperCase().refine(
        (code) => OPERATIONS_DUREES_AUTORISEES.some((operation) => operation.autorise && operation.codeOperation === code),
        "Opération inconnue ou non autorisée."
      )
    ).max(OPERATIONS_DUREES_AUTORISEES.length).optional(),
  }).refine((value) => !value.transitionPointageId || Boolean(value.motifSortie), {
    message: "Un motif est requis pour clôturer le pointage précédent.",
    path: ["motifSortie"],
  }),
  z.object({
    action: z.literal("REVISER"),
    pointageId: z.string().min(1),
    estimationMin: z.number().int().min(1).max(1440),
    motif: z.string().trim().min(3).max(1000),
  }),
  z.object({
    action: z.literal("SORTIR"),
    pointageId: z.string().min(1),
    clotureFinale: z.boolean().default(true),
    motif: z.string().trim().min(3).max(1000),
  }),
  z.object({
    action: z.literal("CORRIGER"),
    pointageId: z.string().min(1),
    champ: z.enum(["entreeAt", "sortieAt", "estimationCouranteMin"]),
    nouvelleValeur: z.string().trim().min(1).max(100),
    motif: z.string().trim().min(3).max(1000),
  }),
]);

export const pointageConfigSchema = z.object({
  seuilVerificationHeures: z.number().int().min(1).max(72),
});

export const zoneSchema = z.object({
  nom: z.string().trim().min(2).max(100),
  type: z.enum(["POSTE", "FOSSE"]),
  accepteAttele: z.boolean().default(false),
});
