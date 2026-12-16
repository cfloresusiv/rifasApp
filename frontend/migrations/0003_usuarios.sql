-- Ingreso con usuario y contraseña para administrar vales, catálogo y topes por evento.
CREATE TABLE IF NOT EXISTS vale_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'organizer',
  pass_hash TEXT NOT NULL,
  pass_salt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS vale_sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES vale_users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vale_sessions_user ON vale_sessions(user_id);
CREATE TABLE IF NOT EXISTS vale_invites (
  code_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  used_by TEXT
);
CREATE TABLE IF NOT EXISTS vale_login_attempts (
  username TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vale_catalog (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vale_catalog_kind ON vale_catalog(kind, position);
ALTER TABLE vale_events ADD COLUMN owner_user_id TEXT;
ALTER TABLE vale_events ADD COLUMN per_device_limit INTEGER;
ALTER TABLE vale_events ADD COLUMN event_type TEXT;
CREATE INDEX IF NOT EXISTS idx_vale_events_owner ON vale_events(owner_user_id);
INSERT OR IGNORE INTO vale_catalog (id, kind, name, emoji, position, created_at) VALUES
  ('p-helado', 'product', 'Helado', '🍦', 0, '2026-12-16T00:00:00Z'),
  ('p-dulce', 'product', 'Dulce', '🍭', 1, '2026-12-16T00:00:00Z'),
  ('p-jugo', 'product', 'Jugo', '🧃', 2, '2026-12-16T00:00:00Z'),
  ('p-completo', 'product', 'Completo', '🌭', 3, '2026-12-16T00:00:00Z'),
  ('p-regalo', 'product', 'Regalo', '🎁', 4, '2026-12-16T00:00:00Z'),
  ('t-navidad', 'type', 'Fiesta de Navidad', '🎄', 0, '2026-12-16T00:00:00Z'),
  ('t-cumple', 'type', 'Cumpleaños', '🎂', 1, '2026-12-16T00:00:00Z'),
  ('t-paseo', 'type', 'Paseo de curso', '🚌', 2, '2026-12-16T00:00:00Z'),
  ('t-kermes', 'type', 'Kermés', '🎪', 3, '2026-12-16T00:00:00Z'),
  ('t-fin', 'type', 'Fin de año', '🎓', 4, '2026-12-16T00:00:00Z');
