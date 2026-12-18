// Almacén en memoria con la misma interfaz que server/src/d1.js, para las pruebas.
import { parseInbox, readStateFile, INBOX_APP } from '../js/bridge.js';

export function memoryStore() {
  const users = new Map(); let accounts = []; let authSessions = []; let keys = []; const kv = new Map();
  const data = new Map();
  const bucket = (uid) => {
    if (!data.has(uid)) data.set(uid, { snap: null, ops: [], sessions: new Map(), messages: [] });
    return data.get(uid);
  };
  return {
    getUser: async (id) => (users.has(id) ? { ...users.get(id) } : null),
    getUserByEmail: async (email) => [...users.values()].find((u) => u.email === email) || null,
    createUser: async (u) => {
      if ([...users.values()].some((x) => x.email === u.email) || users.has(u.id)) throw new Error('UNIQUE');
      users.set(u.id, { ...u });
    },
    updateUser: async (id, patch) => { users.set(id, { ...users.get(id), ...patch }); },
    deleteUser: async (id) => {
      users.delete(id); data.delete(id);
      accounts = accounts.filter((a) => a.uid !== id); authSessions = authSessions.filter((s) => s.uid !== id); keys = keys.filter((k) => k.uid !== id);
    },
    getAccount: async (p, s) => accounts.find((a) => a.provider === p && a.subject === s) || null,
    listAccounts: async (uid) => accounts.filter((a) => a.uid === uid),
    addAccount: async (a) => { accounts.push(a); },
    removeAccount: async (uid, p) => { accounts = accounts.filter((a) => !(a.uid === uid && a.provider === p)); },
    putAuthSession: async (s) => { authSessions.push({ ...s }); },
    getAuthSession: async (hash) => authSessions.find((s) => s.hash === hash) || null,
    touchAuthSession: async (id, lastUsed, expires) => { const s = authSessions.find((x) => x.id === id); Object.assign(s, { lastUsed, expires }); },
    listAuthSessions: async (uid) => authSessions.filter((s) => s.uid === uid),
    deleteAuthSession: async (uid, id) => { authSessions = authSessions.filter((s) => !(s.uid === uid && s.id === id)); },
    addKey: async (k) => { keys.push({ ...k }); },
    getKey: async (hash) => keys.find((k) => k.hash === hash) || null,
    touchKey: async (id, at) => { keys.find((k) => k.id === id).lastUsed = at; },
    listKeys: async (uid) => keys.filter((k) => k.uid === uid),
    deleteKey: async (uid, id) => { keys = keys.filter((k) => !(k.uid === uid && k.id === id)); },
    kvGet: async (k) => {
      const r = kv.get(k);
      if (!r) return null;
      if (r.expires < new Date().toISOString()) { kv.delete(k); return null; }
      return structuredClone(r.v);
    },
    kvPut: async (k, v, expires) => { kv.set(k, { v: structuredClone(v), expires }); },
    kvDel: async (k) => { kv.delete(k); },
    _kv: kv,
    forUser: (uid) => {
      const b = bucket(uid);
      return {
        readStateText: async () => b.snap,
        readState: async () => (b.snap ? readStateFile(b.snap) : { ok: false, error: 'El servidor aún no tiene tus datos.' }),
        writeState: async (t) => { b.snap = t; },
        readInbox: async () => parseInbox(JSON.stringify({ app: INBOX_APP, ops: b.ops })),
        addOp: async (op) => { b.ops.push(op); },
        ackOps: async (ids) => { b.ops = b.ops.filter((o) => !ids.includes(o.id)); },
        getSession: async (id) => b.sessions.get(id) || null,
        putSession: async (s) => { b.sessions.set(s.id, s); },
        listSessions: async (n) => [...b.sessions.values()].sort((x, y) => y.updated.localeCompare(x.updated)).slice(0, n),
        addMessage: async (m) => { b.messages.push(m); },
        listMessages: async () => [...b.messages].reverse(),
        takeMessages: async (pid, sid) => {
          const now = new Date().toISOString();
          const out = b.messages.filter((m) => !m.delivered && (!m.projectId || m.projectId === pid));
          out.forEach((m) => { m.delivered = now; m.deliveredTo = sid; });
          return out.map((m) => ({ id: m.id, texto: m.text, creado: m.created }));
        },
        deleteMessage: async (id) => { b.messages = b.messages.filter((m) => m.id !== id); },
      };
    },
  };
}
