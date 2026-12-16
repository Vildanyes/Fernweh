'use strict';
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS nutzer (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  passwort_hash TEXT NOT NULL,
  rolle TEXT NOT NULL DEFAULT 'nutzer' CHECK (rolle IN ('nutzer','admin')),
  ueber_mich TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hefte (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  titel TEXT NOT NULL,
  stadt TEXT NOT NULL,
  land TEXT NOT NULL,
  stadt_slug TEXT NOT NULL,
  reisezeit TEXT NOT NULL DEFAULT '',
  einleitung TEXT NOT NULL DEFAULT '',
  kultur TEXT NOT NULL DEFAULT '',
  geschichte TEXT NOT NULL DEFAULT '',
  kueche TEXT NOT NULL DEFAULT '',
  titelbild_id INTEGER,
  sichtbarkeit TEXT NOT NULL DEFAULT 'oeffentlich' CHECK (sichtbarkeit IN ('oeffentlich','privat','personen')),
  status TEXT NOT NULL DEFAULT 'entwurf' CHECK (status IN ('entwurf','eingereicht','freigegeben','aenderung','abgelehnt')),
  admin_notiz TEXT NOT NULL DEFAULT '',
  eingereicht_am TEXT,
  freigegeben_am TEXT,
  erstellt TEXT NOT NULL DEFAULT (datetime('now')),
  aktualisiert TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_hefte_stadt ON hefte(stadt_slug);
CREATE INDEX IF NOT EXISTS idx_hefte_status ON hefte(status);

CREATE TABLE IF NOT EXISTS heft_freigaben (
  heft_id INTEGER NOT NULL REFERENCES hefte(id) ON DELETE CASCADE,
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  PRIMARY KEY (heft_id, nutzer_id)
);

CREATE TABLE IF NOT EXISTS orte (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  heft_id INTEGER NOT NULL REFERENCES hefte(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kategorie TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  adresse TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  besucht_am TEXT NOT NULL DEFAULT '',
  reihenfolge INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_orte_heft ON orte(heft_id);

CREATE TABLE IF NOT EXISTS fotos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  heft_id INTEGER REFERENCES hefte(id) ON DELETE CASCADE,
  ort_id INTEGER REFERENCES orte(id) ON DELETE CASCADE,
  bewertung_id INTEGER REFERENCES bewertungen(id) ON DELETE CASCADE,
  datei TEXT NOT NULL,
  erstellt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fotos_ort ON fotos(ort_id);
CREATE INDEX IF NOT EXISTS idx_fotos_bew ON fotos(bewertung_id);

CREATE TABLE IF NOT EXISTS bewertungen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ort_id INTEGER NOT NULL REFERENCES orte(id) ON DELETE CASCADE,
  nutzer_id INTEGER NOT NULL REFERENCES nutzer(id) ON DELETE CASCADE,
  sterne INTEGER NOT NULL CHECK (sterne BETWEEN 1 AND 5),
  text TEXT NOT NULL DEFAULT '',
  besucht_am TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL DEFAULT (datetime('now')),
  aktualisiert TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (ort_id, nutzer_id)
);

CREATE TABLE IF NOT EXISTS sitzungen (
  sid TEXT PRIMARY KEY,
  daten TEXT NOT NULL,
  ablauf INTEGER NOT NULL
);
`;

function oeffneDb(datei) {
  const ziel = datei || process.env.DB_DATEI || path.join(__dirname, '..', 'data', 'fernweh.db');
  if (ziel !== ':memory:') fs.mkdirSync(path.dirname(ziel), { recursive: true });
  const db = new Database(ziel);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

module.exports = { oeffneDb };
