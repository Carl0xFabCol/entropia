-- Base de datos del servidor de Entropía (Cloudflare D1).
CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, exported_at TEXT, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ops (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_updated ON sessions (updated_at);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, project_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, delivered_at TEXT);
