CREATE TABLE IF NOT EXISTS viagens (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  data TEXT NOT NULL,
  registro TEXT NOT NULL CHECK (json_valid(registro)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS viagens_owner_data ON viagens (owner_id, data DESC, created_at DESC);
