ALTER TABLE file_sync_conflicts DROP CONSTRAINT file_sync_conflicts_kind_check;
ALTER TABLE file_sync_conflicts ADD CONSTRAINT file_sync_conflicts_kind_check
  CHECK (kind IN ('file','type','restore-backup'));

CREATE TABLE file_sync_restores (
  id uuid PRIMARY KEY,
  conflict_id uuid NOT NULL REFERENCES file_sync_conflicts(id) ON DELETE CASCADE,
  sync_id uuid NOT NULL REFERENCES file_folder_syncs(id) ON DELETE CASCADE,
  path_key text NOT NULL,
  side text NOT NULL CHECK(side IN ('left','right')),
  left_ref text,
  right_ref text,
  state text NOT NULL CHECK(state IN ('queued','running','retry','stale','done')),
  error text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz
);
CREATE UNIQUE INDEX file_sync_restores_active_path_idx ON file_sync_restores(sync_id,path_key)
  WHERE state IN ('queued','running','retry');
CREATE INDEX file_sync_restores_due_idx ON file_sync_restores(due_at)
  WHERE state IN ('queued','running','retry');
CREATE INDEX file_sync_restores_history_idx ON file_sync_restores(conflict_id,requested_at DESC,id DESC);
CREATE INDEX file_sync_restores_pair_idx ON file_sync_restores(sync_id,updated_at DESC);
