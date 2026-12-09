CREATE TABLE file_folder_grants (
  node text NOT NULL,
  root text NOT NULL,
  path text NOT NULL,
  principal text NOT NULL REFERENCES accounts(login) ON DELETE CASCADE,
  permission text NOT NULL CHECK (permission IN ('READ','WRITE','DENY')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (node,root,path,principal)
);
CREATE INDEX file_folder_grants_principal_idx ON file_folder_grants(principal,node,root);

CREATE TABLE file_guest_links (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  node text NOT NULL,
  root text NOT NULL,
  path text NOT NULL,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('file','directory')),
  object_ref text NOT NULL,
  issuer text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX file_guest_links_created_idx ON file_guest_links(created_at DESC);
