import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sessionTitle, archiveCurrent, resumeSession, renameSession, deleteSession, sessionList, matchesSession,
  addMemory, removeMemory, editMemory, memoryBlock, SESSIONS_MAX, MEMORY_MAX,
} from '../js/ai-sessions.js';
import { emptyAi, loadAi, saveAi } from '../js/ai-keys.js';
import { systemPrompt, MEMORY_TOOLS } from '../js/ai-agent.js';

const msg = (role, text, at = '2026-12-17T10:00:00Z') => ({ id: Math.random().toString(36).slice(2), role, text, at });

test('título de la sesión: primer mensaje de la persona, recortado', () => {
  assert.equal(sessionTitle([msg('user', '  Quiero   leer más ')]), 'Quiero leer más');
  assert.equal(sessionTitle([]), 'Conversación');
  const long = sessionTitle([msg('user', 'a'.repeat(100))]);
  assert.equal(long.length, 60);
  assert.ok(long.endsWith('…'));
});

test('nueva conversación guarda la anterior; vacía no se guarda', () => {
  let ai = { ...emptyAi(), chat: [msg('user', 'Hola'), msg('assistant', 'Qué tal', '2026-12-17T10:01:00Z')] };
  ai = archiveCurrent(ai);
  assert.equal(ai.chat.length, 0);
  assert.equal(ai.sessions.length, 1);
  assert.equal(ai.sessions[0].title, 'Hola');
  assert.equal(ai.sessions[0].updated, '2026-12-17T10:01:00Z');
  ai = archiveCurrent(ai);
  assert.equal(ai.sessions.length, 1);
});

test('retomar una sesión la saca del historial y guarda la abierta; al volver a archivar no se duplica', () => {
  let ai = { ...emptyAi(), chat: [msg('user', 'Primera', '2026-12-10T10:00:00Z')] };
  ai = archiveCurrent(ai);
  const first = ai.sessions[0].id;
  ai.chat = [msg('user', 'Segunda', '2026-12-11T10:00:00Z')];
  ai = resumeSession(ai, first);
  assert.equal(ai.sessionId, first);
  assert.equal(ai.chat[0].text, 'Primera');
  assert.deepEqual(ai.sessions.map((s) => s.title), ['Segunda']);
  ai.chat.push(msg('user', 'Sigo', '2026-12-12T10:00:00Z'));
  ai = archiveCurrent(ai);
  assert.deepEqual(ai.sessions.map((s) => s.title), ['Primera', 'Segunda']);
  assert.equal(ai.sessions[0].id, first);
  assert.equal(ai.sessions[0].chat.length, 2);
});

test('renombrar, borrar, lista y búsqueda', () => {
  let ai = { ...emptyAi(), chat: [msg('user', 'Correr los lunes')] };
  ai = archiveCurrent(ai);
  const id = ai.sessions[0].id;
  ai = renameSession(ai, id, '  Plan de running ');
  assert.equal(ai.sessions[0].title, 'Plan de running');
  ai.chat = [msg('user', 'Leer')];
  ai = renameSession(ai, 'actual', 'Lectura');
  const list = sessionList(ai);
  assert.equal(list[0].current, true);
  assert.equal(list[0].title, 'Lectura');
  assert.ok(matchesSession(ai, list[1], 'lunes'));
  assert.ok(!matchesSession(ai, list[1], 'piano'));
  ai = deleteSession(ai, id);
  assert.equal(ai.sessions.length, 0);
});

test('el historial tiene tope', () => {
  let ai = emptyAi();
  for (let i = 0; i < SESSIONS_MAX + 5; i++) {
    ai.chat = [msg('user', `n${i}`, new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString())];
    ai = archiveCurrent(ai);
  }
  assert.equal(ai.sessions.length, SESSIONS_MAX);
  assert.equal(ai.sessions[0].title, `n${SESSIONS_MAX + 4}`);
});

test('memoria: añadir, sin duplicados, editar, borrar, tope', () => {
  let ai = emptyAi();
  let r = addMemory(ai, 'Prefiere entrenar por la mañana');
  ai = r.ai;
  assert.equal(ai.memory.length, 1);
  r = addMemory(ai, 'prefiere entrenar por la mañana');
  assert.equal(r.duplicate, true);
  assert.ok(addMemory(ai, '   ').error);
  const id = ai.memory[0].id;
  ai = editMemory(ai, id, 'Entrena a las 7');
  assert.equal(ai.memory[0].text, 'Entrena a las 7');
  assert.ok(removeMemory(ai, 'nada').error);
  ai = removeMemory(ai, id).ai;
  assert.equal(ai.memory.length, 0);
  for (let i = 0; i < MEMORY_MAX + 3; i++) ai = addMemory(ai, `dato ${i}`).ai;
  assert.equal(ai.memory.length, MEMORY_MAX);
  assert.equal(ai.memory[0].text, 'dato 3');
});

test('la memoria y el historial se guardan y se cargan', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  let ai = addMemory(emptyAi(), 'Le cuesta el fin de semana').ai;
  ai.chat = [msg('user', 'Hola')];
  ai = archiveCurrent(ai);
  saveAi(ai, storage);
  const back = loadAi(storage);
  assert.equal(back.memory[0].text, 'Le cuesta el fin de semana');
  assert.equal(back.sessions[0].title, 'Hola');
});

test('si el almacenamiento se llena, se sacrifican conversaciones antiguas', () => {
  let n = 0;
  const storage = { setItem: (k, v) => { n++; if (JSON.parse(v).sessions.length > 2) throw new Error('quota'); } };
  const ai = { ...emptyAi(), sessions: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, title: 't', chat: [] })) };
  assert.equal(saveAi(ai, storage), true);
  assert.equal(ai.sessions.length, 2);
  assert.ok(n > 1);
});

test('el prompt incluye la memoria y las herramientas recordar/olvidar', () => {
  const state = { goals: [], items: [], logs: {}, notes: {}, breaks: [], settings: {} };
  const mem = memoryBlock([{ id: 'm1', text: 'Trabaja de noche' }]);
  const p = systemPrompt(state, '2026-12-17', 'importantes', [], mem);
  assert.match(p, /\[m1\] Trabaja de noche/);
  assert.match(p, /recordar/);
  assert.doesNotMatch(systemPrompt(state, '2026-12-17', 'importantes', []), /memoria entre conversaciones/);
  assert.deepEqual(MEMORY_TOOLS.map((t) => t.name), ['recordar', 'olvidar']);
});

test('el agente guarda y olvida recuerdos al momento', async () => {
  const { runAgent, TOOLS, READ_TOOLS } = await import('../js/ai-agent.js');
  const state = { goals: [], items: [], logs: {}, notes: {}, breaks: [], settings: {} };
  let ai = addMemory(emptyAi(), 'Vive en Madrid').ai;
  const oldId = ai.memory[0].id;
  const replies = [
    { choices: [{ message: { content: '', tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'recordar', arguments: '{"texto":"Se ha mudado a Valencia"}' } },
      { id: 'c2', type: 'function', function: { name: 'olvidar', arguments: JSON.stringify({ id: oldId }) } },
    ] } }] },
    { choices: [{ message: { content: 'Apuntado.' } }] },
  ];
  const sent = [];
  globalThis.fetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return { ok: true, status: 200, json: async () => replies.shift() }; };
  const out = await runAgent({
    provider: 'openrouter', key: 'k', model: 'm', state, today: '2026-12-17', chat: [{ role: 'user', text: 'Me he mudado a Valencia' }],
    memory: {
      block: memoryBlock(ai.memory),
      remember: (t) => { const r = addMemory(ai, t); ai = r.ai; return r; },
      forget: (id) => { const r = removeMemory(ai, id); ai = r.ai; return r; },
    },
  });
  assert.equal(out.text, 'Apuntado.');
  assert.equal(out.proposals.length, 0);
  assert.deepEqual(out.memories.map((m) => m.action), ['saved', 'forgot']);
  assert.deepEqual(ai.memory.map((m) => m.text), ['Se ha mudado a Valencia']);
  assert.equal(sent[0].tools.length, TOOLS.length + READ_TOOLS.length + 2);
  assert.match(sent[0].messages[0].content, /Vive en Madrid/);
});
