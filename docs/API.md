# ZEINANGE — Inventaire de l'API

Base : `https://zeinange.benwahab111.workers.dev/api`
Format : JSON. Erreurs : `{ "error": "code", "message": "...", "details": ..., "request_id": "..." }`.

Authentification : cookie de session `zei_session` + en-tête `X-CSRF-Token` (valeur du cookie `zei_csrf`)
pour la PWA ; en-tête `Authorization: Bearer <jeton>` pour les clients natifs Capacitor.

## Public (sans session)

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/api/health` | état du service et de la base |
| GET | `/api/public/config` | nom, environnement, indicateurs de fonctionnalités |
| GET | `/api/public/catalog` | catégories et prestations publiées |
| GET | `/api/public/catalog/:slug` | fiche prestation publiée |
| GET | `/api/public/locations` | régions et localités |
| GET | `/api/public/stats` | chiffres publics agrégés |
| POST | `/api/public/requests` | **fermé** : renvoie 401 « Un compte client est nécessaire pour envoyer une demande » ; la création se fait via `POST /api/requests` |
| POST | `/api/auth/register` | création d'un compte client |
| POST | `/api/auth/login` | connexion |
| POST | `/api/auth/bootstrap` | création du premier super administrateur (en-tête `X-Setup-Token`) |

## Session

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/api/auth/me` | utilisateur, rôle, permissions, profils client/intervenant |
| POST | `/api/auth/logout` | déconnexion et révocation de la session |
| POST | `/api/auth/password` | changement de mot de passe |
| PATCH | `/api/auth/profile` | nom et téléphone |
| GET | `/api/me/overview` | tableau de bord selon le rôle (compteurs, alertes, factures à échéance pour un client) |
| GET | `/api/me/alerts` | alertes calculées du client connecté (rappel de prestation, rappel mensuel, échéance de facture) |
| GET | `/api/me/assignments` | affectations de l'intervenant connecté |
| GET | `/api/me/worker` | profil intervenant, disponibilités, absences |
| PATCH | `/api/me/worker` | mise à jour du profil intervenant |

## Catalogue et référentiels

| Méthode | Chemin | Permission |
|---|---|---|
| GET | `/api/catalog/categories` | `catalog.read` |
| POST / PATCH | `/api/catalog/categories`, `/api/catalog/categories/:id` | `catalog.write` |
| GET | `/api/catalog/services` | `catalog.read` |
| POST / PATCH | `/api/catalog/services`, `/api/catalog/services/:id` | `catalog.write` |
| GET | `/api/regions` | `agencies.read` |
| GET / POST | `/api/localities` | `agencies.read` / `agencies.write` |

## Demandes, devis, réservations

| Méthode | Chemin | Permission |
|---|---|---|
| GET | `/api/requests` | `requests.read` |
| GET | `/api/requests/:id` | `requests.read` |
| POST | `/api/requests` | `requests.write` — une session client suffit : la demande est rattachée à son dossier, la prestation doit être publiée (`is_published`) |
| PATCH | `/api/requests/:id/status` | `requests.review` |
| POST | `/api/requests/:id/qualify` | `requests.review` — crée ou rattache le dossier client |
| POST | `/api/requests/:id/convert` | `bookings.write` — conversion en réservation |
| GET | `/api/quotes` | `quotes.read` |
| GET | `/api/quotes/:id` | `quotes.read` |
| POST | `/api/quotes` | `quotes.write` |
| PATCH | `/api/quotes/:id` | `quotes.write` |
| GET | `/api/bookings` | `bookings.read` |
| GET | `/api/bookings/:id` | `bookings.read` |
| POST | `/api/bookings` | `bookings.write` |
| PATCH | `/api/bookings/:id` | `bookings.write` |
| POST | `/api/bookings/:id/cancel` | `bookings.write` |
| GET | `/api/bookings/:id/candidates` | `interventions.write` |
| POST | `/api/bookings/:id/assignments` | `interventions.write` |
| POST | `/api/bookings/:id/evaluation` | client propriétaire de la prestation |

## Interventions, incidents, qualité

| Méthode | Chemin | Permission |
|---|---|---|
| PATCH | `/api/assignments/:id` | intervenant concerné (acceptation/déclinaison) ou `interventions.write` |
| GET | `/api/interventions` | `interventions.read` |
| GET | `/api/interventions/:id` | `interventions.read` |
| POST | `/api/interventions/:id/check-in` | `interventions.write` + intervenant affecté |
| POST | `/api/interventions/:id/check-out` | `interventions.write` + intervenant affecté |
| POST | `/api/interventions/:id/reports` | `interventions.write` + intervenant affecté |
| GET | `/api/incidents` | `incidents.read` |
| POST | `/api/incidents` | `incidents.write` |
| PATCH | `/api/incidents/:id` | `incidents.manage` |
| GET / POST | `/api/complaints` | `complaints.read` / `complaints.write` |
| PATCH | `/api/complaints/:id` | `complaints.manage` |

## Personnes

| Méthode | Chemin | Permission |
|---|---|---|
| GET | `/api/clients` | `clients.read` |
| GET / PATCH | `/api/clients/:id` | `clients.read` / `clients.write` |
| POST | `/api/clients` | `clients.write` |
| POST | `/api/clients/:id/portal` | `clients.write` — crée l'accès portail et un mot de passe temporaire |
| GET | `/api/beneficiaries` | `beneficiaries.read` |
| GET / PATCH | `/api/beneficiaries/:id` | `beneficiaries.read` / `beneficiaries.write` |
| POST | `/api/beneficiaries` | `beneficiaries.write` |

## Intervenants, comptes, agences

| Méthode | Chemin | Permission |
|---|---|---|
| GET | `/api/workers` | `workers.read` |
| GET / PATCH | `/api/workers/:id` | `workers.read` / `workers.write` |
| POST | `/api/workers` | `workers.write` |
| POST | `/api/workers/:id/verify` | `workers.verify` |
| GET / PUT | `/api/workers/:id/availability` | `workers.read` (soi-même) / `workers.write` ou soi-même |
| GET / POST | `/api/workers/:id/absences` | `workers.read` (soi-même) / soi-même ou `workers.write` |
| PATCH | `/api/absences/:id` | `workers.write` |
| GET | `/api/users` | `users.read` |
| POST | `/api/users` | `users.write` |
| PATCH | `/api/users/:id` | `users.write` |
| POST | `/api/users/:id/reset-password` | `users.write` |
| GET | `/api/roles` | `users.read` |
| GET | `/api/agencies` | `agencies.read` |
| POST / PATCH | `/api/agencies`, `/api/agencies/:id` | `agencies.write` |

## Documents, notifications, finance, administration

| Méthode | Chemin | Permission |
|---|---|---|
| POST | `/api/documents` | selon le propriétaire (client, prestation, intervenant) |
| GET | `/api/documents` | `documents.read` ou propriétaire |
| GET | `/api/documents/:id/download` | `documents.read` ou propriétaire — contenu servi depuis R2 privé |
| DELETE | `/api/documents/:id` | `documents.write` ou propriétaire |
| GET | `/api/notifications` | session |
| GET | `/api/notifications/unread-count` | session |
| POST | `/api/notifications/:id/read` | session |
| POST | `/api/notifications/read-all` | session |
| GET | `/api/invoices` | `finance.read` |
| GET | `/api/invoices/:id` | `finance.read` |
| POST | `/api/invoices` | `finance.write` |
| PATCH | `/api/invoices/:id` | `finance.write` |
| POST | `/api/invoices/:id/payments` | `finance.write` |
| GET | `/api/finance/summary` | `finance.read` |
| GET | `/api/admin/audit` | `audit.read` |
| GET | `/api/admin/settings` | `settings.read` |
| PATCH | `/api/admin/settings` | `settings.write` (clés autorisées uniquement) |
| GET | `/api/admin/settings/features` | `settings.read` |
| GET | `/api/admin/stats` | `reports.read` |
