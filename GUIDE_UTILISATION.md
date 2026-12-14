# Guide d'utilisation TruckSlot SAV MAN

Ce guide décrit l'utilisation de l'application selon le profil de l'utilisateur.

## 1. Accès à l'application

### Utilisateur client

Le client n'a pas besoin de compte.

- Réserver un rendez-vous : ouvrir `/reservation`
- Suivre un dossier : ouvrir `/suivi`
- Ouvrir directement un dossier confirmé : utiliser le lien sécurisé `/rdv/[jeton]` reçu par notification

Le portail client ne demande pas de connexion. Sa barre de navigation commune affiche **Réserver un RDV**, **Suivre mon dossier** et le badge **Espace Client**. Le lien correspondant à la page en cours est mis en évidence.

### Utilisateur atelier

Les comptes atelier sont accessibles depuis `/atelier/login`.

- Saisir l'adresse e-mail et le mot de passe fournis par l'administrateur.
- Cliquer sur **Se connecter**.
- Après connexion, l'utilisateur est redirigé vers le planning atelier.
- Pour quitter l'application, utiliser **Déconnexion**.

Une session reste active jusqu'à huit heures ou jusqu'à la déconnexion.

## 2. Guide du client

### 2.1 Réserver un rendez-vous

#### Étape 1 : identifier le véhicule

1. Saisir l'immatriculation du camion.
2. Attendre la fin automatique de la recherche.
3. Si le véhicule est connu, vérifier les données pré-remplies :
   - marque et modèle ;
   - VIN ;
   - kilométrage ;
   - société ;
   - prise en charge MAN ;
   Les coordonnées personnelles du gestionnaire et du chauffeur restent protégées. Pour réserver un véhicule déjà enregistré, saisir l'adresse e-mail du contact enregistrée, demander le code à usage unique envoyé à cette adresse, puis le confirmer. Le code expire au bout de 10 minutes ; le lien sécurisé de suivi est alors disponible avec la confirmation.
4. Si le véhicule est inconnu, renseigner au minimum :
   - société ;
   - marque ;
   - modèle ;
   - e-mail de contact ;
   - téléphone de contact.

Cliquer sur **Suivant**.

#### Étape 2 : préciser le besoin

1. Choisir le type d'intervention :
   - diagnostic ;
   - révision ;
   - panne mécanique ;
   - urgence.
2. Vérifier ou saisir le kilométrage actuel.
3. Choisir la configuration d'arrivée :
   - tracteur seul ;
   - ensemble attelé avec remorque.
4. Décrire le problème ou les travaux demandés.
5. Ajouter éventuellement une photo au format image, limitée à 2 Mo.
6. Cliquer sur **Voir les créneaux disponibles**.

#### Étape 3 : choisir un créneau

1. Sélectionner une date.
2. Le dimanche est fermé et doit être évité.
3. Choisir un créneau proposé avec sa travée et son technicien.
4. Cliquer sur **Confirmer le rendez-vous**.

Après confirmation, conserver :

- le numéro de ticket, au format `MAN-AAAA-####` ;
- le lien sécurisé affiché pour un nouveau véhicule ; pour un véhicule déjà enregistré, le lien est réservé aux contacts existants et n'est pas communiqué à la personne qui réserve ;
- la date, l'heure et la description du rendez-vous.

### 2.2 Suivre un dossier

Depuis `/suivi` :

1. Saisir le numéro de ticket.
2. Saisir le jeton sécurisé contenu dans le lien reçu.
3. Cliquer sur **Ouvrir mon suivi**.

La page affiche le véhicule, les contacts, le créneau, la prise en charge, l'intervention, le technicien affecté et la progression :

`Confirmé > Arrivé > En cours > Prêt au retrait > Clôturé`

Le dossier peut également être ouvert directement via son lien sécurisé.

### 2.3 Modifier ou annuler

Depuis la page sécurisée du dossier :

- **Modifier** : choisir une autre date, sélectionner un nouveau créneau, puis valider.
- **Annuler** : confirmer l'annulation dans la boîte de dialogue.

Ces actions sont disponibles uniquement :

- lorsque le dossier est au statut **Confirmé** ;
- avant l'heure de début du rendez-vous.

Le nouveau créneau doit respecter le délai minimum de deux heures.

### 2.4 Donner son avis

L'enquête de satisfaction peut être ouverte après le passage du dossier au statut **Prêt au retrait** ou **Clôturé**.

1. Répondre aux questions proposées.
2. Ajouter un commentaire libre si nécessaire.
3. Valider l'enquête.

Une seule réponse peut être enregistrée par dossier.

## 3. Guide du réceptionnaire

Après connexion sur `/atelier/login`, le réceptionnaire voit dans la navbar **TruckSlot SAV MAN**, **Planning RDV**, son nom, le badge **Réceptionnaire** et le bouton **Déconnexion**. Sa session dure au maximum huit heures. Le planning est accessible sur `/sav/rdv`. Il ne peut pas ouvrir les vues Pointage, Cockpit Directeur, Enquêtes, Historique ou Paramètres.

### Consulter le planning

Depuis **Planning RDV** (`/sav/rdv`) :

1. Choisir une date ou utiliser **Aujourd'hui**.
2. Utiliser **Actualiser** pour recharger les données.
3. Filtrer par véhicule solo ou attelé, urgence, prise en charge ou statut.

Les cinq indicateurs affichés sont les rendez-vous du jour, les arrivées attendues, les dossiers en cours, les prêts au retrait et les urgences.

### Ouvrir un dossier

Cliquer sur un rendez-vous dans la timeline ou la liste.

La fiche contient :

- numéro de ticket ;
- immatriculation, VIN, kilométrage et configuration ;
- société, ICE et prise en charge ;
- gestionnaire et chauffeur ;
- intervention et description ;
- photo éventuelle ;
- bon de commande ;
- technicien affecté.

Le bouton **Copier le VIN** permet de copier rapidement le numéro d'identification.

### Affecter un technicien

Dans la fiche du dossier, ouvrir la liste **Technicien affecté**.

- Les techniciens indisponibles ou déjà affectés sur le créneau ne sont pas proposés.
- Choisir un technicien disponible.
- L'affectation est vérifiée par le serveur pour tout le créneau et enregistrée immédiatement.

Les techniciens sont des ressources atelier. Ils n'ont pas de compte utilisateur.

### Faire avancer un dossier

Dans l'ordre normal :

1. **Confirmé** : cliquer sur **Marquer arrivé** à l'arrivée du véhicule.
2. **Arrivé** : cliquer sur **Démarrer l'intervention**.
3. **En cours** : cliquer sur **Camion prêt · notifier client**.
4. **Prêt au retrait** : vérifier les informations puis cliquer sur **Clôturer le dossier**.

Le passage à **Prêt au retrait** déclenche la notification prévue au gestionnaire et au chauffeur.

Les dossiers peuvent aussi être annulés depuis la fiche, à condition qu'ils ne soient pas déjà clôturés.

### Consulter l'historique

La page Historique (`/atelier/historique`) est réservée aux rôles de management et n'est pas accessible au réceptionnaire.

- Filtrer les rendez-vous selon les critères disponibles.
- Consulter les détails du dossier.
- Exporter la liste au format CSV lorsqu'une exportation est disponible.

## 4. Guide du chef d'atelier

Le chef d'atelier dispose des mêmes droits que le réceptionnaire, plus les fonctions de pilotage suivantes :

- consulter les enquêtes de satisfaction ;
- utiliser le pointage et le Cockpit Directeur ;
- consulter l'historique des rendez-vous et exporter les résultats en CSV ;
- accéder aux paramètres atelier ;
- gérer les travées ;
- gérer les techniciens et leurs absences ;
- consulter les informations générales de l'atelier.

La même navbar est affichée sur les pages SAV, Historique, Enquêtes et Paramètres. Elle présente **Planning RDV**, **Pointage**, **Cockpit Directeur**, **Historique**, **Enquêtes** et **Paramètres**, avec le nom, le rôle et le bouton **Déconnexion**.

### Superviser l'atelier

- **Pointage** (`/sav/pointage`) : saisir les entrées et sorties de zone, réviser les estimations avec un motif et régulariser les pointages. Les régularisations sont conservées dans le journal d'audit.
- **Cockpit Directeur** (`/sav/directeur`) : suivre les pointages actifs, dépassements, risques de restitution et pointages à vérifier ; utiliser le bloc de régularisation pour corriger une session avec un motif.
- **Enquêtes** (`/atelier/enquetes`) : consulter les retours, filtrer les résultats et les exporter.

### Gérer les travées

Depuis `/atelier/parametres`, section **Travées** :

1. Ajouter une travée en saisissant son nom.
2. Cocher **Accepte les ensembles attelés** si la travée peut accueillir une remorque.
3. Cocher **Active** pour la rendre disponible.
4. Modifier les champs d'une travée existante puis cliquer sur **Enregistrer**.

Une travée inactive n'est pas proposée dans les nouveaux créneaux.

### Gérer les techniciens

Depuis `/atelier/parametres`, section **Équipe technique** :

1. Ajouter un technicien avec son nom et sa spécialité.
2. Cocher **Actif** pour le rendre affectable.
3. Modifier son nom ou sa spécialité puis enregistrer.
4. Ajouter une indisponibilité avec une date de début, une date de fin et un motif.
5. Supprimer une indisponibilité devenue inutile.

Pendant une absence, le technicien n'est pas proposé pour les créneaux ni pour les affectations qui se chevauchent.

### Consulter les enquêtes

Depuis `/atelier/enquetes` :

- consulter les retours clients ;
- utiliser les filtres disponibles ;
- exporter les données selon les options proposées.

## 5. Guide du directeur SAV

Le directeur SAV dispose exactement des mêmes fonctionnalités que le chef d'atelier :

- planning atelier ;
- gestion des statuts ;
- affectation des techniciens ;
- accès aux urgences ;
- historique ;
- paramètres atelier ;
- gestion des travées ;
- gestion des techniciens ;
- absences ;
- enquêtes de satisfaction.

Les comptes directeur SAV et chef d'atelier ne doivent être créés ou supprimés que par l'administrateur technique de l'application.

### Profil Directeur général

Après connexion, le Directeur général dispose d'une navbar avec **Planning RDV**, **Pointage**, **Cockpit Directeur**, **Pilotage DG** et **Enquêtes**, ainsi que son nom, son badge de rôle et **Déconnexion**. Il peut aussi consulter l'Historique. Les paramètres atelier ne lui sont pas accessibles.

- **Pilotage DG** (`/sav/dg`) : comparer les temps prévus, estimés et réels, consulter le respect des estimations, l'attente moyenne et l'occupation. Filtrer par période et type de zone, exporter en CSV ou imprimer en PDF.
- **Planning RDV** (`/sav/rdv`) et **Historique** (`/atelier/historique`) : consulter les rendez-vous, les dossiers et les affectations. Les actions de changement de statut, d'affectation et de création d'urgence ne sont pas proposées.
- **Pointage** (`/sav/pointage`) : consulter l'occupation des zones, les sessions en cours et leurs durées ; aucune saisie, révision, sortie ou régularisation n'est autorisée.
- **Cockpit Directeur** (`/sav/directeur`) : suivre les alertes, dépassements et risques de restitution en lecture seule.
- **Enquêtes** (`/atelier/enquetes`) : consulter et filtrer les avis clients.

## 6. Fiche ressource technicien / mécanicien

Le technicien est une ressource planifiée, pas un compte utilisateur atelier. Il n'a pas de connexion ni de pointage à réaliser lui-même : le pointage est saisi par le Chef d'atelier.

Depuis **Paramètres > Équipe technique** (`/atelier/parametres`) :

1. Ajouter ou modifier son nom, sa spécialité et son statut actif/inactif.
2. Déclarer une indisponibilité ou une formation avec ses dates et un motif.
3. Retirer une indisponibilité lorsqu'elle n'est plus applicable.

Les indisponibilités et les rendez-vous déjà affectés sont pris en compte lors du calcul des créneaux et de l'affectation d'un technicien à un dossier.

## 7. Matrice des droits

| Fonction | Client | Technicien / ressource | Réceptionnaire | Chef d'atelier | Directeur SAV | Directeur général |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Réserver un rendez-vous | Oui | Non | Oui | Oui | Oui | Non |
| Suivre son dossier sécurisé | Oui | Non | Oui | Oui | Oui | Non |
| Modifier son dossier par lien sécurisé | Oui | Non | Non | Non | Non | Non |
| Annuler un dossier depuis son espace autorisé | Oui | Non | Oui | Oui | Oui | Non |
| Répondre à l'enquête | Oui | Non | Non | Non | Non | Non |
| Se connecter à l'espace atelier | Non | Non | Oui | Oui | Oui | Oui |
| Utiliser le pointage atelier | Non | Non | Non | Oui | Oui | Consultation |
| Réviser une estimation avec motif | Non | Non | Non | Oui | Oui | Non |
| Consulter le planning | Non | Non | Oui | Oui | Oui | Oui |
| Modifier les statuts | Non | Non | Oui | Oui | Oui | Non |
| Affecter un technicien | Non | Non | Oui | Oui | Oui | Non |
| Consulter l'historique | Non | Non | Oui | Oui | Oui | Oui |
| Gérer les urgences | Non | Non | Oui | Oui | Oui | Non |
| Gérer les travées | Non | Non | Non | Oui | Oui | Non |
| Gérer les techniciens | Non | Non | Non | Oui | Oui | Non |
| Gérer les absences | Non | Non | Non | Oui | Oui | Non |
| Consulter les enquêtes | Non | Non | Non | Oui | Oui | Oui |
| Configurer les paramètres atelier | Non | Non | Non | Oui | Oui | Non |
| Accéder au cockpit Directeur | Non | Non | Non | Oui | Oui | Lecture seule |
| Consulter le Pilotage DG et exporter les indicateurs | Non | Non | Non | Non | Oui | Oui |

## 8. Problèmes fréquents

### Aucun créneau disponible

- Essayer une autre date.
- Ne pas choisir le dimanche.
- Vérifier que le véhicule est configuré en SOLO ou ATTELE.
- Vérifier qu'une travée compatible est active.
- Laisser passer le délai minimum de deux heures pour une réservation immédiate.

### Véhicule non reconnu

Vérifier l'immatriculation et compléter les informations manuelles demandées.

### Impossible de modifier ou annuler

Le dossier doit être au statut **Confirmé** et l'heure de début ne doit pas être dépassée.

### Reçu perdu

Utiliser `/suivi` avec le numéro de ticket et le jeton sécurisé reçu lors de la confirmation.

### Accès atelier refusé

- Vérifier que le compte est actif.
- Vérifier l'adresse e-mail et le mot de passe.
- Demander au responsable technique de vérifier le rôle du compte.

Un technicien/mécanicien ajouté dans **Paramètres > Équipe technique** est une ressource de planning et ne nécessite pas de compte atelier. Le pointage des zones est effectué par le Chef d'atelier et les responsables SAV autorisés.
