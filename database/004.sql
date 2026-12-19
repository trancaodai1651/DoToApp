BEGIN;
ALTER TABLE farm.printers ADD COLUMN IF NOT EXISTS lan_config_enc text;
INSERT INTO farm.migrations(version) VALUES(4) ON CONFLICT DO NOTHING;
COMMIT;
