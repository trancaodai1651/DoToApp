ALTER TABLE file_sync_conflicts DROP CONSTRAINT file_sync_conflicts_kind_check;
ALTER TABLE file_sync_conflicts ADD CONSTRAINT file_sync_conflicts_kind_check
  CHECK (kind IN ('file','type','restore-backup','sync-version'));
ALTER TABLE file_sync_baselines ADD COLUMN version_id uuid REFERENCES file_sync_conflicts(id) ON DELETE SET NULL;
CREATE INDEX file_sync_versions_path_idx ON file_sync_conflicts(sync_id,path_key,created_at DESC,id DESC)
  WHERE left_saved OR right_saved;
