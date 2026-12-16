-- Módulo de vales USIV: un vale por participante, canje de un solo uso por producto.
CREATE TABLE IF NOT EXISTS vale_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  org_name TEXT,
  event_date TEXT,
  admin_key_hash TEXT NOT NULL,
  staff_key_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vale_products (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES vale_events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🎁',
  qty_per_person INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_vale_products_event ON vale_products(event_id);

CREATE TABLE IF NOT EXISTS vale_participants (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES vale_events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  group_name TEXT,
  token TEXT NOT NULL UNIQUE,
  print_code TEXT NOT NULL,
  qr_key TEXT NOT NULL,
  device_id TEXT,
  device_bound_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  UNIQUE (event_id, print_code)
);
CREATE INDEX IF NOT EXISTS idx_vale_participants_event ON vale_participants(event_id);

CREATE TABLE IF NOT EXISTS vale_redemptions (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES vale_events(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL REFERENCES vale_participants(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES vale_products(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  station TEXT,
  created_at TEXT NOT NULL,
  undone_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_vale_redemptions_event ON vale_redemptions(event_id, created_at);
CREATE INDEX IF NOT EXISTS idx_vale_redemptions_participant ON vale_redemptions(participant_id, product_id);
