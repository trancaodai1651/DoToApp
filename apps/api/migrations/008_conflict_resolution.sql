ALTER TABLE file_sync_conflicts
  ADD COLUMN resolution_choice text CHECK (resolution_choice IN ('left','right','both')),
  ADD COLUMN resolution_state text CHECK (resolution_state IN ('queued','running','retry','stale','done')),
  ADD COLUMN resolution_copy_path text,
  ADD COLUMN resolution_error text,
  ADD COLUMN resolution_updated_at timestamptz,
  ADD COLUMN resolution_due_at timestamptz;
CREATE UNIQUE INDEX file_sync_resolution_path_idx ON file_sync_conflicts(sync_id,path_key)
  WHERE resolution_state IN ('queued','running','retry');
CREATE INDEX file_sync_resolution_due_idx ON file_sync_conflicts(resolution_due_at)
  WHERE resolution_state IN ('queued','running','retry');
