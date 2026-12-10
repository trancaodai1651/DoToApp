CREATE VIEW marketplace_observations AS
  SELECT 'TIKTOK_SHOP'::text AS platform,shop,module,remote_id,data,observed_at FROM shop_tiktok_observations
  UNION ALL
  SELECT 'SHOPEE'::text AS platform,shop,module,remote_id,data,observed_at FROM shop_shopee_observations;

CREATE TABLE catalog_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text REFERENCES stock,
  actor text NOT NULL REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE catalog_group_members (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  product text NOT NULL,
  group_id uuid NOT NULL REFERENCES catalog_groups ON DELETE CASCADE,
  PRIMARY KEY(platform,shop,product),
  UNIQUE(group_id,platform,shop)
);

CREATE TABLE order_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(platform,shop,order_id)
);
CREATE INDEX order_notices_recent ON order_notices(created_at DESC,id);
CREATE TABLE order_notice_reads (
  login text NOT NULL REFERENCES accounts,
  notice_id uuid NOT NULL REFERENCES order_notices ON DELETE CASCADE,
  PRIMARY KEY(login,notice_id)
);
