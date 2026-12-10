ALTER TABLE marketplace_product_drafts
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN source jsonb;

CREATE INDEX marketplace_drafts_active ON marketplace_product_drafts(actor,updated_at DESC,id)
  WHERE archived_at IS NULL;
