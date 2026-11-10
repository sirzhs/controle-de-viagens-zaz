CREATE TABLE IF NOT EXISTS viagem_acesso_direto (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  owner_id TEXT NOT NULL,
  admin_hash TEXT NOT NULL,
  consulta_hash TEXT NOT NULL
);
