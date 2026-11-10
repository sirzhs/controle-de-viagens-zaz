CREATE TABLE IF NOT EXISTS viagem_sessions (
  token_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('consulta', 'admin')),
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS viagem_login_attempts (
  owner_id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
