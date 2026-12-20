BEGIN;
CREATE TABLE IF NOT EXISTS farm.model_files (
 id uuid PRIMARY KEY,
 model_id text NOT NULL REFERENCES farm.models(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('source','ready')),
 name text NOT NULL,
 data bytea NOT NULL CHECK(octet_length(data) BETWEEN 1 AND 33554432),
 digest text NOT NULL,
 settings jsonb NOT NULL,
 created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(model_id,kind,digest,settings)
);
CREATE INDEX IF NOT EXISTS model_files_recent ON farm.model_files(model_id,created_at DESC);
INSERT INTO farm.migrations(version) VALUES(7) ON CONFLICT DO NOTHING;
COMMIT;
