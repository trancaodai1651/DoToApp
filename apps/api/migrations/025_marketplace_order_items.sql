CREATE TABLE marketplace_order_items (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  items jsonb NOT NULL CHECK (jsonb_typeof(items)='array'),
  observed_at timestamptz NOT NULL,
  PRIMARY KEY(platform,shop,order_id)
);

WITH quantities AS (
  SELECT s.id,s.platform,s.shop,s.observed_at,r->>'order' AS order_id,r->>'sku' AS sku,
    sum((r->>'units')::int)::int AS quantity
  FROM shop_pilot_snapshots s CROSS JOIN LATERAL jsonb_array_elements(s.records) r
  GROUP BY s.id,s.platform,s.shop,s.observed_at,r->>'order',r->>'sku'
), orders AS (
  SELECT id,platform,shop,order_id,observed_at,
    jsonb_agg(jsonb_build_object('sku',sku,'quantity',quantity) ORDER BY sku) AS items
  FROM quantities GROUP BY id,platform,shop,order_id,observed_at
)
INSERT INTO marketplace_order_items(platform,shop,order_id,items,observed_at)
SELECT DISTINCT ON (platform,shop,order_id) platform,shop,order_id,items,observed_at
FROM orders ORDER BY platform,shop,order_id,observed_at DESC,id DESC;
