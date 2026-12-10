ALTER TABLE shop_browser_sessions DROP CONSTRAINT shop_browser_sessions_pilot_status_check;
ALTER TABLE shop_browser_sessions ADD CONSTRAINT shop_browser_sessions_pilot_status_check CHECK (pilot_status IN
  ('RUNNING','PARTIAL','NEEDS_PROFILE','NEEDS_LOGIN','WRONG_SHOP','UI_CHANGED','RETRY','DENIED','VERIFY','SELLER_ERROR'));
-- Fixed labels and counters from the last pilot run. Never URLs, query strings, shop data or credentials.
ALTER TABLE shop_browser_sessions ADD COLUMN pilot_diagnostic jsonb;
