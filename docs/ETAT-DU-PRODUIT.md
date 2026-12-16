# ZEINANGE — État du produit

Document de suivi pour audit indépendant. Chaque ligne indique ce qui est réellement opérationnel,
ce qui reste à faire, et ce qui attend une décision non technique.

## 1. Socle technique

| Élément | État | Preuve |
|---|---|---|
| Worker `zeinange` (API + PWA) | déployé | `npx wrangler deploy` → version `8452e3f1` (API Cloudflare : `workers/scripts/zeinange/deployments`) |
| Base D1 `zeinange-db` | schéma + données de référence appliqués | `wrangler d1 migrations apply --remote` |
| R2 `zeinange-documents` | bucket privé lié | reliquat `env.DOCUMENTS` confirmé au déploiement |
| Migrations | `0001_init.sql`, `0002_seed_reference.sql`, `0003_email_and_catalog_availability.sql` | rejouables, idempotentes par suivi wrangler |
| Tests automatisés | 54 tests Vitest (6 fichiers) | `npx vitest run` |
| Compilation avant déploiement | crochet `[build]` de `wrangler.toml` (`npm run build`) | vérifié sur clone propre, voir `docs/DEPLOYMENT.md` |
| Typecheck API / frontend | aucun diagnostic | `npx tsc --noEmit` |
| Build PWA | 447 Ko JS (120 Ko gzip), 46 Ko CSS | `npm run build` |
| E-mails transactionnels | file `email_outbox`, jetons hachés SHA-256, envoi via binding Cloudflare `send_email` | `test/email.test.ts` |

## 2. Parcours fonctionnels opérationnels

1. **Demande publique** — formulaire en 3 étapes, consentement, anti-abus par IP, création du dossier
   client et de la demande, référence `ZEI-DEM-…`.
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
8. **Portail client** — demandes, prestations, proches, factures, profil, évaluation d'une prestation terminée.
9. **PWA** — installable, manifeste, service worker versionné, page hors ligne, aucune mise en cache des
   réponses `/api`.

## 3. Service de sécurité à domicile (§8.1)

| Exigence | État |
|---|---|
| Présentation du service dans le catalogue | rédigée et enregistrée (catégorie et prestation actives) ; **masquée du site public** tant que le drapeau est fermé |
| Demande et devis | possibles techniquement, refusés avec un code 409 tant que le drapeau est fermé |
| Accès restreint à l'adresse d'intervention | appliqué : adresse et consignes de sécurité uniquement pour les porteurs de `interventions.read` du périmètre et l'intervenant affecté |
| Dates, horaires, durée de mission | pris en charge par la réservation et l'intervention |
| Activation par l'administration | **un seul drapeau** : `security_service_enabled` (page Paramètres). Testé dans les deux sens |

**Décision attendue (non technique)** : vérification des autorisations et obligations réglementaires
applicables au Niger avant activation commerciale. Le drapeau est le seul point de bascule ; il vaut
`false` par défaut et n'est jamais modifié par une migration.

## 4. Limites connues et travaux restants

| Sujet | État | Suite |
|---|---|---|
| Envoi réel des e-mails | implémenté, **inactif** : aucun domaine rattaché à Cloudflare Email, aucun binding `send_email` | rattacher un domaine, ajouter le binding, renseigner `email_sender_address`, puis renvoyer depuis `/admin/emails` |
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
| Paramètre `security_service_enabled` | `false` ; `notifications_sms_enabled` supprimé |
