// Cliente del servidor de Entropía (server/): sube la foto de datos, recoge lo que los agentes
// han apuntado, y trae las sesiones de Claude Code y Codex y los mensajes que les dejas.
// La URL y el token se guardan solo en este dispositivo (no van en la copia).
import { applyOps, stateFileText, readStateFile } from './bridge.js';
import { mergeStates } from './account.js';

const KEY = 'entropia:servidor';

export function loadRemote(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || 'null') || {};
    const txt = (v) => (typeof v === 'string' ? v : '');
    return {
      url: txt(raw.url), token: txt(raw.token), at: txt(raw.at) || null, error: txt(raw.error) || null,
      // Con cuenta: quién eres. baseAt: fecha de la foto del servidor en la última sincronización.
      user: raw.user && typeof raw.user === 'object' && typeof raw.user.email === 'string' ? raw.user : null,
      baseAt: txt(raw.baseAt) || null,
      seen: Array.isArray(raw.seen) ? raw.seen.slice(-300) : [],
      sessions: Array.isArray(raw.sessions) ? raw.sessions : [], messages: Array.isArray(raw.messages) ? raw.messages : [],
    };
  } catch {
    return { url: '', token: '', at: null, error: null, user: null, baseAt: null, seen: [], sessions: [], messages: [] };
  }
}

export function saveRemote(r, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(r)); } catch { /* sin espacio */ }
}

export const remoteOn = (r) => !!(r.url && r.token);

/** Deja la URL en su forma limpia (https, sin barra final). Devuelve null si no vale. */
export function cleanUrl(raw) {
  let u = String(raw || '').trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const p = new URL(u);
    if (p.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(p.hostname)) return null;
    return `${p.origin}${p.pathname.replace(/\/+$/, '')}`;
  } catch { return null; }
}

class RemoteError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function api(r, path, { method = 'GET', body, fetchFn = globalThis.fetch } = {}) {
  let res;
  try {
    res = await fetchFn(`${r.url}${path}`, {
      method, headers: { Authorization: `Bearer ${r.token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
  } catch {
    throw new RemoteError('No se puede conectar con el servidor.', 0);
  }
  if (res.status === 401) throw new RemoteError(r.user ? 'Tu sesión ha caducado. Vuelve a entrar.' : 'El servidor no acepta el token.', 401);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new RemoteError(data?.error || `El servidor ha respondido ${res.status}.`, res.status);
  return data;
}

/**
 * Sincroniza: trae la foto del servidor si otro dispositivo la cambió, aplica la bandeja, la
 * vacía, sube la foto y trae sesiones y mensajes. Devuelve { state, remote, applied, failed, pulled }.
 * `changedAt`: cuándo cambió algo en este dispositivo por última vez (ISO).
 * - Si el servidor tiene una foto más nueva y aquí no ha cambiado nada desde la última vez, se
 *   usa la del servidor. Si los dos han cambiado, se juntan (gana este dispositivo en lo repetido).
 */
export async function syncRemote(state, r, { fetchFn, now = new Date(), changedAt = null } = {}) {
  let base = state;
  let pulled = null;
  let srv = null;
  try { srv = await api(r, '/api/estado', { fetchFn }); } catch (err) { if (err.status !== 404) throw err; }
  const f = srv ? readStateFile(JSON.stringify(srv)) : null;
  if (f?.ok && f.exportedAt && f.exportedAt !== r.baseAt && (!r.baseAt || f.exportedAt > r.baseAt)) {
    const dirty = !r.at || (changedAt && changedAt > r.at);
    if (!dirty) { base = { ...f.state, settings: { ...f.state.settings, onboarded: true } }; pulled = 'bajado'; }
    else if (r.baseAt) { base = mergeStates(state, f.state); pulled = 'juntado'; }
  }
  const seen = new Set(r.seen);
  const inbox = await api(r, '/api/bandeja', { fetchFn });
  const res = applyOps(base, inbox?.ops || [], seen);
  const done = [...res.applied, ...res.failed.map((x) => x.op)].map((o) => o.id);
  const next = { ...r, seen: [...new Set([...r.seen, ...done])].slice(-300) };
  if (done.length) await api(r, '/api/bandeja/hecho', { method: 'POST', body: { ids: done }, fetchFn });
  await api(r, '/api/estado', { method: 'PUT', body: stateFileText(res.state, now), fetchFn });
  const [s, m] = await Promise.all([api(r, '/api/sesiones?limite=40', { fetchFn }), api(r, '/api/mensajes', { fetchFn })]);
  return {
    state: res.state,
    remote: { ...next, sessions: s?.sesiones || [], messages: m?.mensajes || [], at: now.toISOString(), baseAt: now.toISOString(), error: null },
    applied: res.applied.filter((o) => !seen.has(o.id)),
    failed: res.failed,
    pulled,
  };
}

export const sendMessage = (r, proyecto, texto, fetchFn) => api(r, '/api/mensajes', { method: 'POST', body: { proyecto, texto }, fetchFn });
export const deleteMessage = (r, id, fetchFn) => api(r, `/api/mensajes/${encodeURIComponent(id)}`, { method: 'DELETE', fetchFn });

export const TOOL_NAMES = { 'claude-code': 'Claude Code', codex: 'Codex' };

/** Última sesión de cada proyecto: { projectId: sesión }. */
export function lastSessionByProject(sessions) {
  const out = {};
  for (const s of sessions) if (s.projectId && (!out[s.projectId] || s.updated > out[s.projectId].updated)) out[s.projectId] = s;
  return out;
}

export function sessionMinutes(s) {
  const end = Date.parse(s.ended || s.updated);
  const start = Date.parse(s.started);
  return Number.isFinite(end - start) ? Math.max(1, Math.round((end - start) / 60000)) : null;
}
