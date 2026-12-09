CREATE TABLE accounts (
  login text PRIMARY KEY, password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('ADMIN','OPERATOR','VIEWER')), active boolean NOT NULL DEFAULT true
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY, login text NOT NULL REFERENCES accounts,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE login_limits (
  bucket text PRIMARY KEY, attempts integer NOT NULL, window_at timestamptz NOT NULL
);
CREATE TABLE audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL,
  action text NOT NULL, subject text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stock (
  sku text PRIMARY KEY, name text NOT NULL, warehouse text NOT NULL, unit text NOT NULL,
  cost bigint CHECK (cost >= 0), on_hand integer NOT NULL CHECK (on_hand >= 0),
  safety integer NOT NULL CHECK (safety >= 0), held_orders integer NOT NULL DEFAULT 0 CHECK (held_orders >= 0),
  held_campaigns integer NOT NULL DEFAULT 0 CHECK (held_campaigns >= 0),
  in_transfer integer NOT NULL DEFAULT 0 CHECK (in_transfer >= 0), version integer NOT NULL DEFAULT 1
);
CREATE TABLE bom (
  sku text NOT NULL REFERENCES stock, component text NOT NULL REFERENCES stock,
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (sku, component), CHECK (sku <> component)
);
CREATE TABLE mappings (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')), shop text NOT NULL,
  product text NOT NULL, variant text NOT NULL, sku text NOT NULL REFERENCES stock,
  PRIMARY KEY(platform, shop, product, variant)
);
CREATE TABLE allocations (
  sku text NOT NULL REFERENCES stock, platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  shop text NOT NULL, free integer NOT NULL CHECK (free >= 0), PRIMARY KEY(sku, platform, shop)
);
CREATE TABLE shop_orders (
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')), shop text NOT NULL, order_id text NOT NULL,
  state text NOT NULL CHECK (state IN ('OPEN','SHIPPED','CANCELLED')),
  payload_hash text NOT NULL, lines jsonb NOT NULL, reserved jsonb NOT NULL,
  updated_at timestamptz NOT NULL, observed_at timestamptz NOT NULL, returned_at timestamptz,
  PRIMARY KEY(platform, shop, order_id)
);
CREATE INDEX order_observations ON shop_orders(observed_at DESC);
CREATE TABLE import_watermarks (
  platform text NOT NULL, shop text NOT NULL, max_updated_at timestamptz NOT NULL,
  last_observed_at timestamptz NOT NULL, PRIMARY KEY(platform, shop)
);
CREATE TABLE jobs (
  id uuid PRIMARY KEY, kind text NOT NULL,
  state text NOT NULL CHECK (state IN ('READY','RUNNING','SUBMITTING','VERIFYING','SUCCEEDED',
    'RETRYABLE','FAILED','WAITING_FOR_HUMAN','WAITING_FOR_RESOURCE','NEEDS_RECONCILIATION')),
  actor text NOT NULL REFERENCES accounts, dedupe text NOT NULL UNIQUE, payload jsonb NOT NULL, result jsonb,
  attempts integer NOT NULL DEFAULT 0, owner text, lease_token uuid, lease_until timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_ready ON jobs(available_at, created_at) WHERE state IN ('READY','RETRYABLE');
CREATE INDEX jobs_running ON jobs(lease_until) WHERE state = 'RUNNING';
CREATE TABLE proposals (
  id uuid PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('CAMPAIGN','PROFIT','ADS','SEO','CONTENT')),
  state text NOT NULL CHECK (state IN ('DRAFT','APPROVED_FOR_HANDOFF','CANCELLED','RECORDED')),
  actor text NOT NULL REFERENCES accounts, input jsonb NOT NULL, result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ai_providers (
  id text PRIMARY KEY, config jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
