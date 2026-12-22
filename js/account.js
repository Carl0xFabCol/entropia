// Cuenta de Entropía en la app: entrar con código por correo, Google o GitHub, y lo que hay que
// decidir con los datos del dispositivo al entrar. La sesión va en el mismo sitio que la conexión
// con el servidor (entropia:servidor), así que la sincronización de siempre usa la cuenta.
import { readStateFile } from './bridge.js';
import { normalize, emptyState } from './store.js';
import { summarize, isEmpty } from './backup.js';
import { mergeLearn } from './learn/engine.js';

export const hasData = (s) => !!s && (!isEmpty(s) || !!(s.projects?.length || s.wins?.length || s.money?.length || s.assets?.length));

export class AuthError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function call(server, path, { method = 'GET', body, token, fetchFn = globalThis.fetch } = {}) {
  let res;
  try {
    res = await fetchFn(`${server}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AuthError('No se puede conectar con el servidor. Mira tu conexión.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AuthError(data?.error || `El servidor ha respondido ${res.status}.`, res.status);
  return data;
}

export const authConfig = (server, fetchFn) => call(server, '/auth/config', { fetchFn });
export const startEmail = (server, { email, back, turnstile }, fetchFn) => call(server, '/auth/email/start', { method: 'POST', body: { email, return: back, turnstile }, fetchFn });
export const verifyEmail = (server, { email, code, device }, fetchFn) => call(server, '/auth/email/verify', { method: 'POST', body: { email, code, device }, fetchFn });
export const redeemTicket = (server, { ticket, device }, fetchFn) => call(server, '/auth/ticket', { method: 'POST', body: { ticket, device }, fetchFn });
export const oauthStart = (server, { provider, back, token }, fetchFn) => call(server, `/auth/oauth/${provider}/start`, { method: 'POST', body: { return: back, link: !!token }, token, fetchFn });
export const githubConnect = (server, back, fetchFn) => call(server, '/auth/github/connect', { method: 'POST', body: { return: back }, fetchFn });
export const githubTicket = (server, ticket, fetchFn) => call(server, '/auth/github/ticket', { method: 'POST', body: { ticket }, fetchFn });
export const githubRefresh = (server, refresh, fetchFn) => call(server, '/auth/github/refresh', { method: 'POST', body: { refresh }, fetchFn });
export const getMe = (r, fetchFn) => call(r.url, '/auth/me', { token: r.token, fetchFn });
export const renameMe = (r, name, fetchFn) => call(r.url, '/auth/me', { method: 'PATCH', body: { name }, token: r.token, fetchFn });
export const logout = (r, fetchFn) => call(r.url, '/auth/logout', { method: 'POST', body: {}, token: r.token, fetchFn });
export const closeSession = (r, id, fetchFn) => call(r.url, `/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', token: r.token, fetchFn });
export const unlink = (r, provider, fetchFn) => call(r.url, `/auth/accounts/${provider}`, { method: 'DELETE', token: r.token, fetchFn });
export const newKey = (r, name, fetchFn) => call(r.url, '/auth/keys', { method: 'POST', body: { name }, token: r.token, fetchFn });
export const dropKey = (r, id, fetchFn) => call(r.url, `/auth/keys/${encodeURIComponent(id)}`, { method: 'DELETE', token: r.token, fetchFn });
export const deleteAccount = (r, confirm, fetchFn) => call(r.url, '/auth/me', { method: 'DELETE', body: { confirm }, token: r.token, fetchFn });

/** Datos guardados en la cuenta, o null si aún no hay. */
export async function accountState(r, fetchFn) {
  try {
    const raw = await call(r.url, '/api/estado', { token: r.token, fetchFn });
    const f = readStateFile(JSON.stringify(raw));
    return f.ok ? { state: f.state, exportedAt: f.exportedAt } : null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

/** «Chrome en Windows», para la lista de dispositivos. */
export function deviceLabel(ua = globalThis.navigator?.userAgent || '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} en ${os}` : browser;
}

/** Días con algo marcado: lo que se enseña al elegir con qué datos quedarse. */
export const markedDays = (s) => summarize(s).days;

/**
 * Qué hacer al entrar. 'subir': la cuenta está vacía. 'bajar': el dispositivo está vacío.
 * 'preguntar': los dos tienen datos. 'nada': ninguno tiene.
 */
export function firstSyncPlan(device, account, onboarded) {
  const hasDevice = onboarded && hasData(device);
  const hasAccount = !!account && hasData(account.state);
  if (hasDevice && hasAccount) return 'preguntar';
  if (hasAccount) return 'bajar';
  if (hasDevice) return 'subir';
  return 'nada';
}

const byId = (a = [], b = []) => {
  const map = new Map(b.map((x) => [x.id, x]));
  for (const x of a) map.set(x.id, x); // si está en los dos, gana `a`
  return [...map.values()];
};

/**
 * Junta dos estados. Las listas se unen por id y los días y notas se suman; si algo está en los
 * dos, gana `mine` (este dispositivo). Ajustes: los de este dispositivo.
 */
export function mergeStates(mine, theirs) {
  const a = normalize(mine); const b = normalize(theirs);
  const logs = { ...b.logs };
  for (const [day, vals] of Object.entries(a.logs)) logs[day] = { ...(b.logs[day] || {}), ...vals };
  const notes = { ...b.notes };
  for (const [day, t] of Object.entries(a.notes)) if (t) notes[day] = t;
  const out = { ...emptyState(), ...a, logs, notes, learn: mergeLearn(a.learn, b.learn), settings: { ...b.settings, ...a.settings, onboarded: a.settings.onboarded || b.settings.onboarded } };
  for (const k of ['goals', 'items', 'breaks', 'projects', 'milestones', 'wins', 'money', 'assets']) out[k] = byId(a[k], b[k]);
  return normalize(out);
}

/** Lee ?acceso=…, ?acceso_error=… o ?vinculado=… de la dirección (vuelta del correo o de Google/GitHub). */
export function readReturn(href) {
  const u = new URL(href);
  const ticket = u.searchParams.get('acceso');
  const error = u.searchParams.get('acceso_error');
  const linked = u.searchParams.get('vinculado');
  if (!ticket && !error && !linked) return null;
  for (const k of ['acceso', 'acceso_error', 'vinculado']) u.searchParams.delete(k);
  return { ticket, error, linked, clean: u.toString() };
}

export const initialOf = (user) => (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();
export const PROVIDER_LABELS = { email: 'Correo con código', google: 'Google', github: 'GitHub' };
