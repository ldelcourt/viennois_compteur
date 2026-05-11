import { fail } from '@sveltejs/kit';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const dbPath = join(process.cwd(), ".data", "viennoiseries.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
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
const peopleCount = db.prepare("SELECT COUNT(*) AS count FROM people").get();
if (peopleCount.count === 0) {
  const insert = db.prepare("INSERT INTO people (name, color) VALUES (?, ?)");
  [
    ["Alice", "#0f766e"],
    ["Bruno", "#2563eb"],
    ["Camille", "#c2410c"],
    ["Diane", "#7c3aed"],
    ["Hugo", "#be123c"],
    ["Ines", "#4d7c0f"]
  ].forEach(([name, color]) => insert.run(name, color));
}
const pastryCount = db.prepare("SELECT COUNT(*) AS count FROM pastries").get();
if (pastryCount.count === 0) {
  const insert = db.prepare("INSERT INTO pastries (name, color) VALUES (?, ?)");
  [
    ["Croissant", "#f59e0b"],
    ["Pain au chocolat", "#92400e"],
    ["Pain aux raisins", "#a16207"],
    ["Chausson aux pommes", "#65a30d"],
    ["Brioche", "#db2777"],
    ["Autre", "#64748b"]
  ].forEach(([name, color]) => insert.run(name, color));
}
function getHomeData() {
  const people = db.prepare("SELECT id, name, color, active FROM people WHERE active = 1 ORDER BY id").all();
  const pastries = db.prepare("SELECT id, name, color, active FROM pastries WHERE active = 1 ORDER BY id").all();
  return {
    people,
    pastries,
    nextTuesday: getCurrentOrNextTuesday(),
    suggestedBuyerIds: getSuggestedBuyerIds(people),
    stats: getStats(people, pastries)
  };
}
function saveEvent(formData) {
  const date = requiredString(formData, "date");
  const buyerPersonId = requiredNumber(formData, "buyerPersonId");
  const note = optionalString(formData, "note");
  const totalCostCents = Math.round(optionalNumber(formData, "totalCostEuros") * 100);
  const people = db.prepare("SELECT id FROM people WHERE active = 1").all();
  const pastries = db.prepare("SELECT id FROM pastries WHERE active = 1").all();
  const items = pastries.map(({ id }) => ({
    pastryId: id,
    quantity: Math.max(0, optionalNumber(formData, `brought-${id}`))
  }));
  const consumptions = people.flatMap(
    (person) => pastries.map((pastry) => ({
      personId: person.id,
      pastryId: pastry.id,
      quantity: Math.max(0, optionalNumber(formData, `eaten-${person.id}-${pastry.id}`))
    }))
  );
  const transaction = db.transaction(() => {
    const existing = db.prepare("SELECT id FROM events WHERE date = ?").get(date);
    const eventId = existing?.id ?? Number(
      db.prepare(
        "INSERT INTO events (date, buyer_person_id, total_cost_cents, note) VALUES (?, ?, ?, ?)"
      ).run(date, buyerPersonId, totalCostCents, note).lastInsertRowid
    );
    if (existing) {
      db.prepare(
        "UPDATE events SET buyer_person_id = ?, total_cost_cents = ?, note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).run(buyerPersonId, totalCostCents, note, eventId);
      db.prepare("DELETE FROM event_items WHERE event_id = ?").run(eventId);
      db.prepare("DELETE FROM consumptions WHERE event_id = ?").run(eventId);
    }
    const insertItem = db.prepare(
      "INSERT INTO event_items (event_id, pastry_id, quantity) VALUES (?, ?, ?)"
    );
    items.filter((item) => item.quantity > 0).forEach((item) => insertItem.run(eventId, item.pastryId, item.quantity));
    const insertConsumption = db.prepare(
      "INSERT INTO consumptions (event_id, person_id, pastry_id, quantity) VALUES (?, ?, ?, ?)"
    );
    consumptions.filter((consumption) => consumption.quantity > 0).forEach(
      (consumption) => insertConsumption.run(eventId, consumption.personId, consumption.pastryId, consumption.quantity)
    );
  });
  transaction();
}
function getSuggestedBuyerIds(people) {
  const rows = db.prepare(
    `
      SELECT p.id, COUNT(e.id) AS count
      FROM people p
      LEFT JOIN events e ON e.buyer_person_id = p.id
      WHERE p.active = 1
      GROUP BY p.id
      ORDER BY count ASC, p.id ASC
    `
  ).all();
  if (rows.length === 0) return people.map((person) => person.id);
  const minimum = Math.min(...rows.map((row) => row.count));
  return rows.filter((row) => row.count === minimum).map((row) => row.id);
}
function getStats(people, pastries) {
  const eventCount = db.prepare("SELECT COUNT(*) AS count FROM events").get().count;
  const totals = db.prepare(
    `
      SELECT
        COALESCE(SUM(total_cost_cents), 0) AS totalCostCents,
        COALESCE((SELECT SUM(quantity) FROM event_items), 0) AS totalBrought,
        COALESCE((SELECT SUM(quantity) FROM consumptions), 0) AS totalEaten
      FROM events
    `
  ).get();
  const broughtByPerson = db.prepare(
    `
      SELECT p.id, COALESCE(COUNT(e.id), 0) AS broughtCount
      FROM people p
      LEFT JOIN events e ON e.buyer_person_id = p.id
      GROUP BY p.id
    `
  ).all();
  const eatenByPerson = db.prepare(
    `
      SELECT person_id AS id, COALESCE(SUM(quantity), 0) AS eatenCount
      FROM consumptions
      GROUP BY person_id
    `
  ).all();
  const personStats = people.map((person) => {
    const broughtCount = broughtByPerson.find((row) => row.id === person.id)?.broughtCount ?? 0;
    const eatenCount = eatenByPerson.find((row) => row.id === person.id)?.eatenCount ?? 0;
    return {
      id: person.id,
      name: person.name,
      color: person.color,
      broughtCount,
      eatenCount,
      balance: broughtCount * Math.max(1, people.length) - eatenCount
    };
  });
  const broughtByPastry = db.prepare("SELECT pastry_id AS id, COALESCE(SUM(quantity), 0) AS broughtCount FROM event_items GROUP BY pastry_id").all();
  const eatenByPastry = db.prepare("SELECT pastry_id AS id, COALESCE(SUM(quantity), 0) AS eatenCount FROM consumptions GROUP BY pastry_id").all();
  const pastryStats = pastries.map((pastry) => ({
    id: pastry.id,
    name: pastry.name,
    color: pastry.color,
    broughtCount: broughtByPastry.find((row) => row.id === pastry.id)?.broughtCount ?? 0,
    eatenCount: eatenByPastry.find((row) => row.id === pastry.id)?.eatenCount ?? 0
  }));
  const recentEvents = db.prepare(
    `
      SELECT
        e.id,
        e.date,
        p.name AS buyerName,
        e.total_cost_cents AS totalCostCents,
        e.note,
        COALESCE((SELECT SUM(quantity) FROM event_items WHERE event_id = e.id), 0) AS broughtCount,
        COALESCE((SELECT SUM(quantity) FROM consumptions WHERE event_id = e.id), 0) AS eatenCount
      FROM events e
      JOIN people p ON p.id = e.buyer_person_id
      ORDER BY e.date DESC
      LIMIT 5
    `
  ).all();
  const favoritePastry = pastryStats.filter((pastry) => pastry.eatenCount > 0 || pastry.broughtCount > 0).sort((a, b) => b.eatenCount + b.broughtCount - (a.eatenCount + a.broughtCount))[0] ?? null;
  return {
    totalCostCents: totals.totalCostCents,
    totalBrought: totals.totalBrought,
    totalEaten: totals.totalEaten,
    eventCount,
    averageCostCents: eventCount > 0 ? Math.round(totals.totalCostCents / eventCount) : 0,
    personStats,
    pastryStats,
    favoritePastry,
    recentEvents
  };
}
function getCurrentOrNextTuesday() {
  const date = /* @__PURE__ */ new Date();
  const day = date.getDay();
  const daysUntilTuesday = (2 - day + 7) % 7;
  date.setDate(date.getDate() + daysUntilTuesday);
  return date.toISOString().slice(0, 10);
}
function requiredString(formData, key) {
  const value = formData.get(key);
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Champ obligatoire manquant: ${key}`);
  }
  return value.trim();
}
function optionalString(formData, key) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
function requiredNumber(formData, key) {
  const value = Number(formData.get(key));
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Nombre obligatoire invalide: ${key}`);
  }
  return value;
}
function optionalNumber(formData, key) {
  const value = Number(String(formData.get(key) ?? "").replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}
function load() {
  return getHomeData();
}
const actions = {
  save: async ({ request }) => {
    try {
      saveEvent(await request.formData());
      return { saved: true };
    } catch (error) {
      return fail(400, {
        message: error instanceof Error ? error.message : "Impossible d enregistrer ce mardi."
      });
    }
  }
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  actions: actions,
  load: load
});

const index = 2;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-BIb9xvL0.js')).default;
const server_id = "src/routes/+page.server.ts";
const imports = ["_app/immutable/nodes/2.BXy9qzrB.js","_app/immutable/chunks/DlaOiWU5.js","_app/immutable/chunks/CqE_4d5t.js","_app/immutable/chunks/Ww9-vcje.js","_app/immutable/chunks/JeKTKbu1.js","_app/immutable/chunks/tUJ8Vj3_.js"];
const stylesheets = [];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=2-D0UAgueo.js.map
