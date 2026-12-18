import { z } from "zod";

export const numeroORSchema = z.string().trim().min(1, "Le numéro OR est obligatoire.").max(100);

export const modificationORSchema = z.union([
  z.object({ rdvId: z.string().min(1), numeroOR: numeroORSchema, motif: z.string().trim().max(1000).optional() }).strict(),
  z.object({ rdvId: z.string().min(1), numeroBonCommande: numeroORSchema, motif: z.string().trim().max(1000).optional() }).strict()
    .transform(({ numeroBonCommande, ...rest }) => ({ ...rest, numeroOR: numeroBonCommande })),
]);

export function numeroORValide(value: string | null | undefined): boolean {
  return numeroORSchema.safeParse(value).success;
}
