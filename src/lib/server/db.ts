import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const dbPath = join(process.cwd(), ".data", "viennoiseries.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS pastries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    buyer_person_id INTEGER NOT NULL REFERENCES people(id),
    total_cost_cents INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS event_items (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    pastry_id INTEGER NOT NULL REFERENCES pastries(id),
    quantity INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (event_id, pastry_id)
  );

  CREATE TABLE IF NOT EXISTS consumptions (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    person_id INTEGER NOT NULL REFERENCES people(id),
    pastry_id INTEGER NOT NULL REFERENCES pastries(id),
    quantity INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (event_id, person_id, pastry_id)
  );
`);

const peopleCount = db
  .prepare("SELECT COUNT(*) AS count FROM people")
  .get() as { count: number };
if (peopleCount.count === 0) {
  const insert = db.prepare("INSERT INTO people (name, color) VALUES (?, ?)");
  [
    ["Matthis", "#0f766e"],
    ["Marouane", "#2563eb"],
    ["Sylvain", "#c2410c"],
    ["Aymeric", "#7c3aed"],
    ["Nicolas", "#be123c"],
    ["Lou", "#4d7c0f"],
  ].forEach(([name, color]) => insert.run(name, color));
}

const pastryCount = db
  .prepare("SELECT COUNT(*) AS count FROM pastries")
  .get() as { count: number };
if (pastryCount.count === 0) {
  const insert = db.prepare("INSERT INTO pastries (name, color) VALUES (?, ?)");
  [
    ["Croissant", "#f59e0b"],
    ["Pain au chocolat", "#92400e"],
    ["Pain aux raisins", "#a16207"],
    ["Pain Suisse", "#db2777"],
    ["Autre", "#64748b"],
  ].forEach(([name, color]) => insert.run(name, color));
}
