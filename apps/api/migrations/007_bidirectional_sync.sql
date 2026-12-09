ALTER TABLE file_folder_syncs ADD COLUMN direction text NOT NULL DEFAULT 'one-way'
  CHECK (direction='one-way' OR (direction='two-way' AND target_root IS NOT NULL));

CREATE TABLE file_sync_baselines (
  sync_id uuid NOT NULL REFERENCES file_folder_syncs(id) ON DELETE CASCADE,
  path_key text NOT NULL,
  path text NOT NULL,
  left_ref text NOT NULL,
  right_ref text NOT NULL,
  PRIMARY KEY(sync_id,path_key)
);

CREATE TABLE file_sync_conflicts (
  id uuid PRIMARY KEY,
  sync_id uuid NOT NULL REFERENCES file_folder_syncs(id) ON DELETE CASCADE,
  path_key text NOT NULL,
  path text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('file','type')),
  left_ref text NOT NULL,
  right_ref text NOT NULL,
  filename text NOT NULL,
  left_saved boolean NOT NULL DEFAULT false,
  right_saved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE(sync_id,path_key,left_ref,right_ref)
);
CREATE INDEX file_sync_conflicts_open_idx ON file_sync_conflicts(sync_id) WHERE resolved_at IS NULL;
CREATE INDEX file_sync_conflicts_history_idx ON file_sync_conflicts(sync_id,created_at DESC,id DESC);
