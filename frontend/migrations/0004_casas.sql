-- Canje por casa: cada participante (una casa del condominio, o un niño) tiene "units" cupos.
-- El cupo de cada producto es qty_per_person × units. La casa puede tener un teléfono para
-- invitarla por WhatsApp con su link personal.
ALTER TABLE vale_participants ADD COLUMN units INTEGER NOT NULL DEFAULT 1;
ALTER TABLE vale_participants ADD COLUMN phone TEXT;
ALTER TABLE vale_participants ADD COLUMN invited_at TEXT;
ALTER TABLE vale_participants ADD COLUMN opened_at TEXT;
ALTER TABLE vale_participants ADD COLUMN other_device_at TEXT;
