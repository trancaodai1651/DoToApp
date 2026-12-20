BEGIN;
CREATE TABLE IF NOT EXISTS farm.orca_presets (
 account_name text PRIMARY KEY,
 snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object' AND octet_length(snapshot::text) <= 5242880),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE farm.model_files DROP CONSTRAINT IF EXISTS model_files_data_check;
ALTER TABLE farm.model_files ADD CONSTRAINT model_files_data_check CHECK (
  octet_length(data) BETWEEN 1 AND CASE WHEN kind='source' AND lower(name) LIKE '%.3mf' THEN 100663296 ELSE 33554432 END
);
INSERT INTO farm.migrations(version) VALUES(8) ON CONFLICT DO NOTHING;
COMMIT;
