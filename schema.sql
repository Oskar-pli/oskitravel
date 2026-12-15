PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS images (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pomysl', 'planowanie', 'zaklepane')),
  category TEXT NOT NULL CHECK (category IN ('objazdowka', 'city-break')),
  start_date TEXT,
  end_date TEXT,
  summary TEXT NOT NULL,
  cover_url TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT '',
  destination TEXT NOT NULL DEFAULT '',
  distance_km INTEGER NOT NULL DEFAULT 0,
  elevation_gain_m INTEGER NOT NULL DEFAULT 0,
  surface_type TEXT NOT NULL DEFAULT 'Mix' CHECK (surface_type IN ('Asfalt', 'Szuter', 'Mix')),
  komoot_url TEXT NOT NULL DEFAULT '',
  train_legs_json TEXT NOT NULL DEFAULT '[]',
  days INTEGER NOT NULL DEFAULT 1,
  transport TEXT NOT NULL DEFAULT 'Samochód',
  quote_json TEXT NOT NULL DEFAULT '{}',
  trip_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('jadę', 'może', 'odpada')),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (trip_id, nickname)
);

CREATE TABLE IF NOT EXISTS date_votes (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  date_option TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (trip_id, nickname)
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1200),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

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

CREATE TABLE IF NOT EXISTS gear_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  category TEXT NOT NULL DEFAULT 'Ogólne',
  claimed_by TEXT,
  is_packed INTEGER NOT NULL DEFAULT 0 CHECK (is_packed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (trip_id, name)
);

CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status, category);
CREATE INDEX IF NOT EXISTS idx_votes_trip ON votes(trip_id);
CREATE INDEX IF NOT EXISTS idx_comments_trip ON comments(trip_id, created_at);
CREATE INDEX IF NOT EXISTS idx_train_legs_trip ON train_legs(trip_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_campsites_trip ON campsites(trip_id, day_number);
CREATE INDEX IF NOT EXISTS idx_gear_trip ON gear_items(trip_id, created_at);
