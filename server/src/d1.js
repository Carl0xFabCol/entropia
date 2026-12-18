// Almacén sobre Cloudflare D1 (SQLite). Misma interfaz que el almacén en memoria de las pruebas.
import { parseInbox, readStateFile, INBOX_APP } from '../../js/bridge.js';

export function d1Store(db) {
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  const first = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  return {
    async readStateText() {
      return (await first('SELECT data FROM snapshot WHERE id = 1'))?.data || null;
    },
    async readState() {
      const row = await first('SELECT data FROM snapshot WHERE id = 1');
      if (!row) return { ok: false, error: 'El servidor aún no tiene tus datos. Abre Entropía → Ajustes → Servidor de Entropía y sincroniza.' };
      return readStateFile(row.data);
    },
    writeState: (text, exportedAt) => run(
      'INSERT INTO snapshot (id, data, exported_at, updated_at) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, exported_at = excluded.exported_at, updated_at = excluded.updated_at',
      text, exportedAt, new Date().toISOString()),
    async readInbox() {
      const rows = await all('SELECT data FROM ops ORDER BY created_at, rowid');
      return parseInbox(JSON.stringify({ app: INBOX_APP, format: 1, ops: rows.map((r) => JSON.parse(r.data)) }));
    },
    addOp: (op) => run('INSERT INTO ops (id, data, created_at) VALUES (?, ?, ?)', op.id, JSON.stringify(op), op.at),
    async ackOps(ids) {
      if (!ids.length) return;
      await db.batch(ids.map((id) => db.prepare('DELETE FROM ops WHERE id = ?').bind(id)));
    },
    async getSession(id) {
      const row = await first('SELECT data FROM sessions WHERE id = ?', id);
      return row ? JSON.parse(row.data) : null;
    },
    putSession: (s) => run(
      'INSERT INTO sessions (id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
      s.id, JSON.stringify(s), s.updated),
    async listSessions(limit) {
      return (await all('SELECT data FROM sessions ORDER BY updated_at DESC LIMIT ?', limit)).map((r) => JSON.parse(r.data));
    },
    addMessage: (m) => run('INSERT INTO messages (id, project_id, data, created_at, delivered_at) VALUES (?, ?, ?, ?, NULL)', m.id, m.projectId, JSON.stringify(m), m.created),
    async listMessages(limit) {
      return (await all('SELECT data FROM messages ORDER BY created_at DESC LIMIT ?', limit)).map((r) => JSON.parse(r.data));
    },
    /** Mensajes sin entregar para un proyecto (o para cualquiera): se marcan como entregados. */
    async takeMessages(projectId, sessionId) {
      const rows = await all('SELECT data FROM messages WHERE delivered_at IS NULL AND (project_id IS NULL OR project_id = ?) ORDER BY created_at', projectId || '');
      const list = rows.map((r) => JSON.parse(r.data));
      if (!list.length) return [];
      const now = new Date().toISOString();
      await db.batch(list.map((m) => db.prepare('UPDATE messages SET delivered_at = ?, data = ? WHERE id = ?')
        .bind(now, JSON.stringify({ ...m, delivered: now, deliveredTo: sessionId }), m.id)));
      return list.map((m) => ({ id: m.id, texto: m.text, creado: m.created }));
    },
    deleteMessage: (id) => run('DELETE FROM messages WHERE id = ?', id),
  };
}
