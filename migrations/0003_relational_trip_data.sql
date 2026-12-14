ALTER TABLE gear_items ADD COLUMN category TEXT NOT NULL DEFAULT 'Ogólne';
ALTER TABLE gear_items RENAME COLUMN packed TO is_packed;

CREATE TABLE IF NOT EXISTS train_legs (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('outbound', 'return', 'transfer')),
  from_station TEXT NOT NULL,
  to_station TEXT NOT NULL,
  departure_time TEXT NOT NULL,
  arrival_time TEXT NOT NULL,
  carrier TEXT NOT NULL,
  ticket_url TEXT NOT NULL DEFAULT '',
  regular_ticket_price REAL NOT NULL DEFAULT 0 CHECK (regular_ticket_price >= 0),
  bike_ticket_price REAL NOT NULL DEFAULT 0 CHECK (bike_ticket_price >= 0),
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS campsites (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL DEFAULT '',
  price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (trip_id, day_number)
);

CREATE INDEX IF NOT EXISTS idx_train_legs_trip ON train_legs(trip_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_campsites_trip ON campsites(trip_id, day_number);
