# ZEINANGE — Sécurité et protection des données

## Modèle d'authentification

- Mots de passe dérivés avec **PBKDF2-HMAC-SHA-256**, 210 000 itérations, sel aléatoire de 16 octets
  par utilisateur et poivre secret global (`AUTH_PEPPER`) appliqué au mot de passe avant dérivation.
  Clé dérivée de 256 bits, comparaison à temps constant (`constantTimeEqual`).
  Format stocké : `pbkdf2$sha256$<itérations>$<selHex>$<empreinteHex>` ; le nombre d'itérations est lu
  depuis l'enregistrement, ce qui permet de le relever sans invalider les comptes existants.
- Sessions et jetons CSRF : valeur aléatoire de 32 octets, seule son empreinte **SHA-256** est stockée
  en base (`sessions.token_hash`, `sessions.csrf_hash`) ; l'empreinte sert de clé de recherche, le jeton
  en clair n'existe que dans le cookie du client. Expiration, IP, agent et révocation sont enregistrés.
- Cookie `zei_session` : `HttpOnly`, `Secure` en HTTPS, `SameSite=Lax` pour la PWA.
- Cookie `zei_csrf` + en-tête `X-CSRF-Token` obligatoires sur toute écriture authentifiée par cookie.
- Clients natifs Capacitor : appel cross-origin autorisé (`ALLOWED_ORIGINS`), cookie `SameSite=None`
  et jeton `Bearer` renvoyé au client natif uniquement (jamais à la PWA en même origine), sans CSRF
  puisque aucun cookie ambiant n'est utilisé.
- Limitation d'abus sur les routes publiques (connexion, inscription, demande publique) par IP.
- `must_change_password` force la rotation des mots de passe temporaires créés par l'administration.

## Rôles et permissions

Rôles livrés : `super_admin`, `direction`, `admin`, `agency_manager`, `employee`, `independent`, `client`.

Chaque rôle porte un ensemble de permissions (`role_permissions`) et un périmètre de données :

| Périmètre | Portée |
|---|---|
| `all` | national (super administration, direction) |
| `agency` | clients, prestations, intervenants et factures de l'agence |
| `self` | uniquement le dossier client rattaché au compte |
| `own` | uniquement les missions, interventions et absences de l'intervenant |

Toute autorisation est vérifiée côté serveur (`requirePermission`, `requireAuth`, filtres de périmètre
injectés dans les requêtes SQL). L'interface ne fait que refléter les permissions reçues de
`/api/auth/me` ; elle ne les accorde pas.

## Données sensibles

- Les adresses de domicile, consignes d'accès et notes de sécurité ne sont renvoyées qu'aux rôles disposant
  des permissions correspondantes et du périmètre approprié.
- Un intervenant n'accède à l'adresse et aux consignes d'une prestation qu'à partir du moment où il est
  affecté à cette prestation ou à l'intervention correspondante.
- Les documents sont stockés dans R2 privé ; le téléchargement passe par une route contrôlée
  (`/api/documents/:id/download`) qui vérifie la permission et le périmètre avant de servir le fichier.
  Aucune URL publique ni lien signé permanent n'est exposé.
- Taille maximale d'un fichier : `MAX_UPLOAD_BYTES` (10 Mo). Types acceptés : PDF, PNG, JPEG.

## Journalisation

`audit_logs` enregistre l'auteur (e-mail, rôle), l'action, l'entité concernée, l'IP, les métadonnées et
l'horodatage pour toutes les opérations sensibles : authentification, création et modification de comptes,
gestion des clients et bénéficiaires, devis, réservations, affectations, interventions, incidents,
facturation et paiements, paramètres. Le journal est consultable dans l'espace administration
(permission `audit.read`).

## En-têtes et transport

Les en-têtes sont appliqués par le Worker (`securityHeaders` dans `src/app.ts`) sur **toutes** les
réponses, y compris les fichiers statiques de la PWA : `X-Content-Type-Options: nosniff`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
(caméra, micro, géolocalisation désactivés), `Cross-Origin-Opener-Policy: same-origin`,
`Strict-Transport-Security` (en HTTPS), `X-Request-Id` pour la traçabilité, et
`Content-Security-Policy` : `default-src 'self'` ; `script-src 'self'` ; `style-src 'self'
'unsafe-inline'` ; `img-src 'self' data: blob:` ; `connect-src 'self'` ; `frame-ancestors 'none'` ;
`base-uri 'self'` ; `form-action 'self'` ; `object-src 'none'`.

Pour que ces en-têtes couvrent aussi le document HTML, `run_worker_first = true` dans `wrangler.toml` :
chaque requête passe par le Worker, qui sert l'asset via le binding `ASSETS` en réappliquant les en-têtes
(les réponses d'assets ont des en-têtes immuables) et en fixant `Cache-Control` :
`/assets/*` et `/icons/*` → `public, max-age=31536000, immutable` ; `/sw.js`, `/offline.html` et le
manifeste → `no-cache` ; le reste → `max-age=0, must-revalidate`.

Le fichier `_headers` de Cloudflare Pages **n'est pas** interprété par les assets d'un Worker : la
configuration correspondante est donc dans le code du Worker, pas dans `web/public/_headers`.


## Service de sécurité à domicile

Le service reste commercialement désactivé. Il n'est ni affiché, ni commandable, ni affectable tant que :

1. le drapeau `SECURITY_SERVICE_ENABLED` n'est pas activé (variable d'environnement) ;
2. le service n'est pas passé au statut `active` dans le catalogue (action d'administration tracée).

L'activation relève d'une décision réglementaire et commerciale de ZEINANGE, pas d'une décision technique.

## Points de vigilance

- Les secrets ne sont jamais versionnés ; `.dev.vars` est ignoré par git.
- Les messages d'erreur renvoyés au client sont génériques ; le détail technique reste dans les journaux.
- La double authentification (TOTP) n'est pas encore implémentée : à prévoir pour les rôles
  d'administration avant l'ouverture nationale.
