# ZEINANGE

Plateforme de services d'accompagnement et de prestations à domicile au Niger.
Lancement initial à Zinder, extension progressive au niveau national.

Le document directeur du produit est [`docs/ZEI-MASTER-001.md`](docs/ZEI-MASTER-001.md).

## Ce qui est livré

| Domaine | État |
|---|---|
| PWA publique (accueil, catalogue, demande, inscription, pages légales) | fonctionnelle |
| Espace client (demandes, prestations, proches, factures, profil) | fonctionnel |
| Espace intervenant (missions, pointage, comptes rendus, incidents, disponibilités) | fonctionnel |
| Espace administration (demandes, réservations, clients, intervenants, agences, catalogue, finance, qualité, audit, paramètres) | fonctionnel |
| API REST sur le Cloudflare Worker `zeinange` | déployée |
| Base D1 `zeinange-db` (schéma + données de référence) | migrée en production |
| Documents privés sur R2 `zeinange-documents` | actif |
| PWA installable (manifeste, service worker, mode hors ligne) | active |
| Préparation Capacitor Android/iOS | configuration prête, plateformes à générer |

État détaillé, limites connues et points en attente de validation : [`docs/ETAT-DU-PRODUIT.md`](docs/ETAT-DU-PRODUIT.md).

## Architecture

```
web/                       PWA React 19 + Vite 8 + Tailwind CSS 4 (TypeScript)
  src/pages/public         site public et parcours de demande
  src/pages/client         espace client
  src/pages/worker         espace intervenant
  src/pages/admin          espace administration
  src/lib                  client API, session, formatage, typage
  public                   manifeste, service worker, icônes, page hors ligne

workers/zeinange-api/      API Hono sur Cloudflare Workers (TypeScript)
  migrations               schéma D1 + données de référence (rôles, catalogue, régions)
  src/lib                  authentification, RBAC, audit, notifications, validation
  src/routes               modules REST métier
  test                     tests Vitest sur D1 local
```

Le Worker `zeinange` sert à la fois l'API (`/api/*`) et les fichiers statiques du build Vite.
Une seule base applicative alimente la PWA et, à terme, les applications Android/iOS via Capacitor.

## Développement

Prérequis : Node.js 20+, npm.

```bash
# API
cd workers/zeinange-api
npm install
cp ../../.dev.vars.example .dev.vars      # renseigner AUTH_PEPPER et SETUP_TOKEN
npx wrangler d1 migrations apply zeinange-db --local
npx wrangler dev --port 8787              # API + PWA sur http://127.0.0.1:8787

# Frontend (rechargement à chaud, proxy /api vers le port 8787)
cd web
npm install
npm run dev
```

Premier compte administrateur (une seule fois par déploiement) :

```bash
curl -X POST http://127.0.0.1:8787/api/auth/bootstrap \
  -H 'content-type: application/json' \
  -H "x-setup-token: $SETUP_TOKEN" \
  -d '{"email":"vous@exemple.ne","full_name":"Votre nom","password":"MotDePasseSolide!"}'
```

## Tests

```bash
cd workers/zeinange-api
npx vitest run        # 47 tests : authentification, RBAC, parcours métier, sécurité, client natif
npx tsc --noEmit

cd web
npm run build         # typecheck + build de production
```

## Déploiement

Le déploiement cible uniquement le Worker de production existant `zeinange`.
Procédure, secrets et vérifications : [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Sécurité

Principes, permissions, protection des données des bénéficiaires et journalisation :
[`docs/SECURITY.md`](docs/SECURITY.md).

## Règles de contribution

- Une seule branche de travail : `main`.
- Un seul Worker : `zeinange` (aucun environnement parallèle).
- Aucun secret dans le dépôt : `wrangler secret put` ou `.dev.vars` (ignoré par git).
- Aucune donnée, tarif, agrément ou partenariat inventé : les éléments non validés restent configurables
  ou désactivés.
