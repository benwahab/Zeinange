-- ZEINANGE — espace client, alertes et échéances (référence ZEI-LANDING-CLIENT-001)
--
-- 1. Déduplication des alertes : une même alerte (rappel de prestation, échéance de facture,
--    rappel mensuel) ne doit être générée qu'une fois par utilisateur et par clé métier.
-- 2. Bénéficiaire libre : une demande peut désigner une personne sans créer de dossier proche.
-- 3. Index sur les échéances de facture pour le calcul des alertes.

ALTER TABLE notifications ADD COLUMN dedupe_key TEXT;

CREATE UNIQUE INDEX idx_notifications_dedupe
  ON notifications(user_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

ALTER TABLE service_requests ADD COLUMN beneficiary_name TEXT;

CREATE INDEX idx_invoices_due ON invoices(due_at);
