/**
 * Référentiel autorisé MAN (Modèles, Opérations et Durées) pour TruckSlot SAV MAN.
 *
 * Règles :
 * - Contient une liste explicite de modèles MAN et d'opérations avec leurs `dureeMinutes`.
 * - Le préfixe VIN "WMA" identifie uniquement le constructeur MAN et ne déduit jamais la gamme.
 * - Aucun blocage dimensionnel non mesuré : seule la compatibilité `accepteAttele` est vérifiée.
 * - Toute durée calculée est une proposition soumise à la validation du Chef d'atelier.
 */

export type GammeMan = 'TGX' | 'TGS' | 'TGM' | 'TGL' | 'TGE';

export const GAMMES_MAN: readonly GammeMan[] = ['TGX', 'TGS', 'TGM', 'TGL', 'TGE'];

export interface ModeleManAutorise {
  id: string;
  gamme: GammeMan;
  codeModele: string;
  motorisations: string[];
  accepteAttele: boolean;
  actif: boolean;
}

export interface OperationAutorisee {
  codeOperation: string;
  libelle: string;
  gammesCompatibles: GammeMan[];
  dureeMinutes: number;
  majorationAttelageMinutes: number;
  autorise: boolean;
}

export const MODELES_MAN_AUTORISES: ModeleManAutorise[] = [
  { id: 'tgx-18-470', gamme: 'TGX', codeModele: 'TGX 18.470', motorisations: ['D26', 'D15'], accepteAttele: true, actif: true },
  { id: 'tgx-18-510', gamme: 'TGX', codeModele: 'TGX 18.510', motorisations: ['D26'], accepteAttele: true, actif: true },
  { id: 'tgx-26-640', gamme: 'TGX', codeModele: 'TGX 26.640', motorisations: ['D38'], accepteAttele: true, actif: true },
  { id: 'tgs-26-440', gamme: 'TGS', codeModele: 'TGS 26.440', motorisations: ['D26', 'D15'], accepteAttele: true, actif: true },
  { id: 'tgs-33-480', gamme: 'TGS', codeModele: 'TGS 33.480', motorisations: ['D26'], accepteAttele: true, actif: true },
  { id: 'tgs-41-510', gamme: 'TGS', codeModele: 'TGS 41.510', motorisations: ['D26', 'D38'], accepteAttele: true, actif: true },
  { id: 'tgm-15-290', gamme: 'TGM', codeModele: 'TGM 15.290', motorisations: ['D08'], accepteAttele: true, actif: true },
  { id: 'tgm-18-320', gamme: 'TGM', codeModele: 'TGM 18.320', motorisations: ['D08'], accepteAttele: true, actif: true },
  { id: 'tgl-8-190', gamme: 'TGL', codeModele: 'TGL 8.190', motorisations: ['D08'], accepteAttele: false, actif: true },
  { id: 'tgl-12-220', gamme: 'TGL', codeModele: 'TGL 12.220', motorisations: ['D08'], accepteAttele: true, actif: true },
  { id: 'tge-3-140', gamme: 'TGE', codeModele: 'TGE 3.140', motorisations: ['D20_TGE'], accepteAttele: false, actif: true },
  { id: 'tge-3-180', gamme: 'TGE', codeModele: 'TGE 3.180', motorisations: ['D20_TGE'], accepteAttele: false, actif: true },
  { id: 'tge-5-180', gamme: 'TGE', codeModele: 'TGE 5.180', motorisations: ['D20_TGE'], accepteAttele: true, actif: true },
];

export const OPERATIONS_DUREES_AUTORISEES: OperationAutorisee[] = [
  {
    codeOperation: 'MAN-ENT-01',
    libelle: 'Vidange moteur + remplacement filtres huile et carburant',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 120,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-ENT-02',
    libelle: 'Révision intermédiaire complète (vidange, filtration, contrôle sécurité)',
    gammesCompatibles: ['TGX', 'TGS'],
    dureeMinutes: 210,
    majorationAttelageMinutes: 30,
    autorise: true,
  },
  {
    codeOperation: 'MAN-ENT-03',
    libelle: 'Entretien périodique distribution moyenne / légère',
    gammesCompatibles: ['TGM', 'TGL'],
    dureeMinutes: 150,
    majorationAttelageMinutes: 15,
    autorise: true,
  },
  {
    codeOperation: 'MAN-ENT-04',
    libelle: 'Entretien périodique utilitaire MAN TGE',
    gammesCompatibles: ['TGE'],
    dureeMinutes: 90,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-DIAG-01',
    libelle: 'Diagnostic électronique + lecture défauts calculateurs',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL', 'TGE'],
    dureeMinutes: 60,
    majorationAttelageMinutes: 15,
    autorise: true,
  },
  {
    codeOperation: 'MAN-FRN-01',
    libelle: 'Remplacement plaquettes de frein (1 essieu)',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 120,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-FRN-02',
    libelle: 'Remplacement disques et plaquettes de frein (1 essieu)',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 240,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-FRN-03',
    libelle: 'Contrôle et réparation circuit pneumatique / freinage',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 180,
    majorationAttelageMinutes: 30,
    autorise: true,
  },
  {
    codeOperation: 'MAN-FRN-04',
    libelle: 'Remplacement disques et plaquettes avant ou arrière (TGE)',
    gammesCompatibles: ['TGE'],
    dureeMinutes: 105,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-TRN-01',
    libelle: 'Remplacement kit embrayage + calibrage boîte automatisée',
    gammesCompatibles: ['TGX', 'TGS'],
    dureeMinutes: 480,
    majorationAttelageMinutes: 30,
    autorise: true,
  },
  {
    codeOperation: 'MAN-TRN-02',
    libelle: 'Vidange boîte de vitesses et pont arrière',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 90,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-MOT-01',
    libelle: 'Contrôle système dépollution / capteurs / régénération FAP',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL', 'TGE'],
    dureeMinutes: 150,
    majorationAttelageMinutes: 0,
    autorise: true,
  },
  {
    codeOperation: 'MAN-SUS-01',
    libelle: 'Remplacement coussins pneumatiques / calibrage suspension',
    gammesCompatibles: ['TGX', 'TGS', 'TGM', 'TGL'],
    dureeMinutes: 150,
    majorationAttelageMinutes: 15,
    autorise: true,
  },
  {
    codeOperation: 'MAN-ATT-01',
    libelle: 'Contrôle et révision sellette d’attelage / liaisons remorque',
    gammesCompatibles: ['TGX', 'TGS', 'TGM'],
    dureeMinutes: 90,
    majorationAttelageMinutes: 30,
    autorise: true,
  },
];

export function gammeDepuisModele(modele: string): GammeMan | null {
  const gamme = modele.trim().toUpperCase().match(/^(TGX|TGS|TGM|TGL|TGE)(?:\s|$)/)?.[1];
  return gamme === 'TGX' || gamme === 'TGS' || gamme === 'TGM' || gamme === 'TGL' || gamme === 'TGE'
    ? gamme
    : null;
}

export function operationsAutorisees(gamme?: GammeMan | null): OperationAutorisee[] {
  return OPERATIONS_DUREES_AUTORISEES.filter(
    (operation) => operation.autorise && (!gamme || operation.gammesCompatibles.includes(gamme))
  );
}

export function calculerDureeProposee(params: {
  codesOperations: string[];
  gamme?: GammeMan | null;
  estAttele: boolean;
}): {
  dureeMinutes: number | null;
  operationsRetenues: OperationAutorisee[];
  codesIgnores: string[];
} {
  const codesCibles = new Set(params.codesOperations.map((c) => c.trim().toUpperCase()));
  const operationsRetenues: OperationAutorisee[] = [];
  const codesIgnores: string[] = [];

  for (const op of OPERATIONS_DUREES_AUTORISEES) {
    if (!codesCibles.has(op.codeOperation)) continue;
    if (!op.autorise) {
      codesIgnores.push(op.codeOperation);
      continue;
    }
    if (params.gamme && !op.gammesCompatibles.includes(params.gamme)) {
      codesIgnores.push(op.codeOperation);
      continue;
    }
    operationsRetenues.push(op);
  }

  for (const code of codesCibles) {
    const existe = OPERATIONS_DUREES_AUTORISEES.some((o) => o.codeOperation === code);
    if (!existe) codesIgnores.push(code);
  }

  if (operationsRetenues.length === 0) {
    return {
      dureeMinutes: null,
      operationsRetenues: [],
      codesIgnores,
    };
  }

  const dureeMinutes = operationsRetenues.reduce(
    (sum, op) => sum + op.dureeMinutes + (params.estAttele ? op.majorationAttelageMinutes : 0),
    0
  );

  return {
    dureeMinutes,
    operationsRetenues,
    codesIgnores,
  };
}
