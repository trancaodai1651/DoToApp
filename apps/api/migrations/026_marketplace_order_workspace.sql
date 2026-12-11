CREATE TABLE marketplace_order_context (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  summary jsonb NOT NULL CHECK (jsonb_typeof(summary)='object'),
  observed_at timestamptz NOT NULL,
  PRIMARY KEY(platform,shop,order_id)
);

CREATE TABLE marketplace_order_notes (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  id uuid NOT NULL,
  actor text NOT NULL REFERENCES accounts(login),
  note text NOT NULL CHECK (length(note) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(platform,shop,order_id,id)
);
CREATE INDEX marketplace_order_notes_recent ON marketplace_order_notes(platform,shop,order_id,created_at DESC,id);
