CREATE TABLE marketplace_carrier_tracking (
  platform text NOT NULL,
  shop text NOT NULL,
  order_id text NOT NULL,
  tracking_code text NOT NULL,
  events jsonb NOT NULL CHECK (jsonb_typeof(events)='array'),
  checked_at timestamptz NOT NULL,
  PRIMARY KEY(platform,shop,order_id,tracking_code),
  FOREIGN KEY(platform,shop,order_id) REFERENCES marketplace_order_exports(platform,shop,order_id) ON DELETE CASCADE
);
