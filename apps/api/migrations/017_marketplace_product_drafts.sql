CREATE TABLE marketplace_product_drafts (
  id uuid PRIMARY KEY,
  actor text NOT NULL REFERENCES accounts,
  title text NOT NULL,
  description text NOT NULL,
  seller_sku text,
  price_vnd integer NOT NULL CHECK (price_vnd > 0),
  quantity integer NOT NULL CHECK (quantity >= 0),
  images jsonb NOT NULL,
  request_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketplace_product_drafts_actor ON marketplace_product_drafts(actor,created_at DESC,id);

CREATE TABLE marketplace_product_draft_targets (
  draft_id uuid NOT NULL REFERENCES marketplace_product_drafts ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  PRIMARY KEY(draft_id,platform,shop)
);
