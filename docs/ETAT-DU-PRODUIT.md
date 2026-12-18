# ZEINANGE — État du produit

Document de suivi pour audit indépendant. Chaque ligne indique ce qui est réellement opérationnel,
ce qui reste à faire, et ce qui attend une décision non technique.

## 1. Socle technique

| Élément | État | Preuve |
|---|---|---|
| Worker `zeinange` (API + PWA) | déployé | `npx wrangler deploy` → version `8452e3f1` (API Cloudflare : `workers/scripts/zeinange/deployments`) |
| Base D1 `zeinange-db` | schéma + données de référence appliqués | `wrangler d1 migrations apply --remote` |
| R2 `zeinange-documents` | bucket privé lié | reliquat `env.DOCUMENTS` confirmé au déploiement |
| Migrations | `0001_init.sql`, `0002_seed_reference.sql`, `0003_email_and_catalog_availability.sql`, `0004_client_space.sql`, `0005_security_service_open.sql` | rejouables, idempotentes par suivi wrangler |
| Tests automatisés | 58 tests Vitest (7 fichiers) | `npx vitest run` |
| Compilation avant déploiement | crochet `[build]` de `wrangler.toml` (`npm run build`) | vérifié sur clone propre, voir `docs/DEPLOYMENT.md` |
| Typecheck API / frontend | aucun diagnostic | `npx tsc --noEmit` |
| Build PWA | 468 Ko JS (125 Ko gzip), 47 Ko CSS | `npm run build` |
| E-mails transactionnels | file `email_outbox`, jetons hachés SHA-256, envoi via binding Cloudflare `send_email` | `test/email.test.ts` |

## 2. Parcours fonctionnels opérationnels

1. **Demande authentifiée** — le visiteur consulte le catalogue, puis crée un compte client (`?next=`
   honoré) ; la demande est déposée depuis `/demande` par le client connecté, rattachée à son dossier,
   avec référence `ZEI-DEM-…`. `POST /api/public/requests` est fermé (401 « compte nécessaire »).
2. **Instruction** — file de demandes filtrable, changement de statut, qualification du dossier client,
   création de devis multi-lignes avec total calculé côté serveur.
3. **Conversion** — devis accepté → réservation `ZEI-RES-…` avec date, durée et montant, notification au client.
4. **Affectation** — recherche des intervenants vérifiés disponibles sur le créneau (disponibilités,
   absences, charge), proposition d'affectation, acceptation ou déclinaison par l'intervenant.
5. **Intervention** — prise de service horodatée, fin de service, comptes rendus, incidents avec gravité,
   escalade et clôture, remplacement d'intervenant par une nouvelle affectation.
6. **Facturation** — facture brouillon → émise → paiements partiels → payée, synthèse facturé/encaissé/reste.
7. **Administration** — clients, proches, intervenants (vérification, suspension), agences, catalogue,
   utilisateurs et rôles, réclamations, journal d'audit, paramètres.
8. **Espace client** — tableau de bord (compteurs, alertes et rappels, prochaines prestations), demandes,
   historique, prestations, proches, factures, profil, évaluation d'une prestation terminée.
9. **PWA** — installable, manifeste, service worker versionné, page hors ligne, aucune mise en cache des
   réponses `/api`.

## 3. Service de sécurité à domicile (§8.1)

| Exigence | État |
|---|---|
| Présentation du service dans le catalogue | publiée : catégorie et prestation actives, visibles sur `/services` et `/services/agent-securite-domicile` |
| Demande et devis | ouverts : `POST /api/requests` accepte la prestation comme les autres (décision 2.3) |
| Accès restreint à l'adresse d'intervention | appliqué : adresse et consignes de sécurité uniquement pour les porteurs de `interventions.read` du périmètre et l'intervenant affecté |
| Dates, horaires, durée de mission | pris en charge par la réservation et l'intervention |
| Marqueur réglementaire | `requires_regulatory_approval = 1` conservé à titre **informatif** : badge interne « Qualifications encadrées » et encart public « Qualifications exigées ». Il ne filtre plus le catalogue et ne bloque aucune demande |
| Paramètre d'ouverture | **supprimé** (migration `0005`) : plus aucun réglage ne permet de masquer la prestation |

**Décision appliquée (révision 2.3)** : les formalités réglementaires, autorisations et assurances sont
traitées physiquement par ZEINANGE auprès des autorités compétentes. Elles ne bloquent ni la publication
du service ni la réception d'une demande ; aucune mission n'est exécutée avant leur vérification
opérationnelle, responsabilité qui reste hors plateforme.

## 4. Limites connues et travaux restants

| Sujet | État | Suite |
|---|---|---|
| Fond de l'accueil | faille lumineuse : masses de roche teal presque noires à droite et sur le bord gauche, colonne de brume et de lumière à gauche, strates de filaments ; écran de blanc derrière la colonne de texte pour tenir le contraste ; fondu avant « Nos services ». Dessiné en SVG (`web/public/illustrations/fond-canyon.svg`, 5,7 Ko), aucune photo | — |
| Carrousel de l'accueil | six scènes d'intérieur dessinées en SVG, une par prestation (`web/public/illustrations/services/*.svg`, 1200 × 840, 3 à 4 Ko) : fauteuil et canne, lit et lampe de chevet, fauteuil et cœur, berceau et mobile, plan de travail et balai, maison et bouclier. Fondu et léger zoom, avance toutes les 5,2 s, pause au survol, au focus et onglet masqué, flèches, pastilles, balayage tactile, flèches du clavier, automatisme coupé si `prefers-reduced-motion`. Composant `web/src/components/HeroCarousel.tsx` | — |
| Finitions de navigation | soulignement qui se déploie sous les liens de l'en-tête et du pied de page (survol et clavier), logo et bouton d'en-tête qui se soulèvent, chevron du lien « Tout le catalogue », entrées du menu mobile qui glissent | — |
| Animations de l'accueil | apparition en fondu montant, survol des tuiles (élévation, halo menthe, pastille inversée, chevron qui glisse), survol des étapes, reflet sur la bande d'appel ; tout se coupe avec `prefers-reduced-motion` | — |
| Champs mot de passe | composant `PasswordInput` : bascule afficher/masquer (œil) sur connexion, inscription, réinitialisation et changement de mot de passe (client et intervenant) | — |
| Envoi réel des e-mails | implémenté, **inactif** : aucun domaine ZEINANGE rattaché à Cloudflare Email, aucun binding `send_email`, `email_sender_address` vide. Vérifié en production le 16/12/2026 : le message de vérification est créé puis stocké `queued` | rattacher un domaine (ex. `zeinange.com`), activer Email Routing, ajouter `[[send_email]] name = "EMAIL"`, renseigner `email_sender_address`, puis renvoyer depuis `/admin/emails` |
| Canal SMS | **supprimé** : aucun fournisseur, aucun paramètre, aucun canal en base | aucune suite prévue (décision de la direction) |
| Paiement en ligne | désactivé (`online_payment_enabled=false`) ; encaissement saisi manuellement | choisir un prestataire (mobile money) et l'intégrer |
| Rattachement des demandes publiques à une agence | les demandes publiques sont créées sans agence ; visibles au périmètre national | définir la règle d'attribution (par localité) et l'appliquer |
| Pièces justificatives des intervenants | stockage et contrôle d'accès opérationnels, typologie non normalisée | arrêter la liste des pièces exigées |
| Double authentification | absente | prévoir TOTP pour les rôles d'administration |
| Applications Android/iOS | configuration Capacitor prête, plateformes non générées | `npm run cap:android` / `cap:ios`, signature et publication par l'exploitant |
| Notifications push | absentes | ajouter après publication des applications |
| Internationalisation | interface en français uniquement | prévoir l'arabe et le haoussa si retenu |
| Facturation électronique / mentions légales | mentions d'immatriculation non renseignées | à compléter par ZEINANGE |

## 5. Points d'attention pour l'audit

- Les tarifs ne sont pas inventés : aucune prestation publiée n'a de prix fixe ; la tarification passe par devis.
- Les agréments, certifications et partenariats ne sont mentionnés nulle part tant qu'ils ne sont pas établis.
- Les données de démonstration ne sont pas présentes en production : seule la base de référence
  (rôles, permissions, régions, localités, catalogue) a été insérée par les migrations.
- Le compte super administrateur n'est pas créé automatiquement : il requiert le secret `SETUP_TOKEN`.

## 6. E-mails transactionnels et comptes (lot du 16 décembre 2026)

| Fonction | État | Détail |
|---|---|---|
| Vérification d'adresse e-mail | opérationnelle | jeton à usage unique (48 h), stocké haché en SHA-256, lien `/verifier-email` |
| Réinitialisation de mot de passe | opérationnelle | jeton (1 h), réponse identique si le compte n'existe pas, sessions révoquées après changement |
| Renvoi de l'e-mail de vérification | opérationnel | encart dans les profils client et intervenant, limité à 3 demandes par heure |
| File d'envoi | opérationnelle | `/admin/emails` : statut `queued` / `sent` / `failed`, message d'erreur, renvoi manuel |
| Envoi sortant | **inactif** | dépend du binding `send_email` et de `email_sender_address` ; sans eux, le message reste en file et l'API l'annonce comme tel |
| Anti-abus | opérationnel | limitation de débit par IP et par compte sur chaque endpoint public |

## 7. Vérifications effectuées (16 décembre 2026)

Parcours exécuté dans l'interface, sur le Worker local servant le même build que la production :

| Étape | Résultat observé |
|---|---|
| Demande publique via `/api/public/requests` | référence `ZEI-DEM-2026-JB3UZA` créée, dossier client associé |
| Apparition immédiate dans `/admin/demandes` | oui, statut « Reçue », localité Zinder |
| Ouverture de l'instruction, création d'une ligne de devis | devis `ZEI-DEV-2026-4GXTSE`, total 25 000 XOF, statut brouillon |
| Passage du devis en accepté | statut « Acceptée », panneau de conversion affiché |
| Conversion en réservation | réservation `ZEI-RES-2026-3R739R`, statut « En attente », demande « Convertie en réservation » |
| Journal d'audit | `public_request.created`, `quote.created`, `quote.updated`, `request.converted` avec auteur, IP et métadonnées |

Contrôles complémentaires sur `https://zeinange.benwahab111.workers.dev` (version `0df5c92a`, puis
`5225ff50` pour le lot e-mails du 16 décembre 2026) :

| Contrôle | Résultat |
|---|---|
| `/api/health` | 200 `{"status":"ok","database":"ok","environment":"production"}` |
| `/api/public/catalog`, `/api/public/config` | 200 |
| `/` et `/services`, `/services/:slug`, `/demande`, `/connexion` | 200, contenu rendu par la PWA |
| `/catalogue` | redirection applicative vers `/services` |
| `HEAD /` | `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cache-Control: max-age=0, must-revalidate` |
| `HEAD /assets/index-*.js` | `Cache-Control: public, max-age=31536000, immutable` |
| `HEAD /sw.js` | `Cache-Control: no-cache` |
| `/api/unknown` | 404 JSON |
| `/api/admin/stats` sans session | 401 |
| `/api/auth/bootstrap` sans `X-Setup-Token` | 403 |

Base D1 de production (`zeinange-db`) vérifiée après déploiement : migrations `0001_init.sql` et
`0002_seed_reference.sql` enregistrées, 7 rôles, 6 prestations, 14 localités, 0 client, 0 demande —
aucune donnée supprimée, aucune réinitialisation. Les parcours fonctionnels ci-dessus ont été exécutés
sur la base D1 locale, pas sur la production.

Contrôles du lot e-mails (version `5225ff50`, migration `0003` appliquée sur `zeinange-db`) :

| Contrôle | Résultat observé |
|---|---|
| `POST /api/auth/password/forgot` avec une adresse inconnue | 200 `{"ok":true}`, aucun message créé (pas d'énumération de comptes) |
| `POST /api/auth/password/reset` avec un jeton invalide | 400 « Lien de réinitialisation invalide ou expiré. » |
| `POST /api/auth/email/verify/confirm` avec un jeton invalide | 400 « Lien de vérification invalide ou expiré. » |
| `GET /api/admin/email-outbox` sans session | 401 |
| `POST /api/public/requests` sur `agent-securite-domicile` | 409 « Cette prestation n'est pas ouverte à la demande en ligne. » |
| `GET /api/public/config` | `notifications` = `{email, web_push}` ; plus aucune clé SMS |
| `/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe`, `/verifier-email` | 200 `text/html` (routes PWA) |
| Tables `email_outbox`, `email_tokens` | présentes, vides (0 ligne) |
| `notifications` | contrainte `channel` sans `sms` |
| Paramètre `security_service_enabled` | supprimé par la migration `0005` ; `notifications_sms_enabled` supprimé depuis `0003` |

## 8. Espace client et parcours authentifié (lot du 16 décembre 2026)

| Fonction | État | Détail |
|---|---|---|
| Demande rattachée à un compte | opérationnelle | `POST /api/requests` avec session client : dossier client créé si absent, prestation vérifiée publiée, référence `ZEI-DEM-…` |
| Formulaire public historique | **fermé** | `POST /api/public/requests` répond 401 « Un compte client est nécessaire pour envoyer une demande » |
| Tableau de bord client | opérationnel | `/api/me/overview` : demandes en cours, prestations à venir et terminées, solde dû, alertes, prochaines prestations |
| Alertes et rappels | opérationnels | `src/lib/reminders.ts` : rappel de prestation (≤ 2 jours), rappel mensuel sans prestation planifiée, facture à échéance, facture échue ; exposés par `/api/me/overview` et `/api/me/alerts`, jamais stockés |
| Pages client | opérationnelles | `/espace` (tableau de bord), `/espace/demandes`, `/espace/historique`, `/espace/prestations`, `/espace/factures`, `/espace/proches`, `/espace/profil` |
| Factures client | opérationnelles | échéance, périodicité et référence de prestation remontées par `/api/invoices`, badge « Échue », prochaine échéance en tête de page |
| Inscription avec retour | opérationnelle | `?next=` conservé à travers `/inscription` et `/connexion` |
| Page d'accueil | opérationnelle | landing resserrée sur l'essentiel : accroche, deux actions (demande / services), six prestations en tuiles courtes avec une icône dédiée par prestation (lucide-react), parcours en 3 étapes, appel à l'action final ; illustration SVG locale pour le visuel d'accroche. Aucune mention de ville de lancement ni de déploiement progressif (consigne du 16/12/2026) |
| Fiches prestations | opérationnelles | contenu éditorial par prestation (`web/src/lib/serviceContent.ts`), appel à créer un compte pour demander |
| Page contact | opérationnelle | `/contact` : téléphone, WhatsApp et e-mail issus de `/api/public/config` (masqués si non configurés) |

Base de données : migration `0004_client_space.sql` (index de consultation des demandes, prestations et
factures par client). Aucune donnée métier fabriquée : tarifs, agréments et coordonnées restent
configurables via les paramètres d'administration.

### 8.1 Vérifications du lot (Worker local, base D1 locale, même build que la production)

| Étape | Résultat observé |
|---|---|
| `POST /api/auth/register` | 201, session client créée, jeton CSRF émis |
| `GET /api/auth/me` | 200, rôle `client`, profil client présent |
| `GET /api/public/catalog` | 200, 6 prestations publiées, service de sécurité à domicile compris |
| `GET /api/public/catalog/agent-securite-domicile` | 200, fiche complète (marqueur `requires_regulatory_approval = 1`) |
| `POST /api/requests` (session client) | 201, `ZEI-DEM-2026-A4BYBX`, bénéficiaire et localité enregistrés |
| `GET /api/requests` | 200, la demande apparaît avec statut `submitted` |
| `GET /api/me/overview` | 200, `open_requests: 1`, `unread: 1` |
| `POST /api/public/requests` sans session | refusé (401 sans cookie, 403 jeton CSRF absent avec cookie) |
| `npx vitest run` | 58 tests, 7 fichiers, tous verts |
| `tsc --noEmit` (API et PWA) | aucun diagnostic |
| `npm run build` (PWA) | build production réussi |

### 8.3 Correctif de service des fichiers statiques (16/12/2026)

Le binding `ASSETS` renvoyait `index.html` avec un code 200 pour toute URL inconnue, y compris
`/assets/*.js`, et le Worker appliquait ensuite l'en-tête `immutable` du chemin. Un script supprimé
restait donc servi en HTML pendant un an, au navigateur comme au cache de périphérie, ce qui blanchit
la page après un déploiement.

- repli SPA limité aux navigations (URL sans extension de fichier) ;
- 404 `no-store` pour tout fichier absent ;
- `not_found_handling = "none"` : le Worker décide seul du repli ;
- service worker en version `v2` : il ne met plus en cache un 404 ni une réponse HTML sous `/assets/` ;
- trois tests dédiés (`workers/zeinange-api/test/assets.test.ts`), exécutés avec et sans `web/dist`.

### 8.2 Déploiement de production (version `6eb32237-c0a1-47bd-ae09-ed2d3c692a89`)

Migrations `0004_client_space.sql` et `0005_security_service_open.sql` appliquées sur `zeinange-db`
(`wrangler d1 migrations apply --remote`, 4 commandes), puis `wrangler deploy` sur le Worker `zeinange`
existant. Contrôles effectués sur `https://zeinange.benwahab111.workers.dev` :

| Contrôle | Résultat |
|---|---|
| `/api/health` | 200, `database: ok`, `environment: production` |
| `/api/public/config` | 200, `flags` = `{catalogue_published: true}` (plus de drapeau de sécurité) |
| `/api/public/catalog` | 200, 6 prestations, service de sécurité compris |
| `/api/public/catalog/agent-securite-domicile` | 200, fiche complète |
| `POST /api/public/requests` sans session | 401 `authentication_required` « La création d'une demande nécessite un compte client » |
| `/`, `/demande`, `/contact`, `/services`, `/services/agent-securite-domicile`, `/inscription`, `/espace` | 200 `text/html` |
| `/assets/index-B8mYcwEk.js` | 200 `text/javascript` |

Limite de vérification, à lever au prochain lot : les pages ont été contrôlées par leurs réponses HTTP
(200, `text/html`, asset JS servi en `text/javascript`) et par les appels API, mais pas par capture
d'écran après les dernières retouches visuelles. La session de navigateur de l'agent s'est interrompue
pendant le lot (`about:blank` à chaque navigation). Les parcours fonctionnels restent couverts par les
tests automatisés et par les vérifications HTTP ci-dessus.
