# Pointage déclaratif et pilotage atelier TruckSlot

## Architecture et synchronisation

Le module réutilise la base PostgreSQL, Prisma, la session `truckslot_atelier_session` et les entités `Camion`, `RendezVous` et `UtilisateurAtelier` de TruckSlot. Aucun capteur ni service tiers n'est requis. Les écrans relisent l'état toutes les 15 à 20 secondes et incrémentent le chronomètre localement chaque seconde.

Le périmètre SAV est regroupé dans `src/modules/sav/` : les écrans sont dans `components/`, les validations dans `schemas/`, les permissions dans `services/`, les handlers dans `actions/` et les agrégations dans `kpi/`. Les quatre routes `/sav/rdv`, `/sav/pointage`, `/sav/directeur` et `/sav/dg` partagent le même layout, `SavNavbar` et `SavPageShell`. Les rôles voient les mêmes onglets; les pages ou actions non autorisées restent en lecture seule ou affichent un message d'accès.

Le mécanicien est une ressource `Mecanicien` planifiable avec ses indisponibilités, pas un compte `UtilisateurAtelier`. Le Chef d'atelier saisit et révise les estimations. Le Directeur SAV peut superviser, clôturer et régulariser les pointages ; le Directeur général les consulte en lecture seule.

- Un rendez-vous `CONFIRME` ou `ARRIVE` du jour est proposé au Chef d'atelier ; les arrivées et travaux déjà commencés restent visibles aux responsables habilités.
- Le premier pointage d'un rendez-vous passe son statut à `EN_COURS_ATELIER`. La sortie finale d'une zone le passe à `TERMINE_ATELIER`.
- Les urgences sans rendez-vous utilisent un camion déjà enregistré; `rendezVousId` et le temps prévu sont alors nuls.
- Dans « Dossiers et camions », rechercher le ticket, l'immatriculation, le VIN ou la société : les dossiers pointables et les camions enregistrés sans dossier pointable utilisent les mêmes champs de zone et d'estimation. Les recherches de camions sont limitées aux 80 derniers résultats correspondants; préciser la recherche si nécessaire.
- Un camion ayant un dossier pointable est présenté par son dossier et le pointage lui est rattaché. Si plusieurs dossiers sont pointables, sélectionner explicitement le dossier concerné. Sans dossier, l'intervention peut être pointée directement sur le camion.
- Le modèle `PointageZone` et les statuts sont communs aux deux situations : aucun champ ou statut « exceptionnel » n'existe, aucune migration de données n'est nécessaire.
- À l'entrée en zone, les opérations du référentiel atelier fourni peuvent composer une proposition ; seul le Chef d'atelier applique ou modifie l'estimation avant validation. Les codes transmis sont contrôlés, mais ne sont pas conservés dans le pointage. La gamme est issue du modèle enregistré ou choisie explicitement ; le préfixe VIN `WMA` ne détermine pas la gamme.
- Les formulaires d'urgence et de réservation suggèrent les gammes MAN dans le champ modèle, sans empêcher la saisie libre. Au pointage, la gamme reconnue dans le modèle est affichée ; si elle est inconnue, elle peut être sélectionnée pour filtrer les opérations.
- Les modifications atomiques s'exécutent en transaction sérialisable. Un index unique partiel empêche plusieurs sessions actives pour un même camion.
- Une zone occupée ou affectée à un autre dossier ne peut pas recevoir de pointage. Une intervention en cours ou un pointage ouvert bloque toute nouvelle réservation de la travée jusqu'à sa clôture ; un rendez-vous confirmé ou arrivé bloque uniquement son créneau. À l'entrée en zone, seuls les créneaux en cours et les interventions encore actives sont vérifiés.
- La réservation, la replanification et l'affectation considèrent aussi le mécanicien d'une intervention active ou d'un pointage ouvert comme occupé, même après la fin prévue. Cette règle prudente bloque également les créneaux futurs jusqu'à clôture ; les reports réservés et absences restent vérifiés. Une travée ou un mécanicien encore occupé ne peut pas être désactivé.
- Au démarrage et à l'entrée en zone, les conflits de travée ou de zone et de technicien sont distingués ; les pointages, rendez-vous, reports réservés et absences concernés sont contrôlés à cet instant. Le journal serveur indique les identifiants des ressources, la fenêtre vérifiée et les identifiants et fenêtres des conflits, sans données client.
- À l'entrée ou au déplacement, le dossier reçoit dans la même transaction la travée liée à la nouvelle zone ; pour un poste ou une fosse sans travée liée, son ancienne affectation est retirée. L'ancienne zone n'empêche pas le mouvement ; la nouvelle reste soumise aux contrôles d'occupation et le pointage précédent est clôturé. Lorsqu'une nouvelle travée est affectée, le solde du créneau initial est aussi vérifié pour éviter un chevauchement de réservations.
- Le planning affiche les pointages actifs dont le temps écoulé dépasse strictement l'estimation courante, avec l'estimation et le temps écoulé : tous les pointages du jour et ceux associés aux suites des jours futurs. Pour une travée, le planning du jour souligne également son occupation jusqu'à la fermeture. Le temps écoulé est celui du chronomètre du pointage, y compris hors horaires d'ouverture, comme dans le cockpit. La zone reste occupée jusqu'à la sortie ou régularisation ; l'alerte active disparaît ensuite, mais l'écart réel et les corrections restent tracés.
- Le compteur global « Dossiers en cours » du planning réunit les dossiers arrivés ou en cours du créneau et des suites, et les interventions avec pointage actif visible à la date sélectionnée, sans doublon par dossier ou camion sans dossier. Les dossiers terminés, prêts, clôturés ou annulés sont exclus. Un pointage encore ouvert reste toutefois signalé en dépassement même si le statut de son dossier est terminé ou clôturé : cette incohérence nécessite une régularisation. Les filtres du planning n'affectent pas les compteurs globaux. Les statuts sont actuels : les données disponibles ne permettent pas de reconstituer exactement un compteur historique.
- La migration `20261214180000_unique_active_zone` refuse de s'appliquer si une zone possède déjà plusieurs pointages actifs : il faut les régulariser et les clôturer avant déploiement. L'index unique partiel protège chaque zone ; les conflits entre zones liées à une même travée et entre rendez-vous et pointages sont vérifiés dans des transactions sérialisables.
- Le job `truckslot-pointage-watchdog`, toutes les 15 minutes, utilise `CRON_SECRET` et classe les sessions trop anciennes en `A_VERIFIER`. Le seuil initial est de 12 h et est configurable par un responsable (1 à 72 h).
- La consultation du pointage par le Directeur général ne modifie pas la base : les sessions dépassant le seuil y sont affichées « À vérifier » même si le cron ne les a pas encore mises à jour.

## Suites dans le planning

La migration `20261215170000_planning_reports` ajoute les réservations de suite liées aux dossiers ou aux pointages sans dossier, sans modifier leur créneau d'origine. Le cron existant les recalcule toutes les 15 minutes ; l'ouverture du planning par un utilisateur habilité à le gérer déclenche aussi une synchronisation, renouvelée au plus toutes les 15 minutes pendant sa consultation. Le Directeur général reste en lecture seule et ne déclenche pas ce calcul. Une intervention active est retenue une heure avant la fermeture ou dès que son estimation dépasse la fermeture ; un dossier sans créneau disponible peut également être reporté. Les dossiers terminés ou prêts au retrait ne réservent pas de ressources pour une suite. Le prochain jour ouvré exclut le dimanche et la suite couvre les heures d'ouverture.

Une suite est réservée uniquement si la zone et le technicien sont disponibles toute la journée, sans déplacer un rendez-vous existant. Sinon, elle apparaît « À planifier » avec le technicien initial, indiqué comme non réservé. Un changement de zone invalide une réservation devenue inexacte ; celle-ci passe « À planifier ». La synchronisation recalcule les suites du prochain jour ouvré, mais ne réaffecte pas celles du jour courant. Il n'existe pas encore d'action de réaffectation manuelle d'une suite. Pour les postes et fosses, la compatibilité des ensembles attelés n'étant pas renseignée, leurs suites restent à planifier. Le calcul utilise le fuseau horaire du serveur ; en production, configurer `TZ=Africa/Casablanca`.

Dans la fiche d'un dossier arrivé, l'accueil ou un responsable peut modifier manuellement sa travée avant le pointage. La travée doit être active, compatible avec le véhicule et libre à l'instant du changement ainsi que sur le créneau du rendez-vous ; le serveur contrôle également les reports et pointages actifs. Ce changement modifie la travée du dossier d'origine, pas les suites déjà créées.

La migration `20261216110000_planning_report_checkpoint` ajoute l'horodatage du dernier calcul réussi. Chaque synchronisation vérifie les suites manquées du jour ouvré courant (ou du prochain jour ouvré si l'atelier est fermé), puis calcule les suites futures. Le checkpoint et les reports sont validés ensemble ; un verrou PostgreSQL transactionnel empêche les exécutions parallèles et un échec ne fait pas avancer le checkpoint. L'horodatage `evalueJusqua` et le nombre `rattrapes` figurent dans la réponse du cron.

La reprise ne reconstitue pas les journées déjà passées. Elle conserve les reports existants, y compris les annulations de régularisation. Si l'occupation à la fermeture précédente ne peut pas être établie par un pointage encore ouvert, la suite apparaît « Rattrapage à vérifier » sans réservation. L'historique complet des changements d'affectation et de statut n'étant pas disponible, il ne permet pas de reconstituer avec certitude les situations passées. Lors de la première synchronisation après migration, le checkpoint est initialisé après évaluation du jour courant : il n'indique pas une couverture antérieure.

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
| `POST/PATCH /api/sav/pointage` | estimation et entrée : `CHEF_ATELIER` ; sortie et régularisation : `CHEF_ATELIER`, `DIRECTEUR_SAV` |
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

## Tests d'occupation

Sur une base PostgreSQL **locale et dédiée** nommée `truckslot_occupancy_test`, après application des migrations, définir `TEST_DATABASE_URL` vers cette base et exécuter `node --import tsx --test --test-concurrency=1 tests/workshop-allocation.integration.mjs tests/pointage-unifie.integration.mjs`. Ces tests créent des données fictives et ne doivent pas être dirigés vers une base partagée.

Pour les reports, utiliser une base PostgreSQL locale dédiée et migrée nommée `planning_test`, puis exécuter `node --import tsx --test tests/planning-reports.integration.mjs` avec `TEST_DATABASE_URL` pointant vers cette base.
