ALTER TABLE trips ADD COLUMN origin TEXT NOT NULL DEFAULT '';
ALTER TABLE trips ADD COLUMN destination TEXT NOT NULL DEFAULT '';
ALTER TABLE trips ADD COLUMN elevation_gain_m INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN surface_type TEXT NOT NULL DEFAULT 'Mix' CHECK (surface_type IN ('Asfalt', 'Szuter', 'Mix'));
ALTER TABLE trips ADD COLUMN komoot_url TEXT NOT NULL DEFAULT '';
ALTER TABLE trips ADD COLUMN train_legs_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS gear_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  claimed_by TEXT,
  packed INTEGER NOT NULL DEFAULT 0 CHECK (packed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (trip_id, name)
);

CREATE INDEX IF NOT EXISTS idx_gear_trip ON gear_items(trip_id, created_at);
