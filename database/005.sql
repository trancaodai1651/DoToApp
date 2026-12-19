BEGIN;
CREATE TABLE IF NOT EXISTS farm.models (
 id text PRIMARY KEY,
 sku text NOT NULL,
 name text NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 file_name text NOT NULL,
 file_bytes bigint NOT NULL DEFAULT 1048576 CHECK(file_bytes>0 AND file_bytes<=268435456),
 target_model text NOT NULL DEFAULT 'Creator 5 Pro',
 material text NOT NULL,
 nozzle_mm numeric NOT NULL DEFAULT 0.4,
 layer_mm numeric NOT NULL DEFAULT 0.16,
 parts_per_plate integer NOT NULL DEFAULT 1 CHECK(parts_per_plate>=1 AND parts_per_plate<=500),
 grams_estimate numeric NOT NULL DEFAULT 0 CHECK(grams_estimate>=0),
 print_minutes integer NOT NULL DEFAULT 60 CHECK(print_minutes>=1),
 split_objects boolean NOT NULL DEFAULT true,
 notes text NOT NULL DEFAULT '',
 created_by text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS farm.print_queue (
 id uuid PRIMARY KEY,
 batch_code text UNIQUE NOT NULL,
 model_id text REFERENCES farm.models(id) ON DELETE SET NULL,
 sku text NOT NULL,
 product_name text NOT NULL,
 quantity integer NOT NULL CHECK(quantity>0 AND quantity<=10000),
 printer_id text REFERENCES farm.printers(id) ON DELETE SET NULL,
 material text NOT NULL DEFAULT '',
 spool_sku text REFERENCES farm.spools(sku) ON DELETE SET NULL,
 grams_needed numeric NOT NULL DEFAULT 0 CHECK(grams_needed>=0),
 status text NOT NULL DEFAULT 'PENDING_CONFIRM',
 bed_checked boolean NOT NULL DEFAULT false,
 good_count integer NOT NULL DEFAULT 0 CHECK(good_count>=0),
 skipped_count integer NOT NULL DEFAULT 0 CHECK(skipped_count>=0),
 failed_count integer NOT NULL DEFAULT 0 CHECK(failed_count>=0),
 stocked boolean NOT NULL DEFAULT false,
 parent_batch_id uuid REFERENCES farm.print_queue(id) ON DELETE SET NULL,
 notes text NOT NULL DEFAULT '',
 created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS farm_queue_status ON farm.print_queue(status,created_at ASC);
CREATE TABLE IF NOT EXISTS farm.alerts (
 id uuid PRIMARY KEY,
 printer_id text NOT NULL REFERENCES farm.printers(id) ON DELETE CASCADE,
 job text,
 code text NOT NULL,
 title text NOT NULL,
 detail text NOT NULL DEFAULT '',
 severity text NOT NULL DEFAULT 'WARN',
 ai_mode text NOT NULL DEFAULT 'ADVISORY_ONLY',
 status text NOT NULL DEFAULT 'OPEN',
 acknowledged_by text,
 acknowledged_at timestamptz,
 resolved_by text,
 resolved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS farm_alerts_open ON farm.alerts(printer_id,status,created_at DESC);
INSERT INTO farm.migrations(version) VALUES(5) ON CONFLICT DO NOTHING;
COMMIT;
