-- Classify statuses that were previously stored as UNKNOWN without changing when the status was seen.
WITH corrected AS (
  DELETE FROM marketplace_order_observed_states
  WHERE state='UNKNOWN' AND lower(btrim(status)) ~ '^[đĐ]ang chờ (vận chuyển|gửi hàng)($|[[:space:]])'
  RETURNING platform,shop,order_id,seen_at,status
)
INSERT INTO marketplace_order_observed_states(platform,shop,order_id,seen_at,state,status)
SELECT platform,shop,order_id,seen_at,'PENDING_SHIPMENT',status FROM corrected
ON CONFLICT DO NOTHING;

UPDATE shop_tiktok_observations
SET data=jsonb_set(data,'{orderState}','"PENDING_SHIPMENT"'::jsonb)
WHERE module='ORDERS' AND COALESCE(data->>'orderState','UNKNOWN')='UNKNOWN'
  AND lower(btrim(data->>'status')) ~ '^[đĐ]ang chờ (vận chuyển|gửi hàng)($|[[:space:]])';

UPDATE shop_shopee_observations
SET data=jsonb_set(data,'{orderState}','"PENDING_SHIPMENT"'::jsonb)
WHERE module='ORDERS' AND COALESCE(data->>'orderState','UNKNOWN')='UNKNOWN'
  AND lower(btrim(data->>'status')) ~ '^[đĐ]ang chờ (vận chuyển|gửi hàng)($|[[:space:]])';

UPDATE marketplace_order_exports SET state='PENDING_SHIPMENT'
WHERE state='UNKNOWN' AND lower(btrim(status)) ~ '^[đĐ]ang chờ (vận chuyển|gửi hàng)($|[[:space:]])';
