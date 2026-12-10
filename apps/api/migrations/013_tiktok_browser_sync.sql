ALTER TABLE shop_browser_sessions
  ADD COLUMN pilot_due_at timestamptz DEFAULT now(),
  ADD COLUMN pilot_lease_until timestamptz,
  ADD COLUMN pilot_job uuid,
  ADD COLUMN pilot_attempt_at timestamptz,
  ADD COLUMN pilot_shop text,
  ADD COLUMN pilot_status text CHECK (pilot_status IN
    ('RUNNING','PARTIAL','NEEDS_PROFILE','NEEDS_LOGIN','WRONG_SHOP','UI_CHANGED','RETRY','DENIED')),
  ADD COLUMN pilot_modules jsonb NOT NULL DEFAULT '{}';

CREATE INDEX shop_tiktok_browser_due ON shop_browser_sessions(owner_node,pilot_due_at)
  WHERE platform='TIKTOK_SHOP' AND state='REVIEW';

CREATE TABLE shop_tiktok_observations (
  shop text NOT NULL,
  module text NOT NULL CHECK (module IN ('PRODUCTS','ORDERS')),
  remote_id text NOT NULL,
  data jsonb NOT NULL,
  observed_at timestamptz NOT NULL,
  PRIMARY KEY (shop,module,remote_id)
);
