import { db } from './db';

export type Person = {
  id: number;
  name: string;
  color: string;
  active: 0 | 1;
};

export type Pastry = {
  id: number;
  name: string;
  color: string;
  active: 0 | 1;
};

export type PersonStat = {
  id: number;
  name: string;
  color: string;
  broughtCount: number;
  eatenCount: number;
  balance: number;
};

export type PastryStat = {
  id: number;
  name: string;
  color: string;
  broughtCount: number;
  eatenCount: number;
};

export type RecentEvent = {
  id: number;
  date: string;
  buyerName: string;
  totalCostCents: number;
  note: string;
  broughtCount: number;
  eatenCount: number;
};

export type HomeData = {
  people: Person[];
  pastries: Pastry[];
  nextTuesday: string;
  suggestedBuyerIds: number[];
  stats: {
    totalCostCents: number;
    totalBrought: number;
    totalEaten: number;
    eventCount: number;
    averageCostCents: number;
    personStats: PersonStat[];
    pastryStats: PastryStat[];
    favoritePastry: PastryStat | null;
    recentEvents: RecentEvent[];
  };
};

type RowCount = { count: number };
type IdRow = { id: number };

export function getHomeData(): HomeData {
  const people = db
    .prepare('SELECT id, name, color, active FROM people WHERE active = 1 ORDER BY id')
    .all() as Person[];
  const pastries = db
    .prepare('SELECT id, name, color, active FROM pastries WHERE active = 1 ORDER BY id')
    .all() as Pastry[];

  return {
    people,
    pastries,
    nextTuesday: getCurrentOrNextTuesday(),
    suggestedBuyerIds: getSuggestedBuyerIds(people),
    stats: getStats(people, pastries)
  };
}

export function saveEvent(formData: FormData) {
  const date = requiredString(formData, 'date');
  const buyerPersonId = requiredNumber(formData, 'buyerPersonId');
  const note = optionalString(formData, 'note');
  const totalCostCents = Math.round(optionalNumber(formData, 'totalCostEuros') * 100);

  const people = db.prepare('SELECT id FROM people WHERE active = 1').all() as IdRow[];
  const pastries = db.prepare('SELECT id FROM pastries WHERE active = 1').all() as IdRow[];

  const items = pastries.map(({ id }) => ({
    pastryId: id,
    quantity: Math.max(0, optionalNumber(formData, `brought-${id}`))
  }));

  const consumptions = people.flatMap((person) =>
    pastries.map((pastry) => ({
      personId: person.id,
      pastryId: pastry.id,
      quantity: Math.max(0, optionalNumber(formData, `eaten-${person.id}-${pastry.id}`))
    }))
  );

  const transaction = db.transaction(() => {
    const existing = db.prepare('SELECT id FROM events WHERE date = ?').get(date) as IdRow | undefined;
    const eventId =
      existing?.id ??
      Number(
        db
          .prepare(
            'INSERT INTO events (date, buyer_person_id, total_cost_cents, note) VALUES (?, ?, ?, ?)'
          )
          .run(date, buyerPersonId, totalCostCents, note).lastInsertRowid
      );

    if (existing) {
      db.prepare(
        'UPDATE events SET buyer_person_id = ?, total_cost_cents = ?, note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(buyerPersonId, totalCostCents, note, eventId);
      db.prepare('DELETE FROM event_items WHERE event_id = ?').run(eventId);
      db.prepare('DELETE FROM consumptions WHERE event_id = ?').run(eventId);
    }

    const insertItem = db.prepare(
      'INSERT INTO event_items (event_id, pastry_id, quantity) VALUES (?, ?, ?)'
    );
    items.filter((item) => item.quantity > 0).forEach((item) => insertItem.run(eventId, item.pastryId, item.quantity));

    const insertConsumption = db.prepare(
      'INSERT INTO consumptions (event_id, person_id, pastry_id, quantity) VALUES (?, ?, ?, ?)'
    );
    consumptions
      .filter((consumption) => consumption.quantity > 0)
      .forEach((consumption) =>
        insertConsumption.run(eventId, consumption.personId, consumption.pastryId, consumption.quantity)
      );
  });

  transaction();
}

function getSuggestedBuyerIds(people: Person[]) {
  const rows = db
    .prepare(
      `
      SELECT p.id, COUNT(e.id) AS count
      FROM people p
      LEFT JOIN events e ON e.buyer_person_id = p.id
      WHERE p.active = 1
      GROUP BY p.id
      ORDER BY count ASC, p.id ASC
    `
    )
    .all() as Array<{ id: number; count: number }>;

  if (rows.length === 0) return people.map((person) => person.id);
  const minimum = Math.min(...rows.map((row) => row.count));
  return rows.filter((row) => row.count === minimum).map((row) => row.id);
}

function getStats(people: Person[], pastries: Pastry[]) {
  const eventCount = (db.prepare('SELECT COUNT(*) AS count FROM events').get() as RowCount).count;
  const totals = db
    .prepare(
      `
      SELECT
        COALESCE(SUM(total_cost_cents), 0) AS totalCostCents,
        COALESCE((SELECT SUM(quantity) FROM event_items), 0) AS totalBrought,
        COALESCE((SELECT SUM(quantity) FROM consumptions), 0) AS totalEaten
      FROM events
    `
    )
    .get() as { totalCostCents: number; totalBrought: number; totalEaten: number };

  const broughtByPerson = db
    .prepare(
      `
      SELECT p.id, COALESCE(COUNT(e.id), 0) AS broughtCount
      FROM people p
      LEFT JOIN events e ON e.buyer_person_id = p.id
      GROUP BY p.id
    `
    )
    .all() as Array<{ id: number; broughtCount: number }>;

  const eatenByPerson = db
    .prepare(
      `
      SELECT person_id AS id, COALESCE(SUM(quantity), 0) AS eatenCount
      FROM consumptions
      GROUP BY person_id
    `
    )
    .all() as Array<{ id: number; eatenCount: number }>;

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

  const broughtByPastry = db
    .prepare('SELECT pastry_id AS id, COALESCE(SUM(quantity), 0) AS broughtCount FROM event_items GROUP BY pastry_id')
    .all() as Array<{ id: number; broughtCount: number }>;
  const eatenByPastry = db
    .prepare('SELECT pastry_id AS id, COALESCE(SUM(quantity), 0) AS eatenCount FROM consumptions GROUP BY pastry_id')
    .all() as Array<{ id: number; eatenCount: number }>;

  const pastryStats = pastries.map((pastry) => ({
    id: pastry.id,
    name: pastry.name,
    color: pastry.color,
    broughtCount: broughtByPastry.find((row) => row.id === pastry.id)?.broughtCount ?? 0,
    eatenCount: eatenByPastry.find((row) => row.id === pastry.id)?.eatenCount ?? 0
  }));

  const recentEvents = db
    .prepare(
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
    )
    .all() as RecentEvent[];

  const favoritePastry =
    pastryStats
      .filter((pastry) => pastry.eatenCount > 0 || pastry.broughtCount > 0)
      .sort((a, b) => b.eatenCount + b.broughtCount - (a.eatenCount + a.broughtCount))[0] ?? null;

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
  const date = new Date();
  const day = date.getDay();
  const daysUntilTuesday = (2 - day + 7) % 7;
  date.setDate(date.getDate() + daysUntilTuesday);
  return date.toISOString().slice(0, 10);
}

function requiredString(formData: FormData, key: string) {
  const value = formData.get(key);
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Champ obligatoire manquant: ${key}`);
  }
  return value.trim();
}

function optionalString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function requiredNumber(formData: FormData, key: string) {
  const value = Number(formData.get(key));
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Nombre obligatoire invalide: ${key}`);
  }
  return value;
}

function optionalNumber(formData: FormData, key: string) {
  const value = Number(String(formData.get(key) ?? '').replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
}
