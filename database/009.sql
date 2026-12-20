BEGIN;
CREATE TABLE IF NOT EXISTS farm.orca_hosts (
  account_name text NOT NULL,
  printer text NOT NULL REFERENCES farm.printers(id),
  key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  credential_hash text NOT NULL CHECK (credential_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_name, printer)
);
INSERT INTO farm.migrations(version) VALUES(9) ON CONFLICT DO NOTHING;
COMMIT;
