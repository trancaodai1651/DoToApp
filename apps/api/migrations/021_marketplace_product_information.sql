ALTER TABLE marketplace_product_drafts ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX marketplace_drafts_source ON marketplace_product_drafts(actor,(source->>'platform'),(source->>'shop'),(source->>'product'),updated_at DESC,id)
  WHERE archived_at IS NULL AND source IS NOT NULL;

CREATE TABLE marketplace_draft_competitors (
  draft_id uuid NOT NULL REFERENCES marketplace_product_drafts ON DELETE CASCADE,
  id uuid NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY(draft_id,id)
);
