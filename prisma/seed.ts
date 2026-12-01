import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  TypeContrat,
  LongueurType,
  Specialite,
  TypeIntervention,
  ConfigurationArrivee,
  StatutRDV,
  RoleUtilisateurAtelier,
} from "@prisma/client";

const prisma = new PrismaClient({
  log: ["query", "error"],
});

function getDateAujourdhuiAt(heure: number, minute: number): Date {
  const d = new Date();
  d.setHours(heure, minute, 0, 0);
  return d;
}

function getDateDemainAt(heure: number, minute: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(heure, minute, 0, 0);
  return d;
}

async function createDemoAtelierUsers(): Promise<void> {
  const accounts = [
    {
      name: process.env.ATELIER_CHEF_NAME ?? "Chef d'atelier MAN",
      email: (process.env.ATELIER_CHEF_EMAIL ?? "chef@truckslot.local").trim().toLowerCase(),
      password: process.env.ATELIER_CHEF_PASSWORD,
      role: RoleUtilisateurAtelier.CHEF_ATELIER,
    },
    {
      name: process.env.ATELIER_RECEPTIONNAIRE_NAME ?? "Réceptionnaire MAN",
      email: (process.env.ATELIER_RECEPTIONNAIRE_EMAIL ?? "receptionnaire@truckslot.local").trim().toLowerCase(),
      password: process.env.ATELIER_RECEPTIONNAIRE_PASSWORD,
      role: RoleUtilisateurAtelier.RECEPTIONNAIRE,
    },
  ];

  for (const account of accounts) {
    const existing = await prisma.utilisateurAtelier.findUnique({ where: { email: account.email } });
    if (existing && !account.password) {
      console.log(`ℹ️  Compte ${account.email} déjà présent; mot de passe conservé.`);
      continue;
    }

    const password = account.password ?? randomBytes(24).toString("base64url");
    const motDePasse = await bcrypt.hash(password, 12);
    if (existing) {
      await prisma.utilisateurAtelier.update({
        where: { id: existing.id },
        data: { nom: account.name, role: account.role, actif: true, motDePasse },
      });
    } else {
      await prisma.utilisateurAtelier.create({
        data: {
          nom: account.name,
          email: account.email,
          motDePasse,
          role: account.role,
          actif: true,
        },
      });
    }

    console.log("─────────────────────────────────────────");
    console.log(`Compte atelier ${account.role}:`);
    console.log(`   E-mail       : ${account.email}`);
    console.log(`   Mot de passe : ${password}`);
    console.log("─────────────────────────────────────────");
  }
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Le seed de démonstration est désactivé en production.");
  }

  console.log("🌱 Début du seed TruckSlot...");
  await createDemoAtelierUsers();

  // ─── 1. Nettoyage dans l'ordre inverse des dépendances ───────────────────────
  await prisma.$transaction([
    prisma.notificationLog.deleteMany(),
    prisma.rendezVous.deleteMany(),
    prisma.camion.deleteMany(),
    prisma.client.deleteMany(),
    prisma.mecanicien.deleteMany(),
    prisma.travee.deleteMany(),
  ]);
  console.log("🗑️  Tables nettoyées.");

  // ─── 2. Création des travées ──────────────────────────────────────────────────
  const [travee1, travee2, travee3] = await prisma.$transaction([
    prisma.travee.create({
      data: {
        nom: "Travée 1 - Fosse",
        accepteAttele: false,
        estActive: true,
      },
    }),
    prisma.travee.create({
      data: {
        nom: "Travée 2 - Grand Format",
        accepteAttele: true,
        estActive: true,
      },
    }),
    prisma.travee.create({
      data: {
        nom: "Travée 3 - Diagnostic",
        accepteAttele: false,
        estActive: true,
      },
    }),
  ]);
  console.log("✅ 3 Travées créées.");

  // ─── 3. Création des mécaniciens ──────────────────────────────────────────────
  const [ahmed, marie, karim, jeanPierre] = await prisma.$transaction([
    prisma.mecanicien.create({
      data: {
        nom: "Ahmed Benali",
        specialite: Specialite.POLYVALENT,
        estDisponible: true,
      },
    }),
    prisma.mecanicien.create({
      data: {
        nom: "Marie Dupont",
        specialite: Specialite.DIAGNOSTIC_MAN_CATS,
        estDisponible: true,
      },
    }),
    prisma.mecanicien.create({
      data: {
        nom: "Karim Rousseau",
        specialite: Specialite.HYDRAULIQUE_CARROSSERIE,
        estDisponible: false,
      },
    }),
    prisma.mecanicien.create({
      data: {
        nom: "Jean-Pierre Martin",
        specialite: Specialite.MECANIQUE_LOURDE,
        estDisponible: true,
      },
    }),
  ]);
  console.log("✅ 4 Mécaniciens créés.");

  // ─── 4. Création des clients avec leurs camions ───────────────────────────────
  const [clientDurand, clientLogistique, clientMartin] = await prisma.$transaction([
    prisma.client.create({
      data: {
        raisonSociale: "TRANSPORTS DURAND",
        ice: "001234567000012",
        gestionnaireNom: "Pierre Durand",
        gestionnaireEmail: "p.durand@transports-durand.fr",
        gestionnaireTel: "+33 6 12 34 56 78",
        chauffeurNom: "Marc Leroy",
        chauffeurTel: "+33 6 98 76 54 32",
        typeContrat: TypeContrat.GARANTIE_CONSTRUCTEUR,
        camions: {
          create: [
            {
              immatriculation: "AB-123-CD",
              vin: "VF7CLRHZ813456789",
              marque: "Renault",
              modele: "T480 High Sleeper",
              kilometrage: 342000,
              longueurType: LongueurType.ATTELE,
            },
            {
              immatriculation: "EF-456-GH",
              vin: "VF7CLRHZ813456790",
              marque: "Volvo",
              modele: "FH 500",
              kilometrage: 189500,
              longueurType: LongueurType.SOLO,
            },
          ],
        },
      },
    }),
    prisma.client.create({
      data: {
        raisonSociale: "LOGISTIQUE EXPRESS",
        ice: "002345678000023",
        gestionnaireNom: "Sophie Bernard",
        gestionnaireEmail: "s.bernard@logistique-express.fr",
        gestionnaireTel: "+33 6 23 45 67 89",
        chauffeurNom: "Thomas Moreau",
        chauffeurTel: "+33 6 87 65 43 21",
        typeContrat: TypeContrat.CONTRAT_SERVICECARE,
        camions: {
          create: [
            {
              immatriculation: "IJ-789-KL",
              vin: "WDB9330321L123456",
              marque: "Mercedes-Benz",
              modele: "Actros 1853",
              kilometrage: 275000,
              longueurType: LongueurType.ATTELE,
            },
            {
              immatriculation: "MN-012-OP",
              vin: "WDB9330321L123457",
              marque: "Scania",
              modele: "R500 V8",
              kilometrage: 420000,
              longueurType: LongueurType.ATTELE,
            },
          ],
        },
      },
    }),
    prisma.client.create({
      data: {
        raisonSociale: "SARL MARTIN FRERES",
        ice: "003456789000034",
        gestionnaireNom: "Jacques Martin",
        gestionnaireEmail: "j.martin@martin-freres.fr",
        gestionnaireTel: "+33 6 34 56 78 90",
        chauffeurNom: null,
        chauffeurTel: null,
        typeContrat: TypeContrat.HORS_GARANTIE,
        camions: {
          create: [
            {
              immatriculation: "QR-345-ST",
              vin: "YV2RT40A581234567",
              marque: "DAF",
              modele: "XF 530",
              kilometrage: 88000,
              longueurType: LongueurType.SOLO,
            },
          ],
        },
      },
      include: { camions: true },
    }),
  ]);
  console.log("✅ 3 Clients et 5 Camions créés.");

  // ─── 5. Récupération des camions créés ────────────────────────────────────────
  const camionsDurand = await prisma.camion.findMany({
    where: { clientId: clientDurand.id },
    orderBy: { immatriculation: "asc" },
  });
  const camionsLogistique = await prisma.camion.findMany({
    where: { clientId: clientLogistique.id },
    orderBy: { immatriculation: "asc" },
  });
  const camionsMartin = await prisma.camion.findMany({
    where: { clientId: clientMartin.id },
  });

  const camionDurand1 = camionsDurand[0]; // AB-123-CD (ATTELE)
  const camionDurand2 = camionsDurand[1]; // EF-456-GH (SOLO)
  const camionLogistique1 = camionsLogistique[0]; // IJ-789-KL (ATTELE)
  const camionMartin1 = camionsMartin[0]; // QR-345-ST (SOLO)

  // ─── 6. Création des rendez-vous ─────────────────────────────────────────────
  const rdv1DateDebut = getDateAujourdhuiAt(8, 0);
  const rdv1DateFin = getDateAujourdhuiAt(10, 30);

  const rdv2DateDebut = getDateAujourdhuiAt(10, 0);
  const rdv2DateFin = getDateAujourdhuiAt(12, 0);

  const rdv3DateDebut = getDateAujourdhuiAt(14, 0);
  const rdv3DateFin = getDateAujourdhuiAt(16, 0);

  const rdv4DateDebut = getDateDemainAt(9, 0);
  const rdv4DateFin = getDateDemainAt(11, 30);

  const [rdv1, rdv2, rdv3, rdv4] = await prisma.$transaction([
    // RDV 1 — EN COURS : Révision Renault Attélé de Durand, Travée 2 Grand Format
    prisma.rendezVous.create({
      data: {
        numeroTicket: "MAN-2026-0001",
        clientId: clientDurand.id,
        camionId: camionDurand1.id,
        traveeId: travee2.id,
        mecanicienId: ahmed.id,
        typeIntervention: TypeIntervention.REVISION,
        descriptionPanne:
          "Révision complète des 300 000 km : vidange moteur, filtre à air, filtre gasoil, filtre habitacle, contrôle freins et pneus.",
        configurationArrivee: ConfigurationArrivee.ATTELE,
        dateDebut: rdv1DateDebut,
        dateFin: rdv1DateFin,
        dureeMinutes: 150,
        statut: StatutRDV.EN_COURS,
      },
    }),
    // RDV 2 — ARRIVE : Diagnostic Mercedes de Logistique Express, Travée 3 Diagnostic
    prisma.rendezVous.create({
      data: {
        numeroTicket: "MAN-2026-0002",
        clientId: clientLogistique.id,
        camionId: camionLogistique1.id,
        traveeId: travee3.id,
        mecanicienId: marie.id,
        typeIntervention: TypeIntervention.DIAGNOSTIC,
        descriptionPanne:
          "Voyant moteur allumé depuis 3 jours. Perte de puissance signalée par le chauffeur en charge, notamment en côte.",
        configurationArrivee: ConfigurationArrivee.ATTELE,
        dateDebut: rdv2DateDebut,
        dateFin: rdv2DateFin,
        dureeMinutes: 120,
        statut: StatutRDV.ARRIVE,
      },
    }),
    // RDV 3 — PRET_RETRAIT : Panne DAF Solo de Martin, Travée 1 Fosse
    prisma.rendezVous.create({
      data: {
        numeroTicket: "MAN-2026-0003",
        clientId: clientMartin.id,
        camionId: camionMartin1.id,
        traveeId: travee1.id,
        mecanicienId: jeanPierre.id,
        typeIntervention: TypeIntervention.PANNE_MECANIQUE,
        descriptionPanne:
          "Fuite d'huile sous le moteur, joint de culasse suspecté. Bruits anormaux au ralenti depuis 500 km.",
        configurationArrivee: ConfigurationArrivee.SOLO,
        dateDebut: rdv3DateDebut,
        dateFin: rdv3DateFin,
        dureeMinutes: 120,
        statut: StatutRDV.PRET_RETRAIT,
      },
    }),
    // RDV 4 — CONFIRME : Urgence Volvo Solo de Durand, demain matin
    prisma.rendezVous.create({
      data: {
        numeroTicket: "MAN-2026-0004",
        clientId: clientDurand.id,
        camionId: camionDurand2.id,
        traveeId: null,
        mecanicienId: null,
        typeIntervention: TypeIntervention.URGENCE,
        descriptionPanne:
          "Panne hydraulique sur la direction assistée — véhicule immobilisé sur autoroute. Remorquage prévu ce soir, intervention urgente demandée pour demain matin dès l'ouverture.",
        configurationArrivee: ConfigurationArrivee.SOLO,
        dateDebut: rdv4DateDebut,
        dateFin: rdv4DateFin,
        dureeMinutes: 150,
        statut: StatutRDV.CONFIRME,
      },
    }),
  ]);
  console.log("✅ 4 Rendez-vous créés.");

  // ─── 7. Logs de notifications ─────────────────────────────────────────────────
  await prisma.$transaction([
    prisma.notificationLog.create({
      data: {
        rendezVousId: rdv1.id,
        type: "EMAIL_CONFIRMATION",
        destinataire: clientDurand.gestionnaireEmail,
        sujet: `[TruckSlot] Confirmation RDV ${rdv1.numeroTicket} — TRANSPORTS DURAND`,
        corps: `Votre rendez-vous du ${rdv1DateDebut.toLocaleDateString("fr-FR")} à 08h00 pour le camion AB-123-CD (Révision 300 000 km) a été confirmé. Travée : Travée 2 - Grand Format.`,
        statut: "ENVOYE",
      },
    }),
    prisma.notificationLog.create({
      data: {
        rendezVousId: rdv2.id,
        type: "SMS_RAPPEL",
        destinataire: clientLogistique.gestionnaireTel,
        sujet: null,
        corps: `[TruckSlot] Rappel : votre camion IJ-789-KL est attendu aujourd'hui à 10h00 pour un diagnostic. Réf : ${rdv2.numeroTicket}.`,
        statut: "ENVOYE",
      },
    }),
    prisma.notificationLog.create({
      data: {
        rendezVousId: rdv3.id,
        type: "EMAIL_PRET_RETRAIT",
        destinataire: clientMartin.gestionnaireEmail,
        sujet: `[TruckSlot] Votre camion QR-345-ST est prêt — ${rdv3.numeroTicket}`,
        corps: `Les travaux sur votre camion DAF XF 530 (immat. QR-345-ST) sont terminés. Votre véhicule est disponible au retrait. Merci de vous présenter à l'accueil.`,
        statut: "ENVOYE",
      },
    }),
    prisma.notificationLog.create({
      data: {
        rendezVousId: rdv4.id,
        type: "EMAIL_CONFIRMATION",
        destinataire: clientDurand.gestionnaireEmail,
        sujet: `[TruckSlot] Confirmation RDV URGENCE ${rdv4.numeroTicket} — TRANSPORTS DURAND`,
        corps: `Votre demande d'intervention urgente pour le Volvo FH 500 (EF-456-GH) a été enregistrée. Intervention planifiée pour demain à 09h00. Un mécanicien sera affecté dès que possible.`,
        statut: "ENVOYE",
      },
    }),
  ]);
  console.log("✅ 4 Logs de notifications créés.");

  console.log("\n🎉 Seed TruckSlot terminé avec succès !");
  console.log("─────────────────────────────────────────");
  console.log(`   Travées     : 3 (${travee1.nom}, ${travee2.nom}, ${travee3.nom})`);
  console.log(`   Mécaniciens : 4 (${ahmed.nom}, ${marie.nom}, ${karim.nom}, ${jeanPierre.nom})`);
  console.log(`   Clients     : 3`);
  console.log(`   Camions     : 5`);
  console.log(`   Rendez-vous : 4 (aujourd'hui + demain)`);
  console.log(`   Notifs log  : 4`);
  console.log("─────────────────────────────────────────");
}

main()
  .catch((e: unknown) => {
    console.error("❌ Erreur lors du seed :", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
