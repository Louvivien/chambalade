-- Historique immuable des montants acceptés, séparé du devis initial.
-- Les anciens dossiers continuent à utiliser leur devis et leur acompte historiques.
ALTER TABLE demandes ADD COLUMN plan_paiement TEXT CHECK (plan_paiement IS NULL OR json_valid(plan_paiement));
