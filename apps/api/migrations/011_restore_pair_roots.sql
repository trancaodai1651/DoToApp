ALTER TABLE file_sync_restores
  ADD COLUMN left_root_missing boolean NOT NULL DEFAULT false,
  ADD COLUMN right_root_missing boolean NOT NULL DEFAULT false;
