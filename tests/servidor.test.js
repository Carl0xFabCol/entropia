import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest, projectFor, cleanEvent, mergeSession } from '../server/src/core.js';
import { parseInbox, readStateFile, stateFileText, INBOX_APP } from '../js/bridge.js';
import { emptyState, upsertProject } from '../js/store.js';
import { transcriptStats, claudeEvent, codexEvent, contextOutput } from '../server/hooks/entropia-hook.mjs';

// Almacén en memoria con la misma interfaz que d1.js.
function memoryStore() {
  let snap = null; let ops = []; const sessions = new Map(); let messages = [];
  return {
    readStateText: async () => snap,
    readState: async () => (snap ? readStateFile(snap) : { ok: false, error: 'El servidor aún no tiene tus datos.' }),
    writeState: async (t) => { snap = t; },
    readInbox: async () => parseInbox(JSON.stringify({ app: INBOX_APP, ops })),
    addOp: async (op) => { ops.push(op); },
    ackOps: async (ids) => { ops = ops.filter((o) => !ids.includes(o.id)); },
    getSession: async (id) => sessions.get(id) || null,
    putSession: async (s) => { sessions.set(s.id, s); },
    listSessions: async (n) => [...sessions.values()].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, n),
    addMessage: async (m) => { messages.push(m); },
    listMessages: async () => [...messages].reverse(),
    takeMessages: async (pid, sid) => {
      const now = new Date().toISOString();
      const out = messages.filter((m) => !m.delivered && (!m.projectId || m.projectId === pid));
      out.forEach((m) => { m.delivered = now; m.deliveredTo = sid; });
      return out.map((m) => ({ id: m.id, texto: m.text, creado: m.created }));
    },
    deleteMessage: async (id) => { messages = messages.filter((m) => m.id !== id); },
  };
}

const env = { ENTROPIA_TOKEN: 'secreto-de-prueba', TIME_ZONE: 'Europe/Madrid' };
const BASE = 'https://servidor.test';
const call = (store, path, { method = 'GET', body, token = env.ENTROPIA_TOKEN, origin } = {}) => handleRequest(new Request(`${BASE}${path}`, {
  method, body: body === undefined ? undefined : JSON.stringify(body),
  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}), 'Content-Type': 'application/json' },
}), env, store);

function state() {
  let s = { ...emptyState(), settings: { onboarded: true } };
  s = upsertProject(s, { id: 'p1', name: 'Entropía', links: { repo: 'https://github.com/Carl0xFabCol/entropia' } });
  s = upsertProject(s, { id: 'p2', name: 'Mi Web', links: {} });
  return s;
}

test('sin token o con token malo no deja pasar; CORS solo para la app', async () => {
  const st = memoryStore();
  assert.equal((await call(st, '/api/bandeja', { token: null })).status, 401);
  assert.equal((await call(st, '/api/bandeja', { token: 'secreto-de-prueba-mal' })).status, 401);
  assert.equal((await call(st, '/api/bandeja')).status, 200);
  const pre = await handleRequest(new Request(`${BASE}/api/estado`, { method: 'OPTIONS', headers: { Origin: 'https://carl0xfabcol.github.io' } }), env, st);
  assert.equal(pre.headers.get('Access-Control-Allow-Origin'), 'https://carl0xfabcol.github.io');
  const evil = await call(st, '/api/bandeja', { origin: 'https://malo.example' });
  assert.equal(evil.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await handleRequest(new Request(`${BASE}/mcp?key=secreto-de-prueba`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }), env, st)).status, 200);
});

test('flujo completo: la app sube datos, un agente apunta por MCP y la app lo recoge', async () => {
  const st = memoryStore();
  assert.equal((await call(st, '/api/estado', { method: 'PUT', body: { nada: 1 } })).status, 400);
  assert.equal((await call(st, '/api/estado', { method: 'PUT', body: JSON.parse(stateFileText(state())) })).status, 200);
  const list = await (await call(st, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } })).json();
  assert.ok(list.result.tools.some((t) => t.name === 'sesiones'));
  const r = await (await call(st, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'registrar_logro', arguments: { texto: 'Servidor remoto', proyecto: 'Entropía' } } } })).json();
  assert.match(r.result.content[0].text, /Hecho/);
  assert.equal((await call(st, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } })).status, 202);
  const inbox = await (await call(st, '/api/bandeja')).json();
  assert.equal(inbox.ops.length, 1);
  await call(st, '/api/bandeja/hecho', { method: 'POST', body: { ids: [inbox.ops[0].id] } });
  assert.equal((await (await call(st, '/api/bandeja')).json()).ops.length, 0);
  assert.equal((await call(st, '/api/estado')).status, 200);
});

test('eventos de sesiones: proyecto por repo o carpeta, y mensajes para la próxima sesión', async () => {
  const st = memoryStore();
  await call(st, '/api/estado', { method: 'PUT', body: JSON.parse(stateFileText(state())) });
  await call(st, '/api/mensajes', { method: 'POST', body: { proyecto: 'p1', texto: 'Revisa el PR 16' } });
  await call(st, '/api/mensajes', { method: 'POST', body: { proyecto: 'p2', texto: 'Para otra' } });
  const start = await (await call(st, '/api/eventos', { method: 'POST', body: { tool: 'claude-code', session: 's1', event: 'start', cwd: '/home/c/entropia', repo: 'git@github.com:Carl0xFabCol/entropia.git', branch: 'main' } })).json();
  assert.equal(start.proyecto.id, 'p1');
  assert.deepEqual(start.mensajes.map((m) => m.texto), ['Revisa el PR 16']);
  const again = await (await call(st, '/api/eventos', { method: 'POST', body: { tool: 'claude-code', session: 's1', event: 'turn', turns: 3, tokensOut: 900, last: 'Listo', title: 'Arregla el login' } })).json();
  assert.deepEqual(again.mensajes, [], 'un mensaje se entrega una sola vez');
  await call(st, '/api/eventos', { method: 'POST', body: { tool: 'codex', session: 't9', cwd: 'C:\\Users\\c\\mi-web' } });
  await call(st, '/api/eventos', { method: 'POST', body: { tool: 'codex', session: 't9', cwd: 'C:\\Users\\c\\mi-web' } });
  const { sesiones } = await (await call(st, '/api/sesiones')).json();
  const s1 = sesiones.find((s) => s.session === 's1');
  assert.deepEqual([s1.projectName, s1.repo, s1.turns, s1.title, s1.branch], ['Entropía', 'Carl0xFabCol/entropia', 3, 'Arregla el login', 'main']);
  const t9 = sesiones.find((s) => s.session === 't9');
  assert.deepEqual([t9.projectName, t9.turns], ['Mi Web', 2]);
  const msgs = (await (await call(st, '/api/mensajes')).json()).mensajes;
  assert.equal(msgs.find((m) => m.projectId === 'p1').deliveredTo, 'claude-code:s1');
  const mcp = await (await call(st, '/mcp', { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sesiones', arguments: { proyecto: 'mi web' } } } })).json();
  assert.match(mcp.result.content[0].text, /Codex · Mi Web/);
  assert.equal((await call(st, '/api/eventos', { method: 'POST', body: { tool: 'otro', session: 'x' } })).status, 400);
});

test('projectFor, cleanEvent y mergeSession', () => {
  assert.equal(projectFor(state(), { repo: 'carl0xfabcol/entropia' }).id, 'p1');
  assert.equal(projectFor(state(), { cwd: '/x/Entropia' }).id, 'p1');
  assert.equal(projectFor(state(), { cwd: '/x/otra' }), null);
  assert.equal(cleanEvent({ tool: 'codex', session: 'a', repo: 'https://github.com/a/b.git' }).repo, 'a/b');
  const e = cleanEvent({ tool: 'claude-code', session: 'a', event: 'end', at: '2026-12-18T10:00:00Z' });
  assert.equal(mergeSession(null, e).ended, '2026-12-18T10:00:00.000Z');
});

test('hook: lee el transcript de Claude Code y el aviso de Codex', () => {
  const lines = [
    { type: 'user', message: { role: 'user', content: 'Añade el servidor' } },
    { type: 'assistant', message: { model: 'claude-x', content: [{ type: 'text', text: 'Hecho.' }], usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 5 } } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] } },
    { type: 'user', message: { role: 'user', content: '<command-name>/clear</command-name>' } },
  ].map((l) => JSON.stringify(l)).join('\n');
  assert.deepEqual(transcriptStats(`${lines}\nbasura`), { turns: 1, tokensIn: 100, tokensOut: 5, title: 'Añade el servidor', last: 'Hecho.', model: 'claude-x' });
  const ev = claudeEvent({ session_id: 's', hook_event_name: 'SessionEnd', cwd: '/x' }, {}, { repo: 'r', branch: 'b' });
  assert.deepEqual([ev.event, ev.repo, ev.branch], ['end', 'r', 'b']);
  assert.equal(codexEvent({ type: 'other' }), null);
  assert.equal(codexEvent({ type: 'agent-turn-complete', 'thread-id': 't', 'input-messages': ['Hola'], 'last-assistant-message': 'Adiós' }).title, 'Hola');
  assert.equal(contextOutput('Stop', [{ texto: 'x' }]), null);
  assert.match(contextOutput('SessionStart', [{ texto: 'Revisa el PR' }]).hookSpecificOutput.additionalContext, /Revisa el PR/);
});

test('cliente de la app: sincroniza con el servidor de principio a fin', async () => {
  const { syncRemote, cleanUrl, lastSessionByProject } = await import('../js/remote.js');
  const { prepareOp } = await import('../js/bridge.js');
  const st = memoryStore();
  const s = state();
  await st.addOp(prepareOp(s, 'crear_hito', { proyecto: 'p1', nombre: 'Servidor remoto' }, '2026-12-18').op);
  await st.putSession({ id: 'codex:1', tool: 'codex', session: '1', started: '2026-12-18T09:00:00Z', updated: '2026-12-18T10:00:00Z', projectId: 'p1' });
  const fetchFn = (url, init) => handleRequest(new Request(url, init), env, st);
  const r = await syncRemote(s, { url: BASE, token: env.ENTROPIA_TOKEN, seen: [], sessions: [], messages: [] }, { fetchFn });
  assert.equal(r.applied.length, 1);
  assert.equal(r.state.milestones[0].name, 'Servidor remoto');
  assert.equal((await st.readInbox()).ops.length, 0);
  assert.equal((await st.readState()).state.milestones.length, 1, 'la foto del servidor ya lleva el hito');
  assert.equal(lastSessionByProject(r.remote.sessions).p1.tool, 'codex');
  await assert.rejects(syncRemote(s, { url: BASE, token: 'mal', seen: [] }, { fetchFn }), /token/);
  assert.equal(cleanUrl('mi-servidor.workers.dev/'), 'https://mi-servidor.workers.dev');
  assert.equal(cleanUrl('http://ejemplo.com'), null);
});
