# Pointage déclaratif et pilotage atelier TruckSlot

## Architecture et synchronisation

Le module réutilise la base PostgreSQL, Prisma, la session `truckslot_atelier_session` et les entités `Camion`, `RendezVous` et `UtilisateurAtelier` de TruckSlot. Aucun capteur ni service tiers n'est requis. Les écrans relisent l'état toutes les 15 à 20 secondes et incrémentent le chronomètre localement chaque seconde.

Le périmètre SAV est regroupé dans `src/modules/sav/` : les écrans sont dans `components/`, les validations dans `schemas/`, les permissions dans `services/`, les handlers dans `actions/` et les agrégations dans `kpi/`. Les quatre routes `/sav/rdv`, `/sav/pointage`, `/sav/directeur` et `/sav/dg` partagent le même layout, `SavNavbar` et `SavPageShell`. Les rôles voient les mêmes onglets; les pages ou actions non autorisées restent en lecture seule ou affichent un message d'accès.

Le mécanicien est une ressource `Mecanicien` planifiable avec ses indisponibilités, pas un compte `UtilisateurAtelier`. Le pointage est géré par le Chef d'atelier et le Directeur SAV; le Directeur général le consulte en lecture seule.

- Un rendez-vous `CONFIRME` ou `ARRIVE` du jour est proposé au Chef d'atelier et au Directeur SAV habilités au pointage; les arrivées et travaux déjà commencés restent visibles.
- Le premier pointage d'un rendez-vous passe son statut à `EN_COURS_ATELIER`. La sortie finale d'une zone le passe à `TERMINE_ATELIER`.
- Les urgences sans rendez-vous utilisent un camion déjà enregistré; `rendezVousId` et le temps prévu sont alors nuls.
- Les modifications atomiques s'exécutent en transaction sérialisable. Un index unique partiel empêche plusieurs sessions actives pour un même camion.
- Une occupation par un autre camion est renvoyée comme conflit explicite et exige une confirmation dans l'interface avant une nouvelle tentative.
- Le job `truckslot-pointage-watchdog`, toutes les 15 minutes, utilise `CRON_SECRET` et classe les sessions trop anciennes en `A_VERIFIER`. Le seuil initial est de 12 h et est configurable par un responsable (1 à 72 h).

## Données et écarts

`RendezVous.tempsPrevuRdvMin` est initialisé depuis `dureeMinutes`; `heureRestitutionPrevue` suit `dateFin`. `heureArriveeAtelier` est renseigné au passage en `ARRIVE`.

`PointageZone` garde une ligne par passage dans une zone :

- `tempsPrevuRdvMin` est une photographie du temps TruckSlot au moment de l'entrée;
- `estimationInitialeMin` n'est jamais écrasée; toute révision met à jour `estimationCouranteMin` et crée `HistoriqueRevisionEstimation` avec auteur, motif et horodatage;
- `ecartPlanificationMin = estimationCouranteMin - tempsPrevuRdvMin`;
- à la sortie, `dureeReelleMin = sortieAt - entreeAt` et `ecartExecutionMin = dureeReelleMin - estimationCouranteMin`;
- les corrections responsables sont conservées dans `AuditCorrectionPointage` (valeurs avant/après, champ, auteur, motif).

La migration matérialise les travées TruckSlot existantes comme zones `TRAVEE`; les responsables peuvent ajouter les zones `POSTE` et `FOSSE` depuis l'écran de pointage.

## Routes livrées

| Route | Autorisation |
| --- | --- |
| `/sav/rdv` | `RECEPTIONNAIRE`, `CHEF_ATELIER`, `DIRECTEUR_SAV`, `DIRECTEUR_GENERAL` |
| `/sav/pointage` | `CHEF_ATELIER`, `DIRECTEUR_SAV`; `DIRECTEUR_GENERAL` en lecture seule |
| `/sav/directeur` | `CHEF_ATELIER`, `DIRECTEUR_SAV`; `DIRECTEUR_GENERAL` en lecture seule |
| `/sav/dg` | `DIRECTEUR_GENERAL`, `DIRECTEUR_SAV` |
| `GET /api/sav/pointage` | `CHEF_ATELIER`, `DIRECTEUR_SAV`, `DIRECTEUR_GENERAL` (consultation) |
| `POST/PATCH /api/sav/pointage` | `CHEF_ATELIER`, `DIRECTEUR_SAV` uniquement |
| `POST /api/sav/pointage/zones` | Chef d'atelier, Directeur SAV |
| `GET /api/sav/pointage/analytics` et `/export` | direction autorisée à consulter les indicateurs |
| `GET/PATCH /api/sav/rdv` et routes RDV associées | lecture selon rôle; accueil limité au pointage d'arrivée et aux urgences, autres modifications réservées aux responsables |
| `POST /api/sav/pointage/cron` | secret serveur `CRON_SECRET` uniquement; job Render toutes les 15 minutes |

Les anciennes URL `/atelier/*` et `/api/atelier/*` de planning et pointage sont conservées comme compatibilité et renvoient vers les pages ou handlers SAV canoniques.

L'export CSV est téléchargé directement. « Export PDF » ouvre la boîte d'impression du navigateur (choisir « Enregistrer au format PDF »).

## Déploiement

1. Sauvegarder la base, puis exécuter `npm run db:migrate:deploy` (la migration crée les zones de travée et les index de concurrence).
2. `npm run build` génère aussi le client Prisma.
3. Créer les comptes applicatifs optionnels avec les variables correspondant aux rôles de connexion, puis exécuter `npm run seed` hors production. Les mécaniciens se gèrent comme ressources dans les paramètres atelier et n'ont ni compte ni identifiants.
4. Le cron Render de surveillance réutilise `NEXT_PUBLIC_APP_URL` et `CRON_SECRET`; aucun secret n'est exposé au navigateur.

Les utilisateurs déjà présents sont conservés par le seed; chaque rôle optionnel n'est créé que si son e-mail et son mot de passe sont fournis. Le seed refuse toujours de s'exécuter en production.
