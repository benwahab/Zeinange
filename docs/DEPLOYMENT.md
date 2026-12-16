# ZEINANGE — Procédure de déploiement

## Périmètre d'infrastructure (imposé)

| Ressource | Nom | Identifiant |
|---|---|---|
| Worker de production | `zeinange` | versionné par Cloudflare |
| Base relationnelle D1 | `zeinange-db` | `c8838e8a-951c-483d-9ba0-fa27ff633d7b` |
| Stockage documents R2 | `zeinange-documents` | privé |
| Configuration de déploiement | `workers/zeinange-api/wrangler.toml` | — |
| URL publique | https://zeinange.benwahab111.workers.dev | — |

Aucun autre Worker, base, bucket ou environnement n'est créé par le projet.
Le même Worker sert l'API (`/api/*`, `run_worker_first`) et la PWA compilée (`web/dist`).

## Prérequis d'authentification

```bash
export CLOUDFLARE_API_TOKEN="jeton avec Workers Scripts:Edit, D1:Edit, R2:Edit"
```

Le jeton n'est jamais écrit dans le dépôt ni dans un fichier versionné.

## Secrets de production

| Secret | Rôle | Statut |
|---|---|---|
| `AUTH_PEPPER` | poivre de hachage des mots de passe et jetons de session | posé en production |
| `SETUP_TOKEN` | autorise l'appel unique `/api/auth/bootstrap` | **à poser par l'exploitant** |

```bash
cd workers/zeinange-api
npx wrangler secret put AUTH_PEPPER      # chaîne aléatoire de 32 octets ou plus
npx wrangler secret put SETUP_TOKEN      # valeur choisie par l'exploitant
```

Sans `SETUP_TOKEN`, la plateforme fonctionne mais refuse la création du premier administrateur
(`« Le jeton d'installation n'est pas configuré sur ce déploiement. »`).

## Création du premier administrateur

À réaliser une seule fois, immédiatement après le premier déploiement :

```bash
curl -X POST https://zeinange.benwahab111.workers.dev/api/auth/bootstrap \
  -H 'content-type: application/json' \
  -H "x-setup-token: $SETUP_TOKEN" \
  -d '{"email":"adresse@domaine.ne","full_name":"Nom Prénom","password":"MotDePasseSolide!"}'
```

Le compte créé porte le rôle `super_admin`. Après création, le mot de passe doit être changé
depuis l'espace administration ou l'API `/api/auth/password`.

## E-mail transactionnel Cloudflare

Le code utilise le binding `EMAIL` (`send_email`) du Worker pour l'envoi transactionnel. Ce binding n'est pas encore configuré en production : les messages restent dans `email_outbox` avec le statut `queued`. Aucun e-mail ne doit être annoncé comme envoyé avant la configuration du domaine expéditeur, du binding Cloudflare Email et un test de livraison réel. Aucun fournisseur externe n'est utilisé. Aucun SMS n'est prévu.

Configuration à terminer lorsque le domaine expéditeur ZEINANGE sera disponible : vérifier le domaine dans Cloudflare, configurer le binding Email correspondant au nom `EMAIL` dans `wrangler.toml`/Workers, définir `email_sender_address`, puis tester vérification de compte et réinitialisation de mot de passe.

## Déploiement

```bash
cd web && npm run build                     # build de la PWA dans web/dist
cd ../workers/zeinange-api
npx wrangler d1 migrations apply zeinange-db --remote   # migrations en attente uniquement
npx wrangler deploy --config wrangler.toml               # Worker zeinange (le crochet [build] compile la PWA)
```

Ordre recommandé : migrations, puis build PWA, puis déploiement du Worker.

## Vérifications après déploiement

```bash
B=https://zeinange.benwahab111.workers.dev
curl -s $B/api/health                     # {"service":"ZEINANGE API","status":"ok","database":"ok"}
curl -s $B/api/public/catalog | head -c 200
curl -s -o /dev/null -w '%{http_code}\n' $B/                        # 200 (PWA)
curl -s -o /dev/null -w '%{http_code}\n' $B/manifest.webmanifest    # 200
curl -s -o /dev/null -w '%{http_code}\n' $B/sw.js                   # 200
curl -s -o /dev/null -w '%{http_code}\n' $B/api/admin/stats         # 401 sans session
```

Contrôles complémentaires :

- connexion administrateur, ouverture d'une demande, création d'un devis ;
- création d'une demande publique puis apparition dans l'espace administration ;
- en-têtes de sécurité (`x-frame-options`, `strict-transport-security`, `referrer-policy`) ;
- journal d'audit alimenté après les actions ci-dessus.

## Retour arrière

Cloudflare conserve l'historique des versions du Worker :

```bash
npx wrangler deployments list            # versions déployées
npx wrangler rollback [version-id]       # retour à la version précédente
```

Les migrations D1 sont additives (aucune destruction de colonne). En cas de retour arrière
applicatif, la base reste compatible avec la version précédente.

## CI/CD (Cloudflare Workers Builds)

Le dépôt est rattaché à Cloudflare Workers Builds : chaque poussée sur `main` déclenche un build
puis un déploiement du Worker `zeinange`. Aucun second Worker de prévisualisation n'est autorisé.

Réglages attendus dans la console Cloudflare (Workers & Pages → `zeinange` → Settings → Build) :

| Réglage | Valeur |
|---|---|
| Branche de production | `main` |
| Répertoire racine | `/` (racine du dépôt) |
| Commande de build | `npm ci` puis compilation gérée par le crochet Wrangler |
| Commande de déploiement | `npx wrangler deploy --config workers/zeinange-api/wrangler.toml` |
| Version de Node | 20 ou 22 (le build de la PWA ne requiert pas Node 24) |

**Compilation de la PWA garantie par le dépôt.** Le Worker sert `web/dist`, qui n'est pas versionné.
Pour qu'aucun déploiement ne puisse échouer faute de dossier `web/dist`, `wrangler.toml` déclare un
crochet de build exécuté par Wrangler lui-même avant l'envoi des assets :

```toml
[build]
command = "npm run build"
```

`npm run build` existe dans les deux `package.json` susceptibles d'être le répertoire courant, ce qui
rend le crochet indépendant de l'endroit d'où Wrangler est lancé :

| Répertoire courant | Script exécuté |
|---|---|
| racine du dépôt (cas Workers Builds) | `npm install --include=dev && npm run build -w web` |
| `workers/zeinange-api` (cas `npm run deploy`) | `npm --prefix ../.. install --include=dev && npm --prefix ../.. run build` |

Conséquences :

- `npx wrangler deploy` compile toujours la PWA avant de publier, quel que soit le répertoire courant ;
- la commande de build de la console peut rester vide ou se limiter à `npm ci` : le résultat est identique ;
- le crochet est idempotent : relancer un déploiement ne casse rien ;
- `--include=dev` garantit la présence de Vite et TypeScript même si `NODE_ENV=production`.

Vérification du crochet sur un clone propre (sans publier) :

```bash
git clone --depth 1 https://github.com/benwahab/Zeinange.git /tmp/zei-ci && cd /tmp/zei-ci
npm ci
npx wrangler deploy --dry-run --config workers/zeinange-api/wrangler.toml --outdir /tmp/zei-dryrun
ls web/dist   # assets icons index.html manifest.webmanifest offline.html sw.js
```

Le crochet a été vérifié de cette manière le 16 décembre 2026, depuis la racine du clone et depuis
`workers/zeinange-api` : dans les deux cas `web/dist` est recréé (12 fichiers d'assets lus).

## Dépendances et audit npm

`npm audit` doit rester sans vulnérabilité de niveau élevé ou critique.

- État au 16 décembre 2026 : **0 vulnérabilité** (`npm audit --audit-level=moderate` → `found 0 vulnerabilities`).
- Vulnérabilité corrigée : `tar <= 8.0.1` (gravité élevée, multiples avis GHSA sur l'extraction d'archives),
  tirée par `@capacitor/cli@7.6.11` → `tar@7.5.24`. Correction : montée de `@capacitor/cli` et
  `@capacitor/core` en `^9.2.0`, dont la dépendance déclarée est `tar@^8.0.2` (résolu `tar@8.1.9`).
- `@capacitor/cli@9` exige Node 24 pour les commandes natives (`cap add`, `cap sync`) ; le build de la PWA
  et le déploiement du Worker n'en dépendent pas.
- Après toute modification de dépendances : `npm audit --audit-level=moderate`, puis `npm run build`
  et `npm test` avant de pousser.
