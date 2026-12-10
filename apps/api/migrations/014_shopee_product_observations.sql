CREATE TABLE shop_shopee_observations (LIKE shop_tiktok_observations INCLUDING ALL);
ALTER TABLE shop_shopee_observations ADD CHECK (module='PRODUCTS');

CREATE INDEX shop_shopee_browser_due ON shop_browser_sessions(owner_node,pilot_due_at)
  WHERE platform='SHOPEE' AND state='REVIEW';

CREATE INDEX shop_tiktok_product_recent ON shop_tiktok_observations(shop,observed_at DESC,remote_id) WHERE module='PRODUCTS';
CREATE INDEX shop_shopee_product_recent ON shop_shopee_observations(shop,observed_at DESC,remote_id) WHERE module='PRODUCTS';
