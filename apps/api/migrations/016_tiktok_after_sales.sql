ALTER TABLE shop_tiktok_observations DROP CONSTRAINT shop_tiktok_observations_module_check;
ALTER TABLE shop_tiktok_observations ADD CHECK (module IN ('PRODUCTS','ORDERS','AFTER_SALES'));
