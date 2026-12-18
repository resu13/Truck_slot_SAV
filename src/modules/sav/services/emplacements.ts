import type { TypeZoneAtelier } from "@prisma/client";

export function typeEmplacement(type: TypeZoneAtelier): "SOL" | "FOSSE" {
  return type === "FOSSE" ? "FOSSE" : "SOL";
}

export function typesZonesFiltre(type: string): TypeZoneAtelier[] | null {
  if (type === "SOL" || type === "POSTE" || type === "TRAVEE") return ["POSTE", "TRAVEE"];
  if (type === "FOSSE") return ["FOSSE"];
  return null;
}

export function libelleEmplacement(type: TypeZoneAtelier): string {
  return typeEmplacement(type) === "FOSSE" ? "Fosse" : "Au sol";
}
