CREATE TABLE marketplace_order_exports (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  placed_at timestamptz,
  status text,
  state text NOT NULL,
  shipments jsonb NOT NULL DEFAULT '[]'::jsonb,
  milestones jsonb NOT NULL DEFAULT '[]'::jsonb,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(platform,shop,order_id)
);
CREATE INDEX marketplace_order_exports_placed ON marketplace_order_exports(placed_at DESC NULLS LAST,platform,shop,order_id);

CREATE TABLE marketplace_order_observed_states (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL,
  order_id text NOT NULL,
  seen_at timestamptz NOT NULL,
  state text NOT NULL,
  status text NOT NULL,
  PRIMARY KEY(platform,shop,order_id,seen_at,state,status)
);

CREATE FUNCTION record_marketplace_order_state() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  order_state text := COALESCE(NEW.data->>'orderState','UNKNOWN');
  order_status text := COALESCE(NEW.data->>'status','');
BEGIN
  IF order_state='UNKNOWN' AND order_status='' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND order_state=COALESCE(OLD.data->>'orderState','UNKNOWN')
    AND order_status=COALESCE(OLD.data->>'status','') THEN RETURN NEW; END IF;
  INSERT INTO marketplace_order_observed_states(platform,shop,order_id,seen_at,state,status)
  VALUES(TG_ARGV[0],NEW.shop,NEW.remote_id,NEW.observed_at,order_state,order_status) ON CONFLICT DO NOTHING;
  RETURN NEW;
END
$$;

CREATE TRIGGER tiktok_order_state AFTER INSERT OR UPDATE OF data,observed_at ON shop_tiktok_observations
  FOR EACH ROW WHEN (NEW.module='ORDERS') EXECUTE FUNCTION record_marketplace_order_state('TIKTOK_SHOP');
CREATE TRIGGER shopee_order_state AFTER INSERT OR UPDATE OF data,observed_at ON shop_shopee_observations
  FOR EACH ROW WHEN (NEW.module='ORDERS') EXECUTE FUNCTION record_marketplace_order_state('SHOPEE');

INSERT INTO marketplace_order_observed_states(platform,shop,order_id,seen_at,state,status)
SELECT platform,shop,remote_id,observed_at,COALESCE(data->>'orderState','UNKNOWN'),COALESCE(data->>'status','')
FROM marketplace_observations WHERE module='ORDERS' AND (data ? 'status' OR data->>'orderState'<>'UNKNOWN')
ON CONFLICT DO NOTHING;

CREATE VIEW marketplace_order_overview AS
WITH orders AS (SELECT * FROM marketplace_observations WHERE module='ORDERS'),
returns AS (SELECT * FROM marketplace_observations WHERE module='AFTER_SALES'),
observations AS (
  SELECT platform,shop,remote_id AS order_id,o.data->>'status' AS status,o.data->>'orderState' AS state,
    r.data->'afterSales' AS after_sales,o.observed_at AS order_seen_at,GREATEST(o.observed_at,r.observed_at) AS observed_at
  FROM orders o FULL JOIN returns r USING(platform,shop,remote_id)
)
SELECT platform,shop,order_id,
  CASE WHEN x.use_export THEN e.status ELSE o.status END AS status,
  COALESCE(CASE WHEN x.use_export THEN e.state ELSE o.state END,'UNKNOWN') AS state,
  o.after_sales,COALESCE(o.observed_at,e.imported_at) AS observed_at,e.placed_at,
  COALESCE(e.shipments,'[]'::jsonb) AS shipments,COALESCE(e.milestones,'[]'::jsonb) AS milestones
FROM observations o FULL JOIN marketplace_order_exports e USING(platform,shop,order_id)
CROSS JOIN LATERAL (SELECT e.order_id IS NOT NULL AND (o.order_seen_at IS NULL OR (e.state<>'UNKNOWN' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(e.milestones) step WHERE step->>'kind' IN ('SHIPPED','DELIVERED','CANCELLED')
    AND (step->>'at')::timestamptz>o.order_seen_at))) AS use_export) x;
