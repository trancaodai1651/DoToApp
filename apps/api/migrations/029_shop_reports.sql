CREATE TABLE shop_reports (
  id uuid PRIMARY KEY,
  platform text NOT NULL CHECK (platform IN ('TIKTOK_SHOP','SHOPEE')),
  kind text NOT NULL CHECK (kind IN ('FLASH_SALE','ADS')),
  shop text NOT NULL,
  period_from date NOT NULL,
  period_to date NOT NULL CHECK (period_to >= period_from),
  fingerprint char(64) NOT NULL,
  actor text NOT NULL REFERENCES accounts(login),
  imported_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'array'),
  UNIQUE (platform,kind,shop,period_from,period_to,fingerprint)
);

CREATE INDEX shop_reports_kind_imported_at ON shop_reports(kind,imported_at DESC,id DESC);
