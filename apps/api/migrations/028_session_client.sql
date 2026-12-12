ALTER TABLE sessions ADD COLUMN client text NOT NULL DEFAULT 'web' CHECK (client IN ('web','desktop'));
