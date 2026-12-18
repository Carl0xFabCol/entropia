// Almacén sobre Cloudflare D1 (SQLite). Misma interfaz que el almacén en memoria de las pruebas.
// - Lo de las cuentas (usuarios, sesiones, claves, códigos) va en la raíz.
// - Los datos de cada persona, en forUser(uid), con la interfaz de siempre.
import { parseInbox, readStateFile, INBOX_APP } from '../../js/bridge.js';

export function d1Store(db) {
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  const first = (sql, ...args) => db.prepare(sql).bind(...args).first();
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  const userRow = (r) => r && { id: r.id, email: r.email, name: r.name, avatar: r.avatar, created: r.created };
  const sessRow = (r) => r && { id: r.id, uid: r.user_id, hash: r.hash, device: r.device, created: r.created, lastUsed: r.last_used, expires: r.expires };
  const keyRow = (r) => r && { id: r.id, uid: r.user_id, name: r.name, hash: r.hash, created: r.created, lastUsed: r.last_used };
  const now = () => new Date().toISOString();

  return {
    // --- Usuarios y cuentas ---
    getUser: async (id) => userRow(await first('SELECT * FROM users WHERE id = ?', id)),
    getUserByEmail: async (email) => userRow(await first('SELECT * FROM users WHERE email = ?', email)),
    createUser: (u) => run('INSERT INTO users (id, email, name, avatar, created) VALUES (?, ?, ?, ?, ?)', u.id, u.email, u.name, u.avatar, u.created),
    async updateUser(id, patch) {
      const cols = Object.keys(patch).filter((k) => ['name', 'avatar'].includes(k));
      if (cols.length) await run(`UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => patch[c]), id);
    },
    async deleteUser(id) {
      await db.batch(['users WHERE id', 'auth_accounts WHERE user_id', 'auth_sessions WHERE user_id', 'api_keys WHERE user_id', 'user_snapshot WHERE user_id',
        'user_ops WHERE user_id', 'agent_sessions WHERE user_id', 'user_messages WHERE user_id'].map((t) => db.prepare(`DELETE FROM ${t} = ?`).bind(id)));
    },
    getAccount: async (provider, subject) => {
      const r = await first('SELECT * FROM auth_accounts WHERE provider = ? AND subject = ?', provider, subject);
      return r && { provider: r.provider, subject: r.subject, uid: r.user_id, email: r.email, created: r.created };
    },
    listAccounts: async (uid) => (await all('SELECT * FROM auth_accounts WHERE user_id = ? ORDER BY created', uid))
      .map((r) => ({ provider: r.provider, subject: r.subject, uid: r.user_id, email: r.email, created: r.created })),
    addAccount: (a) => run('INSERT INTO auth_accounts (provider, subject, user_id, email, created) VALUES (?, ?, ?, ?, ?)', a.provider, a.subject, a.uid, a.email, a.created),
    removeAccount: (uid, provider) => run('DELETE FROM auth_accounts WHERE user_id = ? AND provider = ?', uid, provider),
    // --- Sesiones de la app ---
    putAuthSession: (s) => run('INSERT INTO auth_sessions (id, user_id, hash, device, created, last_used, expires) VALUES (?, ?, ?, ?, ?, ?, ?)', s.id, s.uid, s.hash, s.device, s.created, s.lastUsed, s.expires),
    getAuthSession: async (hash) => sessRow(await first('SELECT * FROM auth_sessions WHERE hash = ?', hash)),
    touchAuthSession: (id, lastUsed, expires) => run('UPDATE auth_sessions SET last_used = ?, expires = ? WHERE id = ?', lastUsed, expires, id),
    listAuthSessions: async (uid) => (await all('SELECT * FROM auth_sessions WHERE user_id = ? ORDER BY last_used DESC', uid)).map(sessRow),
    deleteAuthSession: (uid, id) => run('DELETE FROM auth_sessions WHERE user_id = ? AND id = ?', uid, id),
    // --- Claves para agentes ---
    addKey: (k) => run('INSERT INTO api_keys (id, user_id, name, hash, created, last_used) VALUES (?, ?, ?, ?, ?, NULL)', k.id, k.uid, k.name, k.hash, k.created),
    getKey: async (hash) => keyRow(await first('SELECT * FROM api_keys WHERE hash = ?', hash)),
    touchKey: (id, at) => run('UPDATE api_keys SET last_used = ? WHERE id = ?', at, id),
    listKeys: async (uid) => (await all('SELECT * FROM api_keys WHERE user_id = ? ORDER BY created', uid)).map(keyRow),
    deleteKey: (uid, id) => run('DELETE FROM api_keys WHERE user_id = ? AND id = ?', uid, id),
    // --- Cosas que caducan ---
    async kvGet(k) {
      const r = await first('SELECT v, expires FROM auth_kv WHERE k = ?', k);
      if (!r) return null;
      if (r.expires < now()) { await run('DELETE FROM auth_kv WHERE k = ?', k); return null; }
      return JSON.parse(r.v);
    },
    async kvPut(k, v, expires) {
      await run('INSERT INTO auth_kv (k, v, expires) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, expires = excluded.expires', k, JSON.stringify(v), expires);
      if (Math.random() < 0.05) await run('DELETE FROM auth_kv WHERE expires < ?', now()); // limpieza de vez en cuando
    },
    kvDel: (k) => run('DELETE FROM auth_kv WHERE k = ?', k),

    forUser: (uid) => ({
      async readStateText() {
        return (await first('SELECT data FROM user_snapshot WHERE user_id = ?', uid))?.data || null;
      },
      async readState() {
        const row = await first('SELECT data FROM user_snapshot WHERE user_id = ?', uid);
        if (!row) return { ok: false, error: 'El servidor aún no tiene tus datos. Abre Entropía y sincroniza.' };
        return readStateFile(row.data);
      },
      writeState: (text, exportedAt) => run(
        'INSERT INTO user_snapshot (user_id, data, exported_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, exported_at = excluded.exported_at, updated_at = excluded.updated_at',
        uid, text, exportedAt, now()),
      async readInbox() {
        const rows = await all('SELECT data FROM user_ops WHERE user_id = ? ORDER BY created_at, rowid', uid);
        return parseInbox(JSON.stringify({ app: INBOX_APP, format: 1, ops: rows.map((r) => JSON.parse(r.data)) }));
      },
      addOp: (op) => run('INSERT INTO user_ops (id, user_id, data, created_at) VALUES (?, ?, ?, ?)', op.id, uid, JSON.stringify(op), op.at),
      async ackOps(ids) {
        if (!ids.length) return;
        await db.batch(ids.map((id) => db.prepare('DELETE FROM user_ops WHERE id = ? AND user_id = ?').bind(id, uid)));
      },
      async getSession(id) {
        const row = await first('SELECT data FROM agent_sessions WHERE user_id = ? AND id = ?', uid, id);
        return row ? JSON.parse(row.data) : null;
      },
      putSession: (s) => run(
        'INSERT INTO agent_sessions (user_id, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
        uid, s.id, JSON.stringify(s), s.updated),
      async listSessions(limit) {
        return (await all('SELECT data FROM agent_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?', uid, limit)).map((r) => JSON.parse(r.data));
      },
      addMessage: (m) => run('INSERT INTO user_messages (id, user_id, project_id, data, created_at, delivered_at) VALUES (?, ?, ?, ?, ?, NULL)', m.id, uid, m.projectId, JSON.stringify(m), m.created),
      async listMessages(limit) {
        return (await all('SELECT data FROM user_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', uid, limit)).map((r) => JSON.parse(r.data));
      },
      /** Mensajes sin entregar para un proyecto (o para cualquiera): se marcan como entregados. */
      async takeMessages(projectId, sessionId) {
        const rows = await all('SELECT data FROM user_messages WHERE user_id = ? AND delivered_at IS NULL AND (project_id IS NULL OR project_id = ?) ORDER BY created_at', uid, projectId || '');
        const list = rows.map((r) => JSON.parse(r.data));
        if (!list.length) return [];
        const at = now();
        await db.batch(list.map((m) => db.prepare('UPDATE user_messages SET delivered_at = ?, data = ? WHERE id = ? AND user_id = ?')
          .bind(at, JSON.stringify({ ...m, delivered: at, deliveredTo: sessionId }), m.id, uid)));
        return list.map((m) => ({ id: m.id, texto: m.text, creado: m.created }));
      },
      deleteMessage: (id) => run('DELETE FROM user_messages WHERE id = ? AND user_id = ?', id, uid),
    }),
  };
}
