BEGIN;
ALTER TABLE farm.printers ADD COLUMN IF NOT EXISTS dashboard_managed boolean NOT NULL DEFAULT false;
ALTER TABLE farm.printers ADD COLUMN IF NOT EXISTS camera_enabled boolean NOT NULL DEFAULT false;
INSERT INTO farm.migrations(version) VALUES(2) ON CONFLICT DO NOTHING;
COMMIT;
