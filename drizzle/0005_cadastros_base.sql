CREATE TABLE IF NOT EXISTS viagem_cadastros_base (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 tipo TEXT NOT NULL CHECK(tipo IN ('motorista','veiculo')),
 chave TEXT NOT NULL,
 registro TEXT NOT NULL CHECK(json_valid(registro)),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(owner_id,tipo,chave)
);
