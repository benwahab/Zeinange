-- ZEINANGE — vérification d'e-mail, jetons, file d'envoi, ouverture du service de sécurité
-- Migration additive : aucune donnée existante n'est supprimée (sauf le canal SMS, jamais utilisé).

PRAGMA defer_foreign_keys = true;

-- ---------------------------------------------------------------- e-mail
ALTER TABLE users ADD COLUMN email_verified_at TEXT;

CREATE TABLE email_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  requested_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_email_tokens_user ON email_tokens(user_id, purpose);

CREATE TABLE email_outbox (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  body_html TEXT,
  template TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed')),
  provider TEXT NOT NULL DEFAULT 'cloudflare-email',
  error TEXT,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  sent_at TEXT
);
CREATE INDEX idx_email_outbox_status ON email_outbox(status, created_at);

-- ---------------------------------------------------------------- notifications : plus de canal SMS
CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  data TEXT,
  channel TEXT NOT NULL DEFAULT 'in_app'
    CHECK (channel IN ('in_app', 'web_push', 'email')),
  status TEXT NOT NULL DEFAULT 'unread'
    CHECK (status IN ('unread', 'read', 'archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  read_at TEXT
);
INSERT INTO notifications_new (id, user_id, type, title, body, data, channel, status, created_at, read_at)
  SELECT id, user_id, type, title, body, data,
         CASE WHEN channel = 'sms' THEN 'in_app' ELSE channel END,
         status, created_at, read_at
    FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_new RENAME TO notifications;
CREATE INDEX idx_notifications_user ON notifications(user_id, status);

-- ---------------------------------------------------------------- service de sécurité à domicile
-- Le service est intégré au catalogue (catégorie et prestation actives) et reste soumis à
-- `requires_regulatory_approval`. Sa publication commerciale dépend d'un seul drapeau
-- (`security_service_enabled`), et non plus de deux verrous cumulés.
UPDATE service_categories
   SET status = 'active',
       description = 'Présence de surveillance et de prévention au domicile du client, selon une mission clairement définie.',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'agent-securite-domicile';

UPDATE services
   SET status = 'active',
       requires_regulatory_approval = 1,
       description = 'Présence de surveillance et de prévention au domicile du client selon une mission clairement définie : horaires, consignes, prise et fin de service, comptes rendus et escalade des incidents. Les agents affectés doivent détenir les qualifications et autorisations exigées par la réglementation applicable au Niger.',
       coverage_notes = 'Zinder au lancement, extension progressive aux autres régions.',
       requirements = 'Intervenants titulaires des qualifications et autorisations exigées par la réglementation applicable.',
       conditions = 'Tarification sur devis après évaluation de la mission.',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'agent-securite-domicile';

-- ---------------------------------------------------------------- paramètres
-- Le canal SMS n'existe plus : ni fournisseur, ni paramètre, ni canal de notification.
DELETE FROM settings WHERE key = 'notifications_sms_enabled';

-- Drapeau unique d'ouverture commerciale du service de sécurité (décision métier et réglementaire).
INSERT OR REPLACE INTO settings (key, value, type, label) VALUES
  ('security_service_enabled', 'false', 'boolean',
   'Ouverture commerciale du service de sécurité à domicile (après vérification réglementaire)');

UPDATE settings
   SET label = 'Envoi d''e-mails transactionnels (Cloudflare Email)'
 WHERE key = 'notifications_email_enabled';

INSERT OR IGNORE INTO settings (key, value, type, label) VALUES
  ('email_sender_address', '', 'string', 'Adresse d''expédition des e-mails (domaine vérifié sur Cloudflare)'),
  ('email_sender_name', 'ZEINANGE', 'string', 'Nom affiché de l''expéditeur des e-mails');
