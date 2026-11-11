CREATE TABLE IF NOT EXISTS viagem_usuarios (
  owner_id TEXT NOT NULL,
  documento TEXT NOT NULL,
  nome TEXT NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 0 CHECK (ativo IN (0, 1)),
  permissoes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(permissoes)),
  senha_hash TEXT,
  versao TEXT NOT NULL,
  PRIMARY KEY (owner_id, documento),
  CHECK (ativo = 0 OR senha_hash IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS viagem_equipe_sessoes (
  token_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  documento TEXT NOT NULL,
  versao TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (owner_id, documento) REFERENCES viagem_usuarios (owner_id, documento) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS viagem_equipe_sessoes_expiracao ON viagem_equipe_sessoes(expires_at);
