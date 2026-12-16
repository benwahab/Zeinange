-- ZEINANGE — ouverture du service de sécurité à domicile (décision métier, révision 2.3)
--
-- Les formalités réglementaires sont traitées physiquement par ZEINANGE auprès des autorités
-- compétentes. Aucun verrou technique ne doit empêcher la présentation du service au catalogue
-- ni la réception d'une demande : le drapeau `security_service_enabled` est donc supprimé.
-- `requires_regulatory_approval` reste un marqueur informatif (badge interne, encart public),
-- il n'est plus utilisé pour filtrer le catalogue ni pour refuser une demande.

DELETE FROM settings WHERE key = 'security_service_enabled';

UPDATE services
   SET status = 'active',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'agent-securite-domicile';

UPDATE service_categories
   SET status = 'active',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE slug = 'agent-securite-domicile';
