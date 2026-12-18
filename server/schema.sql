-- Base de datos del servidor de Entropía (Cloudflare D1).
-- Se ejecuta entero en cada despliegue: todo tiene que poder repetirse sin error.

-- Cuentas
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, avatar TEXT, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auth_accounts (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT, created TEXT NOT NULL, PRIMARY KEY (provider, subject));
CREATE INDEX IF NOT EXISTS auth_accounts_user ON auth_accounts (user_id);
CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, device TEXT, created TEXT NOT NULL, last_used TEXT NOT NULL, expires TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions (user_id);
CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created TEXT NOT NULL, last_used TEXT);
CREATE INDEX IF NOT EXISTS api_keys_user ON api_keys (user_id);
-- Códigos, pases de un solo uso, estados de OAuth y límites: caducan solos.
CREATE TABLE IF NOT EXISTS auth_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, expires TEXT NOT NULL);

-- Datos de cada persona
CREATE TABLE IF NOT EXISTS user_snapshot (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, exported_at TEXT, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_ops (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS user_ops_user ON user_ops (user_id, created_at);
CREATE TABLE IF NOT EXISTS agent_sessions (user_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, id));
CREATE INDEX IF NOT EXISTS agent_sessions_updated ON agent_sessions (user_id, updated_at);
CREATE TABLE IF NOT EXISTS user_messages (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, project_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, delivered_at TEXT);
CREATE INDEX IF NOT EXISTS user_messages_user ON user_messages (user_id, created_at);

-- Tablas de antes de las cuentas (un solo usuario con ENTROPIA_TOKEN). Sus datos pasan al
-- usuario 'owner'; quien entre con OWNER_EMAIL es ese usuario. Se pueden borrar más adelante.
CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, exported_at TEXT, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ops (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, project_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, delivered_at TEXT);
INSERT OR IGNORE INTO user_snapshot (user_id, data, exported_at, updated_at) SELECT 'owner', data, exported_at, updated_at FROM snapshot WHERE id = 1;
INSERT OR IGNORE INTO user_ops (id, user_id, data, created_at) SELECT id, 'owner', data, created_at FROM ops;
INSERT OR IGNORE INTO agent_sessions (user_id, id, data, updated_at) SELECT 'owner', id, data, updated_at FROM sessions;
INSERT OR IGNORE INTO user_messages (id, user_id, project_id, data, created_at, delivered_at) SELECT id, 'owner', project_id, data, created_at, delivered_at FROM messages;
DELETE FROM snapshot; DELETE FROM ops; DELETE FROM sessions; DELETE FROM messages;
