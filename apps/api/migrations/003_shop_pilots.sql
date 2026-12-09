CREATE TABLE shop_pilot_snapshots (
  id uuid PRIMARY KEY,
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  fingerprint text NOT NULL,
  actor text NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  totals jsonb NOT NULL,
  records jsonb NOT NULL,
  UNIQUE (platform,shop,fingerprint)
);
