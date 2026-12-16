-- QR único por evento: cada familia escanea el afiche, elige a su hijo y canjea desde su teléfono.
ALTER TABLE vale_events ADD COLUMN public_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_vale_events_public_code ON vale_events(public_code);
ALTER TABLE vale_redemptions ADD COLUMN device_id TEXT;
CREATE INDEX IF NOT EXISTS idx_vale_redemptions_device ON vale_redemptions(event_id, device_id);
