BEGIN;
CREATE TABLE IF NOT EXISTS farm.account_credentials (
  name text PRIMARY KEY,
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO farm.migrations(version) VALUES(3) ON CONFLICT DO NOTHING;
COMMIT;
