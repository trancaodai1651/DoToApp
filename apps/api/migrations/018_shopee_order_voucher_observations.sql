ALTER TABLE shop_shopee_observations DROP CONSTRAINT shop_shopee_observations_module_check;
ALTER TABLE shop_shopee_observations DROP CONSTRAINT shop_tiktok_observations_module_check;
ALTER TABLE shop_shopee_observations ADD CHECK (module IN ('PRODUCTS','ORDERS','VOUCHERS'));
