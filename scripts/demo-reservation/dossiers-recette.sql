CREATE TABLE dossiers_recette (
 id TEXT PRIMARY KEY, arrivee TEXT NOT NULL, depart TEXT NOT NULL,
 total INTEGER NOT NULL CHECK(total > 0),
 versement INTEGER NOT NULL CHECK(versement > 0 AND versement <= total),
 echeance TEXT NOT NULL, details_json TEXT, session_id TEXT UNIQUE, payment_intent_id TEXT UNIQUE,
 paye INTEGER NOT NULL DEFAULT 0 CHECK(paye=0 OR paye=versement),
 cree TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS soldes_recette (
 id TEXT PRIMARY KEY REFERENCES dossiers_recette(id),
 session_id TEXT UNIQUE,
 payment_intent_id TEXT UNIQUE,
 paye INTEGER NOT NULL DEFAULT 0 CHECK(paye>=0),
 cree TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
