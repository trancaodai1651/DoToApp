CREATE TABLE tiktok_product_updates (
  id uuid PRIMARY KEY,
  actor text NOT NULL REFERENCES accounts,
  draft_id uuid NOT NULL REFERENCES marketplace_product_drafts,
  draft_version integer NOT NULL,
  shop text NOT NULL,
  product text NOT NULL,
  state text NOT NULL CHECK (state IN ('PREVIEW','READY','SUBMITTING','VERIFY_READY','VERIFYING','PENDING_REVIEW',
    'VERIFIED','NEEDS_RECONCILIATION','REJECTED','EXPIRED','CLOSED')),
  plan jsonb NOT NULL,
  baseline text NOT NULL,
  expected jsonb,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tiktok_product_updates_draft ON tiktok_product_updates(actor,draft_id,created_at DESC,id);
CREATE UNIQUE INDEX tiktok_product_updates_active ON tiktok_product_updates(shop,product)
  WHERE state IN ('READY','SUBMITTING','VERIFY_READY','VERIFYING','PENDING_REVIEW','NEEDS_RECONCILIATION');
