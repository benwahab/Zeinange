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
| `RESEND_API_KEY` | envoi d'e-mails (facultatif, fournisseur non configuré) | absent |
| `SMS_API_KEY` | envoi de SMS (facultatif, fournisseur non configuré) | absent |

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

## Déploiement

```bash
cd web && npm run build                     # build de la PWA dans web/dist
cd ../workers/zeinange-api
npx wrangler d1 migrations apply zeinange-db --remote   # migrations en attente uniquement
npx wrangler deploy                                     # Worker zeinange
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

## CI/CD

Le dépôt est rattaché à Cloudflare Workers Builds (déploiement automatique sur `main`).
La configuration de build doit rester :

- commande de build : `npm ci && npm run build` dans `web/` puis déploiement du Worker ;
- répertoire racine du Worker : `workers/zeinange-api` ;
- aucun second Worker de prévisualisation ne doit être créé.
