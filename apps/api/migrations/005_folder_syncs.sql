CREATE TABLE file_folder_syncs (
  id uuid PRIMARY KEY,
  node text NOT NULL,
  root text NOT NULL,
  path text NOT NULL,
  source_ref text NOT NULL,
  target text NOT NULL CHECK(target <> node),
  active boolean NOT NULL DEFAULT true,
  next_run_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  file_count integer,
  byte_count bigint,
  skipped_count integer,
  UNIQUE(node,root,path)
);
CREATE INDEX file_folder_syncs_due_idx ON file_folder_syncs(next_run_at) WHERE active;
