ALTER TABLE file_folder_syncs
  ADD COLUMN source_scope text,
  ADD COLUMN target_root text,
  ADD COLUMN target_path text,
  ADD COLUMN target_ref text,
  ADD COLUMN target_scope text,
  ADD CONSTRAINT file_folder_syncs_target_binding CHECK (
    (target_root IS NULL AND target_path IS NULL AND target_ref IS NULL AND target_scope IS NULL)
    OR (source_scope IS NOT NULL AND target_root IS NOT NULL AND target_path IS NOT NULL
      AND target_ref IS NOT NULL AND target_scope IS NOT NULL)
  );
ALTER TABLE file_folder_syncs DROP CONSTRAINT file_folder_syncs_node_root_path_key;
CREATE UNIQUE INDEX file_folder_syncs_legacy_source_idx ON file_folder_syncs(node,root,path)
  WHERE target_root IS NULL;
CREATE UNIQUE INDEX file_folder_syncs_pair_idx ON file_folder_syncs(node,root,path,target,target_root,target_path)
  WHERE target_root IS NOT NULL;
