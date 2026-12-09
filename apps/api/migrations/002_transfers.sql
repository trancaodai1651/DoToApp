CREATE TABLE stock_transfers (
  id uuid PRIMARY KEY, sku text NOT NULL REFERENCES stock,
  source_platform text NOT NULL, source_shop text NOT NULL, destination_platform text NOT NULL, destination_shop text NOT NULL,
  quantity integer NOT NULL CHECK(quantity>0), state text NOT NULL CHECK(state IN ('SOURCE_PENDING','IN_TRANSFER','DONE','CANCELLED')),
  blocked boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((source_platform,source_shop)<>(destination_platform,destination_shop))
);
CREATE INDEX stock_transfers_active ON stock_transfers(sku) WHERE state IN ('SOURCE_PENDING','IN_TRANSFER');
CREATE TABLE periodic_maintenance (
  task text PRIMARY KEY, last_run timestamptz NOT NULL
);
