import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../server/src/core.js';
import { randomCode, cleanEmail, safeReturn, codeEmail } from '../server/src/auth.js';
import { stateFileText } from '../js/bridge.js';
import { emptyState, upsertProject } from '../js/store.js';
import { memoryStore } from './memory-store.js';

const BASE = 'https://servidor.test';
const APP = 'https://carl0xfabcol.github.io';

function setup(extra = {}) {
  const mails = [];
  const env = { ENTROPIA_TOKEN: 'token-antiguo-de-prueba-123', OWNER_EMAIL: 'yo@correo.com', MAILER: async (m) => { mails.push(m); }, ...extra };
  const store = memoryStore();
  let ip = 0;
  const call = (path, { method = 'GET', body, token, headers = {} } = {}) => handleRequest(new Request(`${BASE}${path}`, {
    method, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': headers.ip || `10.0.0.${(ip++ % 200) + 1}`, ...(token ? { Authorization: `Bearer ${token}` } : {}), Origin: APP },
  }), env, store);
  const codeOf = (mail) => mail.text.match(/es (\d{3}) (\d{3})/).slice(1).join('');
  async function signIn(email) {
    await call('/auth/email/start', { method: 'POST', body: { email, return: `${APP}/entropia/` } });
    const r = await (await call('/auth/email/verify', { method: 'POST', body: { email, code: codeOf(mails.at(-1)), device: 'Prueba' } })).json();
    return r;
  }
  return { env, store, mails, call, codeOf, signIn };
}

const snap = (name) => JSON.parse(stateFileText(upsertProject({ ...emptyState(), settings: { onboarded: true } }, { id: 'p', name, links: {} })));

test('config: solo aparecen los métodos configurados', async () => {
  const { call } = setup({ MAILER: undefined, GITHUB_CLIENT_ID: 'x', GITHUB_CLIENT_SECRET: 'y' });
  const c = await (await call('/auth/config')).json();
  assert.deepEqual(c.methods, { email: false, google: false, github: true });
  assert.equal((await call('/auth/email/start', { method: 'POST', body: { email: 'a@b.com' } })).status, 503);
});

test('alta con código por correo: correo, intentos, sesión y cierre', async () => {
  const { call, mails, codeOf } = setup();
  assert.equal((await call('/auth/email/start', { method: 'POST', body: { email: 'no-vale' } })).status, 400);
  const ok = await call('/auth/email/start', { method: 'POST', body: { email: ' Ana@Correo.com ', return: `${APP}/entropia/#hoy` } });
  assert.equal(ok.status, 200);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'ana@correo.com');
  assert.match(mails[0].subject, /^\d{3} \d{3} es tu código de Entropía$/);
  assert.match(mails[0].html, /https:\/\/carl0xfabcol\.github\.io\/entropia\/\?acceso=t_/);
  assert.equal((await call('/auth/email/start', { method: 'POST', body: { email: 'ana@correo.com' } })).status, 429, 'un minuto entre códigos');

  const wrong = codeOf(mails[0]) === '000000' ? '111111' : '000000';
  const bad = await call('/auth/email/verify', { method: 'POST', body: { email: 'ana@correo.com', code: wrong } });
  assert.equal(bad.status, 401);
  assert.match((await bad.json()).error, /4 intentos/);

  const r = await (await call('/auth/email/verify', { method: 'POST', body: { email: 'ana@correo.com', code: codeOf(mails[0]), device: 'Chrome en Windows' } })).json();
  assert.ok(r.token.startsWith('es_'));
  assert.equal(r.nuevo, true);
  assert.equal(r.user.name, 'ana');
  assert.equal((await call('/auth/email/verify', { method: 'POST', body: { email: 'ana@correo.com', code: codeOf(mails[0]) } })).status, 410, 'el código solo vale una vez');

  const me = await (await call('/auth/me', { token: r.token })).json();
  assert.equal(me.user.email, 'ana@correo.com');
  assert.deepEqual(me.accounts.map((a) => a.provider), ['email']);
  assert.equal(me.sessions[0].device, 'Chrome en Windows');
  assert.equal(me.sessions[0].current, true);
  await call('/auth/me', { method: 'PATCH', token: r.token, body: { name: 'Ana' } });
  assert.equal((await (await call('/auth/me', { token: r.token })).json()).user.name, 'Ana');

  await call('/auth/logout', { method: 'POST', token: r.token });
  assert.equal((await call('/auth/me', { token: r.token })).status, 401);
});

test('el enlace del correo entra una vez y anula el código', async () => {
  const { call, mails, codeOf } = setup();
  await call('/auth/email/start', { method: 'POST', body: { email: 'luis@correo.com', return: 'https://malo.example/robar' } });
  const link = mails[0].text.match(/https:\/\/\S+/)[0];
  assert.ok(link.startsWith('https://carl0xfabcol.github.io/entropia/?acceso='), 'nunca vuelve a un origen ajeno');
  const ticket = new URL(link).searchParams.get('acceso');
  const r = await (await call('/auth/ticket', { method: 'POST', body: { ticket } })).json();
  assert.equal(r.user.email, 'luis@correo.com');
  assert.equal((await call('/auth/ticket', { method: 'POST', body: { ticket } })).status, 410);
  assert.equal((await call('/auth/email/verify', { method: 'POST', body: { email: 'luis@correo.com', code: codeOf(mails[0]) } })).status, 410);
});

test('cinco fallos bloquean el código', async () => {
  const { call, mails, codeOf } = setup();
  await call('/auth/email/start', { method: 'POST', body: { email: 'eva@correo.com' } });
  const good = codeOf(mails[0]);
  const wrong = good === '123456' ? '654321' : '123456';
  for (let i = 0; i < 5; i++) await call('/auth/email/verify', { method: 'POST', body: { email: 'eva@correo.com', code: wrong } });
  assert.equal((await call('/auth/email/verify', { method: 'POST', body: { email: 'eva@correo.com', code: good } })).status, 429);
});

test('cada persona ve solo sus datos; OWNER_EMAIL hereda los del token antiguo', async () => {
  const { call, signIn, env } = setup();
  await call('/api/estado', { method: 'PUT', token: env.ENTROPIA_TOKEN, body: snap('Del token') });
  const yo = await signIn('yo@correo.com');
  assert.equal(yo.user.id, 'owner');
  const mine = await (await call('/api/estado', { token: yo.token })).json();
  assert.equal(mine.data.projects[0].name, 'Del token');

  const otra = await signIn('otra@correo.com');
  assert.equal((await call('/api/estado', { token: otra.token })).status, 404);
  await call('/api/estado', { method: 'PUT', token: otra.token, body: snap('De otra') });
  await call('/api/mensajes', { method: 'POST', token: otra.token, body: { texto: 'Hola' } });
  assert.equal((await (await call('/api/estado', { token: yo.token })).json()).data.projects[0].name, 'Del token');
  assert.equal((await (await call('/api/mensajes', { token: yo.token })).json()).mensajes.length, 0);
  assert.equal((await call('/api/estado', { token: 'es_inventado' })).status, 401);
});

test('claves para agentes: MCP con la clave, revocar la corta', async () => {
  const { call, signIn } = setup();
  const u = await signIn('dev@correo.com');
  await call('/api/estado', { method: 'PUT', token: u.token, body: snap('Mi app') });
  const k = await (await call('/auth/keys', { method: 'POST', token: u.token, body: { name: 'Claude Code · portátil' } })).json();
  assert.ok(k.key.startsWith('ek_'));
  const r = await (await call('/mcp', { method: 'POST', token: k.key, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'registrar_logro', arguments: { texto: 'Login hecho', proyecto: 'Mi app' } } } })).json();
  assert.match(r.result.content[0].text, /Hecho/);
  assert.equal((await call('/auth/me', { token: k.key })).status, 401, 'una clave de agente no gestiona la cuenta');
  const me = await (await call('/auth/me', { token: u.token })).json();
  assert.equal(me.keys[0].name, 'Claude Code · portátil');
  assert.ok(me.keys[0].lastUsed);
  await call(`/auth/keys/${k.id}`, { method: 'DELETE', token: u.token });
  assert.equal((await call('/api/bandeja', { token: k.key })).status, 401);
});

function fakeGithub({ id = 42, email = 'gh@correo.com', verified = true } = {}) {
  return async (url) => {
    const u = String(url);
    const j = (b) => new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } });
    if (u.includes('login/oauth/access_token')) return j({ access_token: 'gho_x' });
    if (u.endsWith('/user')) return j({ id, login: 'ghuser', name: 'GH User', avatar_url: 'https://avatars.githubusercontent.com/u/42' });
    if (u.endsWith('/user/emails')) return j([{ email, primary: true, verified }]);
    throw new Error(`fetch inesperado ${u}`);
  };
}

test('GitHub: entra, une por correo y vincula desde la cuenta', async () => {
  const { call, signIn, store } = setup({ GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'sec', FETCH: fakeGithub() });
  const prev = await signIn('gh@correo.com');
  const s = await (await call('/auth/oauth/github/start', { method: 'POST', body: { return: `${APP}/entropia/` } })).json();
  const auth = new URL(s.url);
  assert.equal(auth.origin, 'https://github.com');
  assert.equal(auth.searchParams.get('redirect_uri'), `${BASE}/auth/oauth/github/callback`);
  const state = auth.searchParams.get('state');
  const back = await call(`/auth/oauth/github/callback?code=abc&state=${state}`);
  assert.equal(back.status, 302);
  const to = new URL(back.headers.get('Location'));
  assert.equal(to.origin + to.pathname, `${APP}/entropia/`);
  const r = await (await call('/auth/ticket', { method: 'POST', body: { ticket: to.searchParams.get('acceso') } })).json();
  assert.equal(r.user.id, prev.user.id, 'mismo correo verificado = misma cuenta');
  assert.equal(r.user.avatar, 'https://avatars.githubusercontent.com/u/42');
  assert.equal((await call(`/auth/oauth/github/callback?code=abc&state=${state}`)).headers.get('Location').includes('acceso_error'), true, 'el estado solo vale una vez');
  assert.equal((await store.listAccounts(prev.user.id)).length, 2);

  // Desvincular y volver a vincular desde la hoja Cuenta.
  await call('/auth/accounts/github', { method: 'DELETE', token: prev.token });
  assert.equal((await store.listAccounts(prev.user.id)).length, 1);
  assert.equal((await call('/auth/oauth/github/start', { method: 'POST', body: { link: true } })).status, 401);
  const l = await (await call('/auth/oauth/github/start', { method: 'POST', token: prev.token, body: { link: true, return: `${APP}/entropia/` } })).json();
  const lb = await call(`/auth/oauth/github/callback?code=abc&state=${new URL(l.url).searchParams.get('state')}`);
  assert.equal(new URL(lb.headers.get('Location')).searchParams.get('vinculado'), 'github');
});

test('GitHub sin correo verificado no crea cuenta', async () => {
  const { call } = setup({ GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'sec', FETCH: fakeGithub({ verified: false }) });
  const s = await (await call('/auth/oauth/github/start', { method: 'POST', body: {} })).json();
  const back = await call(`/auth/oauth/github/callback?code=abc&state=${new URL(s.url).searchParams.get('state')}`);
  assert.match(new URL(back.headers.get('Location')).searchParams.get('acceso_error'), /correo verificado/);
});

test('borrar la cuenta se lleva todo', async () => {
  const { call, signIn } = setup();
  const u = await signIn('adios@correo.com');
  await call('/api/estado', { method: 'PUT', token: u.token, body: snap('X') });
  assert.equal((await call('/auth/me', { method: 'DELETE', token: u.token, body: { confirm: 'otro@correo.com' } })).status, 400);
  assert.equal((await call('/auth/me', { method: 'DELETE', token: u.token, body: { confirm: 'adios@correo.com' } })).status, 200);
  assert.equal((await call('/api/estado', { token: u.token })).status, 401);
  const again = await signIn('adios@correo.com');
  assert.equal(again.nuevo, true);
  assert.equal((await call('/api/estado', { token: again.token })).status, 404);
});

test('piezas: código, correo, vuelta segura y plantilla', () => {
  for (let i = 0; i < 50; i++) assert.match(randomCode(), /^\d{6}$/);
  assert.equal(cleanEmail(' A@B.es '), 'a@b.es');
  assert.equal(cleanEmail('a@b'), null);
  const allowed = [APP];
  assert.equal(safeReturn(`${APP}/entropia/?x=1#hoy`, {}, allowed), `${APP}/entropia/`);
  assert.equal(safeReturn('https://malo.example/', { APP_URL: 'https://app.test/' }, allowed), 'https://app.test/');
  const m = codeEmail({ code: '481906', link: 'https://x.test/?acceso=t', when: 'Hoy.' });
  assert.equal(m.subject, '481 906 es tu código de Entropía');
  assert.match(m.text, /https:\/\/x\.test\/\?acceso=t/);
});

test('D1: el esquema se puede repetir, migra lo del token y las consultas funcionan', async (t) => {
  const { sqliteD1 } = await import('./d1-shim.js');
  const { d1Store } = await import('../server/src/d1.js');
  const schema = new URL('../server/schema.sql', import.meta.url);
  const db = await sqliteD1(null);
  if (!db) { t.skip('node:sqlite no disponible'); return; }
  const sql = (await import('node:fs')).readFileSync(schema, 'utf8');
  // Datos del servidor antiguo (un solo usuario).
  db.exec(`CREATE TABLE snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, exported_at TEXT, updated_at TEXT NOT NULL);
    CREATE TABLE messages (id TEXT PRIMARY KEY, project_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, delivered_at TEXT);
    INSERT INTO snapshot VALUES (1, '${JSON.stringify(snap('Antiguo')).replace(/'/g, "''")}', NULL, '2026-12-01');
    INSERT INTO messages VALUES ('m1', NULL, '{"id":"m1","text":"hola","created":"2026-12-01"}', '2026-12-01', NULL);`);
  db.exec(sql);
  db.exec(sql);
  const mails = [];
  const env = { OWNER_EMAIL: 'yo@correo.com', MAILER: async (m) => { mails.push(m); } };
  const store = d1Store(db);
  const call = (path, { method = 'GET', body, token } = {}) => handleRequest(new Request(`${BASE}${path}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  }), env, store);
  await call('/auth/email/start', { method: 'POST', body: { email: 'yo@correo.com' } });
  const code = mails[0].text.match(/es (\d{3}) (\d{3})/).slice(1).join('');
  const r = await (await call('/auth/email/verify', { method: 'POST', body: { email: 'yo@correo.com', code } })).json();
  assert.equal(r.user.id, 'owner');
  assert.equal((await (await call('/api/estado', { token: r.token })).json()).data.projects[0].name, 'Antiguo');
  assert.equal((await (await call('/api/mensajes', { token: r.token })).json()).mensajes[0].text, 'hola');
  const k = await (await call('/auth/keys', { method: 'POST', token: r.token, body: { name: 'Codex' } })).json();
  await call('/api/eventos', { method: 'POST', token: k.key, body: { tool: 'codex', session: 'z', cwd: '/x/antiguo' } });
  const me = await (await call('/auth/me', { token: r.token })).json();
  assert.equal(me.keys[0].name, 'Codex');
  assert.equal((await (await call('/api/sesiones', { token: r.token })).json()).sesiones[0].projectName, 'Antiguo');
  assert.equal((await call('/auth/me', { method: 'DELETE', token: r.token, body: { confirm: 'yo@correo.com' } })).status, 200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM agent_sessions').first()).n, 0);
});

test('Conectar con GitHub: botón, token de solo lectura y renovación', async () => {
  const seen = [];
  const FETCH = async (url, init = {}) => {
    const u = String(url);
    const j = (b) => new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } });
    if (u.includes('login/oauth/access_token')) {
      const b = JSON.parse(init.body);
      seen.push(b);
      if (b.grant_type === 'refresh_token') return j(b.refresh_token === 'ghr_bueno' ? { access_token: 'ghu_nuevo', refresh_token: 'ghr_otro', expires_in: 28800 } : { error: 'bad_refresh_token' });
      return j({ access_token: 'ghu_x', refresh_token: 'ghr_bueno', expires_in: 28800 });
    }
    if (u.endsWith('/user')) return j({ id: 7, login: 'carl' });
    throw new Error(`fetch inesperado ${u}`);
  };
  const { call } = setup({ GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'sec', GH_APP_SLUG: 'entropia-app', FETCH });
  assert.equal((await (await call('/auth/config')).json()).githubApp, 'entropia-app');
  const s = await (await call('/auth/github/connect', { method: 'POST', body: { return: `${APP}/entropia/#ajustes` } })).json();
  const auth = new URL(s.url);
  assert.equal(auth.searchParams.get('redirect_uri'), `${BASE}/auth/oauth/github/callback`, 'misma vuelta que la entrada');
  const state = auth.searchParams.get('state');

  const back = await call(`/auth/oauth/github/callback?code=abc&state=${state}`);
  const to = new URL(back.headers.get('Location'));
  assert.equal(to.origin + to.pathname, `${APP}/entropia/`);
  assert.equal(to.searchParams.get('acceso'), null, 'no inicia sesión en Entropía');
  const ticket = to.searchParams.get('github');
  const t = await (await call('/auth/github/ticket', { method: 'POST', body: { ticket } })).json();
  assert.equal(t.token, 'ghu_x');
  assert.equal(t.refresh, 'ghr_bueno');
  assert.equal(t.login, 'carl');
  assert.ok(Date.parse(t.expires) > Date.now());
  assert.equal((await call('/auth/github/ticket', { method: 'POST', body: { ticket } })).status, 410, 'el pase solo vale una vez');

  const r = await (await call('/auth/github/refresh', { method: 'POST', body: { refresh: 'ghr_bueno' } })).json();
  assert.equal(r.token, 'ghu_nuevo');
  assert.equal(seen.at(-1).client_secret, 'sec');
  assert.equal((await call('/auth/github/refresh', { method: 'POST', body: { refresh: 'ghr_malo' } })).status, 401);

  const c = await (await call('/auth/github/connect', { method: 'POST', body: { return: `${APP}/entropia/` } })).json();
  const cancel = await call(`/auth/oauth/github/callback?error=access_denied&state=${new URL(c.url).searchParams.get('state')}`);
  assert.match(new URL(cancel.headers.get('Location')).searchParams.get('github_error'), /cancelado/);
});
