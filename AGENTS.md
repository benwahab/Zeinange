# Instructions pour les agents — ZEINANGE

## Contexte

Plateforme de services d'accompagnement à domicile au Niger (lancement à Zinder).
Document directeur obligatoire : `docs/ZEI-MASTER-001.md`.
État réel du produit, limites et décisions en attente : `docs/ETAT-DU-PRODUIT.md`.

## Règles non négociables

1. Travailler sur `main` uniquement. Aucune branche supplémentaire.
2. Un seul Worker : `zeinange`. Aucun environnement de test/staging/duplicata Cloudflare.
3. Ne jamais modifier d'autres projets, Workers, bases ou buckets.
4. Configuration de déploiement : `workers/zeinange-api/wrangler.toml`.
5. Aucun secret dans le dépôt (`.dev.vars` local, `wrangler secret put` en production).
6. Ne jamais inventer de tarif, agrément, certification, partenariat ou donnée personnelle.
7. Le service « agent de sécurité à domicile » reste désactivé jusqu'à validation réglementaire
   (drapeau `SECURITY_SERVICE_ENABLED` + statut catalogue `active`).

## Commandes utiles

```bash
# API (workers/zeinange-api)
npm install
npx tsc --noEmit
npx vitest run                                  # 47 tests
npx wrangler d1 migrations apply zeinange-db --local
npx wrangler dev --port 8787

# Frontend (web)
npm install
npm run build                                   # typecheck + vite build dans web/dist
npm run dev                                     # proxy /api -> 127.0.0.1:8787

# Production
npm run build --prefix web
cd workers/zeinange-api && npx wrangler deploy
```

## Architecture

- API : Hono + Zod sur Workers. `src/app.ts` monte middlewares (CORS, auth, CSRF, en-têtes) et routes.
- Accès : `src/lib/access.ts` (`requireAuth`, `requirePermission`, `*Scope` pour les périmètres SQL).
- Erreurs : `src/lib/http.ts` (`badRequest`, `forbidden`, `notFound`, `conflict`). Messages en français.
- Audit : `audit(c, { action, entityType, entityId, metadata })` pour toute opération sensible.
- Base : migrations SQL additives dans `migrations/` (0001 schéma, 0002 données de référence).
- Frontend : React 19 + React Router 7, Tailwind 4 (`@theme` dans `src/styles.css`), composants maison
  dans `src/components/ui.tsx`, données via `useApi` (`src/lib/useApi.ts`) et `api` (`src/lib/api.ts`).

## Conventions de code

- Tout le contenu utilisateur et les messages d'erreur sont en français.
- Aucune interface factice : une page n'est livrée que si son parcours API fonctionne réellement.
- Vérification systématique des permissions côté serveur ; l'interface ne filtre que pour l'affichage.
- Tests : `test/helpers.ts` fournit `bootstrapSuperAdmin`, `createAgency`, `createClient`, `createUser`,
  `createWorker`, `verifyWorker`, `call`, `login`. Un seul `bootstrapSuperAdmin` par fichier de test.
- Vitest utilise `@cloudflare/vitest-plugin` avec migrations appliquées par `test/apply-migrations.ts`.

## Pièges connus

- `wrangler dev` sert aussi les assets : après `npm run build` dans `web/`, recharger suffit.
- `[build]` de `wrangler.toml` s'exécute dans le répertoire courant, et `cwd` y est relatif : la commande
  est donc `npm run build`, présent dans les deux `package.json` (racine et `workers/zeinange-api`).
  Un `cwd = "../.."` casse le déploiement lancé depuis la racine (cas Workers Builds).
- `run_worker_first = true` : les assets sont servis par le Worker (`serveAsset` dans `src/app.ts`), car
  les réponses du binding `ASSETS` ont des en-têtes immuables et n'héritent pas des en-têtes de sécurité.
  Un fichier `_headers` placé dans `web/public/` n'est pas interprété par les assets d'un Worker.
- Les demandes publiques créent un dossier client sans agence : visibles au périmètre national uniquement.
- Les routes d'auto-service intervenant (`/api/me/*`, `/api/workers/:id/availability`) s'appuient sur
  l'identifiant utilisateur, pas sur l'identifiant de profil intervenant.
- Les écritures authentifiées par cookie exigent `X-CSRF-Token` ; les clients `Bearer` en sont dispensés
  (`requiresCsrf`).
- Reconstruire une table SQLite/D1 (changement de contrainte `CHECK`) exige `PRAGMA defer_foreign_keys = true;`
  en tête de migration, puis `CREATE TABLE …_new`, `INSERT … SELECT`, `DROP TABLE`, `ALTER TABLE … RENAME`,
  et la recréation des index. Les migrations déjà appliquées ne sont jamais réécrites : ajouter un fichier.
- Le canal SMS n'existe pas dans ZEINANGE : pas de fournisseur, pas de paramètre, pas de valeur `sms` dans
  `notifications.channel`. Ne pas en réintroduire.
- Les e-mails passent par `src/lib/mailer.ts` et le binding Cloudflare `send_email`. Sans binding ou sans
  `email_sender_address`, `sendMail` écrit dans `email_outbox` avec le statut `queued` : l'API ne doit jamais
  annoncer un envoi qui n'a pas eu lieu. Les jetons (vérification, réinitialisation) ne sont stockés qu'en
  SHA-256 ; la valeur en clair n'existe que dans le message.
- `crypto.subtle.deriveBits` refuse plus de 100 000 itérations PBKDF2 en production Cloudflare
  (`NotSupportedError`), alors que le runtime local les accepte. `src/lib/crypto.ts` plafonne donc à
  100 000 : relever cette valeur casse l'inscription, la connexion et la réinitialisation en production,
  sans qu'aucun test local ne le signale. Un test dédié (`test/password.test.ts`) verrouille le plafond.
- Le service de sécurité à domicile est actif au catalogue mais `requires_regulatory_approval = 1` : sa
  publication ne dépend d'aucun paramètre : le service est publié et commandable (décision 2.3). Le
  marqueur `requires_regulatory_approval` reste informatif et ne doit pas servir de verrou.
