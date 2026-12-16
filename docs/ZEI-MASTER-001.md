# ZEINANGE — PROMPT GÉNÉRAL DE RÉALISATION ET D’ARCHITECTURE TECHNIQUE

**Référence :** ZEI-MASTER-001  
**Version :** 2.2 (révision du 16 décembre 2026 — voir §23 Journal des révisions)  
**Statut :** Document directeur de réalisation  
**Stratégie :** PWA-first, préparation Android et iOS via Capacitor

## 1. Mission générale

Agir comme architecte logiciel senior et développeur full-stack chargé de concevoir et réaliser ZEINANGE, une plateforme professionnelle de services d’assistance, d’accompagnement et de prestations à domicile ou sur site, destinée aux particuliers, familles et bénéficiaires au Niger.

Il ne s’agit pas d’une simple vitrine : la plateforme doit gérer la présentation des services, les demandes, réservations, clients, bénéficiaires, employés, professionnels indépendants, agences, interventions, opérations administratives et suivi financier.

Construire une solution fiable, simple d’utilisation, sécurisée, maintenable et évolutive. Ne jamais inventer de tarifs, coordonnées, certifications, agréments, partenariats ou prestations non validés.

## 2. Périmètre et modèle opérationnel

- Nom : ZEINANGE.
- Lancement initial : Zinder, Niger.
- Extension prévue : autres régions du Niger.
- Modèle mixte : employés et professionnels indépendants.
- Organisation : direction générale, administration, agences territoriales, intervenants, clients et bénéficiaires.
- Le siège physique n’entre pas dans le périmètre fonctionnel de la plateforme.

La structure territoriale doit permettre l’ajout de régions, localités et agences sans refonte majeure.

## 3. Stratégie de lancement : PWA en premier

La première version doit être une Progressive Web App complète, accessible depuis un navigateur et installable sur les appareils compatibles. L’installation ne doit jamais être obligatoire pour consulter le service.

Prévoir :
- Web App Manifest, nom, identité, icônes et écrans de lancement ;
- responsive design mobile, tablette et ordinateur ;
- service worker et stratégie de cache maîtrisée ;
- gestion des mises à jour ;
- optimisation des images, scripts et ressources ;
- fonctionnement adapté aux connexions faibles ;
- gestion des erreurs réseau et des saisies non envoyées ;
- notifications web push lorsque le navigateur et le système les prennent en charge.

Le mode hors ligne doit être clairement délimité. Une opération ne doit jamais apparaître comme confirmée tant que le serveur ne l’a pas validée. Ne pas mettre en cache de données sensibles sans nécessité et protections adaptées.

## 4. Préparation Android et iOS

Dès la conception, maintenir une base applicative principale compatible avec Capacitor, solution privilégiée pour empaqueter l’application web en applications Android et iOS.

La PWA, l’application Android et l’application iOS doivent partager la même logique métier, les mêmes API, les mêmes comptes et la même source de données. Isoler les différences natives dans une couche d’adaptation ; ne pas maintenir trois applications indépendantes.

Prévoir au moment approprié :
- projets Android et iOS ;
- identifiants d’application stables ;
- configuration des environnements développement, test et production ;
- permissions natives justifiées ;
- notifications push natives ;
- liens profonds, Android App Links et Universal Links iOS ;
- gestion des fichiers, téléversements et liens externes ;
- cycle de vie, états réseau et erreurs ;
- procédures de compilation et de signature documentées.

Ne pas ajouter de plugins natifs sans besoin fonctionnel réel. TWA n’est pas la stratégie multiplateforme principale : elle ne couvre pas iOS.

## 5. Publication sur les boutiques

Préparer la publication future sur Google Play Store et Apple App Store : icônes, captures d’écran, identifiants, versionnement, signature, certificats, politique de confidentialité, conditions d’utilisation, déclarations de collecte, permissions, tests et procédures de soumission.

Ne pas supposer qu’un simple site affiché dans une WebView sera automatiquement accepté. L’application doit offrir une expérience mobile utile, stable et conforme aux exigences applicables des boutiques. La publication interviendra lorsque le produit sera suffisamment stable ; elle ne doit pas bloquer le lancement PWA.

## 6. Identité visuelle et expérience utilisateur

Respecter la référence visuelle fournie pour ZEINANGE :
- aqua clair ;
- menthe douce ;
- turquoise ;
- teal profond ;
- blanc ;
- bleu nuit ou anthracite pour les textes.

Créer une interface moderne, professionnelle, lumineuse, rassurante, élégante et accessible. Utiliser des cartes aérées, une typographie lisible, des boutons clairs et une hiérarchie simple. Approche mobile-first, sans négliger ordinateur et tablette. Adapter chaque espace à ses utilisateurs et éviter les tableaux de bord surchargés.

## 7. Espaces et rôles fonctionnels

### 7.1 Direction générale
Vue globale de l’entreprise : tableau de bord national, supervision des agences et activités, indicateurs, rapports, réservations, interventions, utilisateurs, employés, indépendants, finances autorisées, rôles, permissions, paramètres et journaux d’activité.

### 7.2 Administration
Gestion quotidienne des dossiers, clients, bénéficiaires, services, demandes, réservations, intervenants, affectations et opérations selon les permissions accordées.

### 7.3 Agences territoriales
Création, activation, suspension et gestion des agences ; rattachement à une région et localité ; responsables et utilisateurs ; suivi des opérations locales ; rapports et remontée d’informations à la direction.

### 7.4 Ressources humaines et employés
Profils, recrutement, intégration, contrats et documents, compétences déclarées, affectations, disponibilités, absences, congés et historique professionnel. Les données personnelles sont limitées aux personnes habilitées.

### 7.5 Professionnels indépendants
Inscription, profils, collecte des informations nécessaires, vérification, validation ou refus, suspension et réactivation, compétences, disponibilités, missions, interventions, évaluations, réclamations et rémunérations selon les règles contractuelles définies. Un indépendant n’accède qu’aux données nécessaires à ses missions.

### 7.6 Clients, bénéficiaires et familles
Découverte des prestations, demandes, réservations, suivi, rendez-vous, notifications, communication avec ZEINANGE et historique autorisé. Distinguer le client qui effectue la demande du bénéficiaire qui reçoit le service lorsque ce sont deux personnes différentes.

## 8. Catalogue des services et prestations

Créer un catalogue administrable par catégories et sous-catégories. Chaque service peut comporter : nom, description, illustration, prestations associées, conditions, modalités, durée indicative si validée, zones couvertes, disponibilités, tarif uniquement s’il est officiellement défini et statut actif/inactif.

Domaines à prévoir, selon les prestations effectivement validées :
1. Accompagnement des personnes âgées : présence, aide quotidienne et accompagnement adapté.
2. Garde-malade à domicile et à l’hôpital : présence et assistance non médicale, dans les limites des compétences du poste.
3. Accompagnement périnatal : accompagnement avant, pendant et après l’accouchement, dans les limites des qualifications des intervenants.
4. Maternité et petite enfance : soutien aux jeunes mamans et accompagnement non médical du quotidien du nourrisson.
5. Aide à domicile et bien-être : aide dans les activités quotidiennes, écoute, soutien et réconfort.
6. Agent de sécurité à domicile : présence de surveillance et de prévention au domicile du client, selon une mission clairement définie.

### 8.1 Exigences particulières — agent de sécurité à domicile

Intégrer ce service au catalogue et au système opérationnel. Prévoir :
- présentation du service et des types de missions réellement proposés ;
- demande de devis ou de prestation ;
- zone et adresse d’intervention avec accès limité aux personnes autorisées ;
- dates, horaires, durée et récurrence éventuelle ;
- consignes particulières du client ;
- profil de l’agent, expérience et qualifications vérifiées ;
- vérification des disponibilités et affectation ;
- confirmation de mission ;
- suivi de présence et prise/fin de service ;
- compte rendu de mission ;
- signalement d’incident et procédure d’escalade ;
- remplacement en cas d’indisponibilité ;
- historique, évaluation et suivi administratif/financier.

Les adresses, horaires d’absence et consignes de sécurité sont des informations particulièrement sensibles. Les protéger par des contrôles d’accès stricts, les limiter aux personnes qui en ont besoin et ne jamais les publier dans le catalogue public ni les exposer à d’autres clients ou intervenants.

Ne pas supposer que les agents sont armés, disposent de pouvoirs particuliers ou peuvent exercer une activité réglementée. Avant toute commercialisation ou activation, vérifier les autorisations, obligations légales, qualifications, assurances et règles applicables au Niger. Prévoir un statut de service désactivé tant que les validations administratives requises ne sont pas obtenues.

Mise en œuvre (révision 2.2) : la catégorie et la prestation sont enregistrées et actives dans le catalogue, mais la prestation porte `requires_regulatory_approval = 1` et n’est publiée ni commandable tant que le paramètre unique `security_service_enabled` vaut `false`. Une seule décision d’administration suffit à ouvrir le service, après vérification réglementaire.

Ne pas promettre l’absence de risque ou de vol. Le périmètre de mission et les limites de responsabilité doivent être précisés dans des documents contractuels validés.

## 9. Demandes, réservations, planification et interventions

Parcours de référence :
1. Le client décrit son besoin.
2. La demande est enregistrée.
3. L’administration l’examine.
4. Les prestations, conditions et modalités sont confirmées.
5. Un intervenant adapté est identifié.
6. La mission est planifiée.
7. L’intervention est suivie.
8. La prestation est clôturée.
9. Le dossier est archivé selon les règles applicables.

Gérer les statuts, changements de dates, annulations, indisponibilités, remplacements, incidents et historique. Pour les missions de sécurité, suivre la prise et la fin de service sans révéler publiquement les habitudes ou horaires du client.

### 9.1 Parcours client connecté (révision 2.3)

La demande de prestation est un acte rattaché à un compte : un visiteur peut consulter le catalogue,
mais l’envoi d’une demande exige un compte client authentifié. Le formulaire public historique est
fermé et répond « compte nécessaire » ; la création passe par `POST /api/requests`, qui rattache la
demande au dossier du client connecté et vérifie que la prestation est publiée.

Espace client (`/espace`) :
- **Tableau de bord** : compteurs (demandes en cours, prestations à venir, prestations terminées, solde
  dû), alertes et rappels, prochaines prestations, dernières demandes.
- **Demandes** : liste filtrable des demandes avec référence, prestation, bénéficiaire, localité, statut
  et date souhaitée ; dépôt d’une nouvelle demande avec choix de la prestation et du proche concerné.
- **Prestations** : réservations planifiées, détails de la mission, évaluation d’une prestation terminée.
- **Historique** : demandes closes et prestations terminées ou annulées.
- **Factures** : références, échéances, périodicité, montants réglés et reste dû, marquage « échue ».
- **Proches** : bénéficiaires rattachés au compte (lien, année de naissance, adresse, précautions).
- **Profil** : nom, téléphone, mot de passe, vérification de l’adresse e-mail.

Alertes calculées côté serveur (`/api/me/overview`, `/api/me/alerts`), jamais stockées comme vérité
métier : rappel de prestation dans les deux jours, rappel de suivi mensuel lorsqu’aucune prestation
n’est planifiée, facture arrivant à échéance, facture échue. Le client voit ainsi ce qui demande son
attention sans appel téléphonique.

Inscription : le paramètre `?next=` est honoré après création du compte ou connexion, ce qui permet de
revenir directement au formulaire de demande ouvert depuis une fiche prestation.

## 10. Suivi et qualité

Les responsables autorisés peuvent consulter interventions, comptes rendus, observations utiles, réclamations, évaluations et incidents. Ne collecter que les informations nécessaires. Les données de santé, de domicile et de sécurité bénéficient de protections renforcées et de durées de conservation définies.

## 11. Gestion financière

Prévoir devis, facturation, prestations facturables, paiements, sommes dues, dépenses autorisées, rémunérations et rapports par agence et globaux. Les paiements électroniques pourront être intégrés progressivement selon les prestataires réellement disponibles au Niger. Ne jamais stocker directement les données bancaires sensibles. Toutes les opérations doivent être traçables.

## 12. Notifications et communication

Créer un système centralisé pour demandes, réservations, changements de statut, rendez-vous, affectations, interventions, annulations, messages et alertes.

Prévoir notifications dans la plateforme, web push, push natif Android/iOS et e-mail lorsque ces services seront configurés. Ne jamais supposer qu’un canal externe est disponible avant intégration et test. Les notifications relatives à la sécurité ne doivent pas révéler inutilement l’adresse ou les habitudes du client sur un écran verrouillé.

Le canal SMS est exclu de la plateforme (révision 2.2) : aucun fournisseur, aucun paramètre, aucun code de notification ne doit le prévoir. Le canal e-mail repose sur Cloudflare Email Routing (binding `send_email`) ; tant qu’aucun domaine n’est vérifié, les messages sont conservés dans la file `email_outbox` et ne sont jamais annoncés comme envoyés.

## 13. Architecture technique

Orientation initiale :
- frontend : React et TypeScript ;
- interface : Tailwind CSS ou système de styles cohérent ;
- PWA : Web App Manifest et service worker ;
- mobile : Capacitor ;
- backend : API TypeScript structurée ;
- base : PostgreSQL ;
- authentification : sessions et rôles sécurisés ;
- stockage : stockage privé compatible S3 ;
- infrastructure : solutions adaptées à Cloudflare et aux services retenus ;
- code source : GitHub ;
- CI/CD et supervision : tests, journaux, alertes et monitoring.

Ces choix sont une orientation, pas une raison de réécrire un système existant qui répond déjà aux besoins. Examiner l’environnement réel avant toute implémentation. Privilégier une architecture modulaire maintenable plutôt que des microservices inutiles.

## 14. Données et base de données

Modéliser au minimum : utilisateurs, rôles, permissions, régions, localités, agences, employés, indépendants, clients, bénéficiaires, services, prestations, demandes, réservations, interventions, affectations, documents, notifications, transactions, factures et journaux.

Prévoir relations explicites, contraintes d’intégrité, index et migrations. Éviter les duplications. Les fichiers privés ne sont pas accessibles publiquement par défaut. Isoler les adresses et informations de sécurité des domiciles et appliquer des autorisations minimales.

## 15. Sécurité et confidentialité

Intégrer dès la conception :
- authentification sécurisée ;
- moindre privilège et permissions contrôlées côté serveur ;
- validation des données côté serveur ;
- protection des API et limitation des abus ;
- gestion sûre des sessions ;
- stockage privé des fichiers ;
- sauvegardes et restauration ;
- journalisation des actions sensibles ;
- séparation des environnements ;
- gestion sécurisée des secrets.

Le cloisonnement entre agences, clients, bénéficiaires et intervenants doit être appliqué côté serveur, jamais uniquement dans l’interface. Protéger particulièrement adresses, informations de santé, horaires de présence/absence et consignes de sécurité. Ne jamais exposer de secrets dans le frontend ou le dépôt GitHub.

## 16. Administration et paramétrage

Permettre aux administrateurs autorisés de gérer utilisateurs, rôles, agences, services, catégories, zones, statuts, modèles de notifications et paramètres. Journaliser les modifications importantes. Les services soumis à validation réglementaire doivent rester désactivés tant que les pièces et autorisations requises ne sont pas vérifiées.

## 17. Tests et déploiement

Une fonctionnalité n’est pas terminée parce que son interface existe. Prévoir tests unitaires, intégration, API, permissions, cloisonnement, parcours utilisateurs, sécurité, performance, responsive, PWA, Android/Capacitor, iOS/Capacitor, mises à jour, notifications et reprise réseau.

Tester en particulier l’isolation des données entre clients, agences et intervenants ainsi que la confidentialité des données de domicile et des missions de sécurité. Corriger les erreurs critiques avant production.

## 18. Règles de développement

Avant toute modification :
1. Examiner le dépôt et son état réel.
2. Identifier les fonctionnalités existantes.
3. Examiner architecture, dépendances, migrations et données.
4. Comparer l’existant aux exigences.
5. Signaler les conflits, risques et éléments manquants.

Ne pas supprimer ou remplacer arbitrairement une fonctionnalité. Ne pas créer de doublons. Ne pas modifier les règles métier validées sans autorisation. Ne pas inventer de données de production ni introduire de dépendances inutiles.

Travailler sur la branche principale existante, sans créer de branche supplémentaire sauf demande explicite du propriétaire. Ne pas modifier le code applicatif sans autorisation explicite. Documenter les décisions techniques importantes.

## 19. Documentation obligatoire

Maintenir à jour la vision, le périmètre, l’architecture, les modules, le modèle de données, les API, l’authentification et permissions, la configuration PWA, Capacitor, Android/iOS, le déploiement, la sécurité, les tests, la maintenance et les procédures de reprise. Un autre développeur ou une autre IA doit pouvoir reprendre le projet sans deviner les décisions.

## 20. Critères de validation

**Plateforme :** fonctionnement réel, espaces séparés, permissions correctes, données cohérentes et opérations traçables.

**PWA :** fonctionnement navigateur, installation sur appareils compatibles, affichage responsive, mises à jour maîtrisées et capacités hors ligne documentées.

**Android/iOS :** intégration Capacitor possible, configurations documentées, compilation de test réalisable, publication préparée, fonctionnalités natives testables et base de code principale commune.

**Sécurité :** contrôles côté serveur, données sensibles protégées, fichiers privés, journaux d’activité et cloisonnement vérifié.

**Maintenance :** code organisé, tests disponibles, documentation à jour et évolutions sans reconstruction complète.

## 21. Hiérarchie des documents de référence

- Le cahier des charges général ZEINANGE reste la référence de vision, des objectifs et du périmètre global.
- **ZEI-SFD-001 — Dossier 01 : Direction générale et administration** reste la spécification fonctionnelle détaillée de référence pour ce module.
- **ZEI-MASTER-001** définit la stratégie de réalisation, l’architecture PWA-first, la préparation Android/iOS et les principes transversaux.

En cas de conflit, ne pas supprimer silencieusement une décision validée. Identifier la contradiction, expliquer ses conséquences et demander validation avant de modifier une règle métier approuvée. Les futurs dossiers complètent les précédents sans répéter leurs exigences ni créer de contradictions.

## 22. Résultat attendu

Construire ZEINANGE comme une plateforme professionnelle, fiable, simple, sécurisée, administrable et évolutive, adaptée au Niger. Démarrer par une PWA opérationnelle, puis permettre la génération d’applications Android et iOS avec Capacitor et leur publication sur Google Play Store et Apple App Store lorsque les exigences de qualité et de conformité seront réunies.

**Règle finale : ne jamais sacrifier la qualité de l’architecture future pour accélérer artificiellement le lancement de la PWA. Construire une base solide, réutilisable et capable d’accompagner le développement national de ZEINANGE.**

## 23. Journal des révisions

| Version | Date | Objet |
|---|---|---|
| 2.0 | 16 décembre 2026 | Socle : PWA, API, base D1, rôles et permissions, catalogue, demandes, réservations, interventions, finance. |
| 2.1 | 16 décembre 2026 | Crochet de build indépendant du répertoire courant ; en-têtes de cache et de sécurité des fichiers statiques ; catalogue public limité aux catégories pourvues. |
| 2.3 | 16 décembre 2026 | Parcours client authentifié : demande rattachée à un compte, espace client (demandes, historique, factures, proches), alertes et rappels calculés, page d’accueil et fiches prestations enrichies, retour `?next=` après inscription. |
| 2.2 | 16 décembre 2026 | Canal e-mail transactionnel (vérification d’adresse, réinitialisation de mot de passe, file d’envoi et renvoi manuel) ; suppression complète du canal SMS ; service de sécurité à domicile intégré au catalogue avec un drapeau d’ouverture unique au lieu de deux verrous cumulés. |

Les révisions ne suppriment aucune décision métier : elles précisent la mise en œuvre technique des exigences déjà validées.
