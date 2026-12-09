CREATE TABLE shop_browser_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL REFERENCES accounts(login),
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  owner_node text NOT NULL,
  state text NOT NULL DEFAULT 'LOGIN' CHECK (state IN ('LOGIN','REVIEW')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '20 minutes',
  sealed_state bytea,
  UNIQUE (actor,platform),
  CHECK ((state='REVIEW') = (sealed_state IS NOT NULL))
);
CREATE INDEX shop_browser_expiry ON shop_browser_sessions(expires_at);
