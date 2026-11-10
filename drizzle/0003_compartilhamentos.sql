CREATE TABLE IF NOT EXISTS viagem_compartilhamentos (
  viagem_id TEXT PRIMARY KEY NOT NULL REFERENCES viagens(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL
);
