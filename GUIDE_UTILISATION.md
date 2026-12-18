# Guide d'utilisation — SAV MAN

## 1. Intérêt de l'application

SAV MAN accompagne la prise en charge d'un véhicule, de la demande de rendez-vous jusqu'à sa restitution. L'application permet de :

- proposer des créneaux en tenant compte des ressources de l'atelier ;
- visualiser les dossiers, les arrivées et les urgences dans un planning commun ;
- suivre l'occupation des fosses et emplacements au sol et comparer les temps prévus, estimés et réels ;
- signaler les dépassements et préparer les suites d'intervention ;
- informer le client et recueillir son avis ;
- aider les responsables à suivre l'activité et les indicateurs de l'atelier.

## 2. Accès et rôles

Le **client** utilise le portail sans compte atelier. Le **réceptionnaire**, le **chef d'atelier**, le **directeur SAV** et le **directeur général** se connectent sur `/atelier/login` avec leur compte. Utiliser **Déconnexion** en fin de session.

Le technicien ou mécanicien est une **ressource d'atelier**, pas un compte utilisateur. Les actions dans l'application sont réalisées par les personnes habilitées.

| Fonction | Réceptionnaire | Chef d'atelier | Directeur SAV | Directeur général |
|---|---|---|---|---|
| Planning et consultation des dossiers | Oui | Oui | Oui | Lecture seule |
| Arrivée, affectation, urgence et statut du dossier | Oui | Oui | Oui | Non |
| Entrée en zone et estimation | Non | Oui | Non | Non |
| Sortie et régularisation des pointages | Non | Oui | Oui | Non |
| Consultation du pointage et cockpit directeur | Non | Oui | Oui | Lecture seule |
| Historique et résultats des enquêtes | Non | Oui | Oui | Oui |
| Configuration atelier | Non | Oui | Oui | Non |
| Pilotage DG et exports | Non | Non | Oui | Oui |

Le directeur SAV peut superviser et régulariser les pointages, mais **seul le chef d'atelier saisit et révise l'estimation officielle**. Le directeur général consulte les données sans modifier l'activité.

## 3. Client

**Intérêt :** demander un rendez-vous, suivre son véhicule et transmettre son avis sans se déplacer à l'atelier.

### Réserver

1. Ouvrir `/reservation` et saisir l'immatriculation.
2. Pour un véhicule connu, vérifier les informations affichées et suivre la vérification par code envoyé au contact enregistré. Pour un nouveau véhicule, renseigner les informations demandées sur le véhicule, la société et les contacts.
3. Choisir le type d'intervention, le kilométrage et la configuration **solo** ou **attelé**. Décrire le besoin ; une photo peut être ajoutée.
4. Choisir une date et un créneau disponible, puis confirmer.
5. Conserver le numéro de ticket et le lien sécurisé communiqué dans le cadre de la réservation.

Les suggestions de modèles MAN facilitent la saisie. Elles ne remplacent pas la vérification du véhicule.

### Suivre, modifier ou annuler

- Ouvrir le lien sécurisé du dossier ou utiliser `/suivi` avec le numéro de ticket et le jeton du lien.
- Consulter les informations du rendez-vous et sa progression jusqu'à la restitution.
- Pour un dossier **Confirmé**, utiliser les commandes de modification ou d'annulation lorsqu'elles sont proposées. Elles ne sont plus disponibles moins de deux heures avant le rendez-vous ; contacter alors l'atelier.

Le lien et le jeton donnent accès au dossier : ne pas les partager publiquement. Si le lien est perdu, contacter l'atelier.

### Donner son avis

Lorsque le véhicule est **Prêt au retrait** ou le dossier **Clôturé**, ouvrir le lien client et remplir l'enquête de satisfaction. Une seule réponse est enregistrée par dossier.

Le formulaire est réservé au client ; il n'est pas proposé lorsqu'un compte atelier est connecté. Le bon de sortie est réservé aux utilisateurs atelier.

## 4. Réceptionnaire

**Intérêt :** organiser les arrivées, prendre en charge les urgences et tenir le client informé.

### Utiliser le planning

1. Ouvrir **Timeline Interactive** (`/sav/rdv`).
2. Choisir une date ou **Aujourd'hui**, puis utiliser les filtres disponibles.
3. Cliquer sur un dossier pour consulter l'état, le véhicule, les contacts, l'intervention et les affectations.
4. Affecter un technicien disponible ; si le dossier est arrivé, modifier son emplacement si nécessaire. Les disponibilités sont vérifiées à l'enregistrement.

### Accueillir et suivre le véhicule

À son arrivée, ouvrir le dossier et cliquer sur **Marquer arrivé**. Avant de démarrer l'intervention, renseigner et enregistrer le **N° OR / bon de commande**. Toute modification d'un numéro existant exige un motif et est enregistrée avec son auteur. Selon son état et les commandes disponibles, démarrer l'intervention, signaler le véhicule prêt au retrait, puis clôturer le dossier. Le passage au statut prêt déclenche les notifications prévues selon la configuration de l'atelier.

Pour une urgence, cliquer sur **Entrée Urgence / Sans RDV**, renseigner le véhicule, les informations demandées, la panne et le **N° OR / bon de commande obligatoire**, puis choisir les ressources proposées et valider. Leur disponibilité est revérifiée.

Le réceptionnaire n'a pas accès au pointage, aux paramètres, à l'historique de management ni aux enquêtes. Le planning ne montre pas les occupations issues du pointage : consulter les disponibilités proposées avant d'affecter une ressource.

Le panneau d'allocation indique les emplacements libres **à l'instant de la consultation**, en tenant compte des occupations et réservations connues et du filtre solo/attelé. Ces pistes ne réservent ni durée ni ressource et ne garantissent pas la disponibilité d'un créneau : le serveur vérifie l'affectation lors de sa validation. Hors horaires et pour une autre date, aucune disponibilité instantanée n'est annoncée. Un report suggéré reste à vérifier et ne réserve rien.

Dans le panneau à droite, consulter la file d'accueil ou lancer **Rechercher les créneaux** après avoir choisi l'intervention et la configuration solo ou attelée. Les propositions tiennent compte des ressources disponibles, ne réservent rien et excluent le dimanche.

La synchronisation des suites de planning est manuelle : cliquer sur **Synchroniser les suites**. Actualiser le planning ne lance pas cette modification.

## 5. Chef d'atelier

**Intérêt :** organiser les ressources, décider des estimations et suivre l'avancement réel des interventions.

### Préparer l'atelier

Dans **Paramètres** (`/atelier/parametres`) :

1. Dans **Fosses et emplacements au sol**, ajouter ou modifier les emplacements, leur type et leur état actif. Pour chaque emplacement, préciser s'il accepte les ensembles attelés. Les deux types sont réservables et pointables.
2. Dans **Équipe technique**, gérer les techniciens, leur spécialité et leurs indisponibilités.
3. Dans **Atelier & notifications**, ajuster le seuil des pointages « à vérifier » entre 1 et 72 heures.

Les changements d'affectation ou de disponibilité sont soumis aux contrôles de l'application ; une ressource occupée ne doit pas être utilisée simultanément pour un autre véhicule.

Après migration des anciennes données, les anciennes travées et les postes sont classés « au sol » ; les fosses restent des fosses. Les anciens postes et fosses autonomes n'acceptent pas les attelés par défaut : vérifier leur compatibilité dans les paramètres avant de l'activer.

### Pointer une entrée en zone

1. Ouvrir **Pointage** (`/sav/pointage`) et rechercher le ticket, l'immatriculation, le VIN ou la société.
2. Sélectionner le dossier concerné et vérifier que son numéro OR est enregistré. Pour un camion sans dossier pointable, créer d'abord une urgence avec son numéro OR depuis le planning.
3. Vérifier le modèle, la configuration et, si nécessaire, choisir explicitement la gamme MAN. Le préfixe VIN `WMA` ne suffit pas à déterminer la gamme.
4. Dans le panneau **Calcul de durée**, sélectionner le dossier et éventuellement les opérations proposées. La recommandation additionne leurs durées, les majorations attelé applicables et la dérive médiane, arrondie à la minute et limitée à une minute minimum. La dérive est calculée sur les passages clos des 30 derniers jours par gamme identifiable dans le modèle actuel, à partir de trois dossiers distincts au minimum : les écarts des passages d'un même dossier sont additionnés avant de calculer la médiane. Les anciens pointages sans dossier sont exclus. Sinon seule la durée du référentiel est proposée. Les opérations n'étant pas historisées, aucun calcul de dérive par opération n'est possible.
5. Cliquer au besoin sur **Appliquer à la saisie**, puis vérifier ou ajuster la durée sur le dossier. La proposition ne devient officielle qu'après validation humaine de l'entrée en zone.
6. Choisir une zone disponible et valider l'entrée. L'occupation est contrôlée au moment de la validation.

Pour un camion déjà en zone, utiliser **Réviser estimation** avec un motif, **Déplacer** vers une zone disponible, ou **Pointer sortie** à la fin du passage. La sortie, y compris lors d'un déplacement, et les corrections responsables demandent un motif et sont tracées.

### Surveiller et piloter

- Dans le planning, consulter les alertes de dépassement et les suites d'intervention. Une suite **À planifier** n'est pas une réservation de ressources.
- Dans **Cockpit Directeur** (`/sav/directeur`), suivre les véhicules en zone, les dépassements et les pointages à vérifier.
- Dans **Historique** (`/atelier/historique`), filtrer les dossiers et cliquer sur un numéro de ticket pour ouvrir sa fiche et son état.
- Dans **Enquêtes** (`/atelier/enquetes`), consulter les résultats transmis par les clients.
- Depuis une fiche éligible, ouvrir et imprimer le **bon de sortie**, réservé à l'atelier.

## 6. Directeur SAV

**Intérêt :** superviser l'activité, contrôler les écarts et régulariser les situations nécessitant une intervention responsable.

- Utiliser le planning et les fiches pour suivre les dossiers, les affectations et les urgences.
- Consulter le pointage ; effectuer les sorties et les régularisations justifiées avec un motif.
- Consulter le cockpit directeur pour identifier les dépassements et les pointages à vérifier.
- Dans le panneau de droite du cockpit, consulter les écarts et la file de régularisation. Une correction exige un motif et reste tracée ; le marquage automatique « À vérifier » est conservé.
- Utiliser les paramètres, l'historique et les résultats des enquêtes selon les besoins.
- Ouvrir **Pilotage DG** (`/sav/dg`) pour comparer les temps prévus, estimés et réels et exporter les indicateurs.

L'entrée en zone ainsi que la saisie et la révision de l'estimation restent réservées au chef d'atelier.

## 7. Directeur général

**Intérêt :** disposer d'une vue d'ensemble de la performance et de la qualité de service, sans modifier les données opérationnelles.

1. Ouvrir **Pilotage DG** (`/sav/dg`).
2. Choisir la période et, si nécessaire, le type d'emplacement.
3. Comparer les temps prévus, estimés et réels, le respect des estimations, l'attente moyenne et l'occupation.
4. Utiliser **Export CSV** ou **Export PDF** ; pour ce dernier, choisir l'enregistrement en PDF dans la fenêtre d'impression du navigateur.
5. Consulter en lecture seule le planning, les dossiers de l'historique, le pointage, le cockpit directeur et les résultats des enquêtes.

Le panneau de synthèse présente la dérive médiane par gamme sur les 30 derniers jours, avec au moins trois dossiers distincts ; sinon il indique **Données insuffisantes**. Les reports affichés correspondent à l'état actuel, indépendamment de la période choisie. L'occupation par type rapporte les durées occupées des zones actuellement actives à leur temps total sur la période, sur une base de 24 heures par jour.

Le directeur général ne crée ni ne modifie les dossiers, les pointages ou la configuration.

## 8. Technicien / mécanicien

**Intérêt :** bénéficier d'une affectation tenant compte de sa disponibilité et des travaux prévus.

Le technicien reçoit ses consignes de l'atelier. Il ne dispose pas de compte applicatif ; le chef d'atelier ou le directeur SAV gère sa fiche et ses absences dans **Paramètres > Équipe technique**. Le pointage des zones est réalisé par les utilisateurs habilités.

## 9. Questions fréquentes

### Aucun créneau n'est proposé

Essayer une autre date, vérifier la configuration solo ou attelé et contacter l'atelier si nécessaire. Le dimanche est fermé et les ressources doivent être disponibles.

### Une zone est indisponible

Vérifier son occupation, son état actif, les réservations et sa compatibilité avec un ensemble attelé. Ne pas contourner les contrôles d'occupation.

### Un pointage apparaît « À vérifier »

Il a dépassé le seuil configuré. Un chef d'atelier ou directeur SAV doit examiner la situation et, si nécessaire, la régulariser avec un motif.

### La configuration est introuvable

Seuls le chef d'atelier et le directeur SAV peuvent ouvrir les paramètres. Les emplacements se trouvent dans **Paramètres > Fosses et emplacements au sol**.

### L'enquête ou le bon de sortie est inaccessible

L'enquête client est disponible lorsque le véhicule est prêt au retrait ou le dossier clôturé ; elle nécessite le lien client et n'est pas ouverte à une session atelier connectée. Le bon de sortie nécessite une connexion atelier.

### La production n'affiche pas une modification récente

Vérifier auprès du responsable technique que les changements ont été publiés et que le dernier déploiement est terminé, puis actualiser la page.
