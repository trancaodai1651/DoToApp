BEGIN;
CREATE TABLE IF NOT EXISTS farm.printer_rules (
  printer_id TEXT PRIMARY KEY REFERENCES farm.printers(id) ON DELETE CASCADE,
  filament_runout TEXT NOT NULL DEFAULT 'AUTO_PAUSE',
  ai_detachment TEXT NOT NULL DEFAULT 'WARN_CONFIRM',
  camera_lost TEXT NOT NULL DEFAULT 'WARN_ONLY',
  printer_offline TEXT NOT NULL DEFAULT 'WARN_ONLY',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farm.printer_spools (
  printer_id TEXT NOT NULL REFERENCES farm.printers(id) ON DELETE CASCADE,
  slot_id TEXT NOT NULL,
  material TEXT NOT NULL DEFAULT 'PLA',
  profile TEXT NOT NULL DEFAULT 'Tiêu chuẩn',
  color_name TEXT NOT NULL DEFAULT 'Trắng',
  color_hex TEXT NOT NULL DEFAULT '#E5E7EB',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (printer_id, slot_id)
);

CREATE INDEX IF NOT EXISTS audit_printer_created_idx ON farm.audit(printer, created DESC);
INSERT INTO farm.migrations(version) VALUES(6) ON CONFLICT DO NOTHING;
COMMIT;
