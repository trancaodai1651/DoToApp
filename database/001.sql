BEGIN;
CREATE SCHEMA IF NOT EXISTS farm;
CREATE TABLE IF NOT EXISTS farm.printers (
 id text PRIMARY KEY, name text NOT NULL, model text NOT NULL, group_name text NOT NULL,
 enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS farm.events (
 seq bigserial PRIMARY KEY, event_id uuid UNIQUE NOT NULL, printer text NOT NULL REFERENCES farm.printers,
 observed timestamptz NOT NULL, payload jsonb NOT NULL, received timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS farm_latest ON farm.events(printer,observed DESC,seq DESC);
CREATE TABLE IF NOT EXISTS farm.audit (
 id bigserial PRIMARY KEY, actor text NOT NULL, printer text, job text, action text NOT NULL,
 created timestamptz DEFAULT now(), previous text, following text, result text NOT NULL, source text NOT NULL
);
CREATE TABLE IF NOT EXISTS farm.spools (
 sku text PRIMARY KEY, material text NOT NULL, initial_g numeric NOT NULL CHECK(initial_g>0),
 remaining_g numeric NOT NULL CHECK(remaining_g>=0 AND remaining_g<=initial_g),
 price numeric NOT NULL CHECK(price>=0), low_g numeric NOT NULL CHECK(low_g>=0)
);
CREATE TABLE IF NOT EXISTS farm.batches (
 id uuid PRIMARY KEY, sku text NOT NULL, spool text NOT NULL REFERENCES farm.spools, grams numeric NOT NULL CHECK(grams>0),
 good integer NOT NULL CHECK(good>=0), failed integer NOT NULL CHECK(failed>=0), skipped integer NOT NULL CHECK(skipped>=0),
 cost numeric NOT NULL CHECK(cost>=0), details jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS farm_batch_sku ON farm.batches(sku,created DESC);
CREATE TABLE IF NOT EXISTS farm.maintenance (
 id uuid PRIMARY KEY, printer text NOT NULL REFERENCES farm.printers, task text NOT NULL, due date NOT NULL,
 finished timestamptz, expense numeric CHECK(expense>=0)
);
CREATE TABLE IF NOT EXISTS farm.migrations(version int PRIMARY KEY, applied timestamptz DEFAULT now());
INSERT INTO farm.migrations(version) VALUES(1) ON CONFLICT DO NOTHING;
COMMIT;
