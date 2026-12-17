import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, maskKey, currentPick, preferredModel, loadAi, saveAi } from '../js/ai-keys.js';
import { describe as describeProp, apply, buildContext, readDays, historyForModel, TOOLS, runAgent } from '../js/ai-agent.js';
import { emptyState, upsertItem, isPausedNow } from '../js/store.js';
import { dayStats } from '../js/logic.js';

const TODAY = '2026-12-17';
const habit = (o = {}) => ({ id: 'h1', kind: 'habit', name: 'Leer', goalId: null, days: [0, 1, 2, 3, 4, 5, 6],
  schedule: [{ from: '2026-12-01', days: [0, 1, 2, 3, 4, 5, 6] }], start: '2026-12-01', end: null, pauses: [], target: null, unit: '', ...o });

test('detecta el proveedor por la clave', () => {
  assert.equal(detectProvider('sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123'), 'anthropic');
  assert.equal(detectProvider('sk-or-v1-0123456789abcdef0123456789abcdef'), 'openrouter');
  assert.equal(detectProvider('sk-proj-abcdefghijklmnopqrstuvwxyz_0123'), 'openai');
  assert.equal(detectProvider('sk-abcdefghijklmnopqrstuvwxyz0123456789'), 'openai');
  assert.equal(detectProvider('AIzaSyA1b2C3d4E5f6G7h8I9j0KlMnOpQrStUv'), 'google');
  assert.equal(detectProvider('AQ.Ab8RN6Kabcdefghijklmnopqrstuvwxyz'), 'google');
  assert.equal(detectProvider('  sk-or-v1-0123456789abcdef0123456789abcdef  '), 'openrouter');
  assert.equal(detectProvider('hola-que-tal-esto-no-es-una-clave'), null);
  assert.equal(detectProvider('sk-'), null);
});

test('enmascara la clave', () => {
  assert.equal(maskKey('sk-or-v1-0123456789abcdef0123456789abcdef'), 'sk-or-v1-…cdef');
  assert.equal(maskKey('sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123'), 'sk-ant-api03-…0123');
  assert.equal(maskKey('AIzaSyA1b2C3d4E5f6G7h8I9j0KlMnOpQrStUv'), 'AIza…StUv');
  assert.ok(!maskKey('sk-proj-abcdefghijklmnopqrstuvwxyz_0123').includes('abcdefgh'));
});

test('las claves se guardan aparte y el modelo elegido sobrevive a borrar claves', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const ai = { keys: [{ id: 'k1', provider: 'openrouter', key: 'sk-or-v1-x', models: [{ id: 'openai/gpt-5-mini' }, { id: 'anthropic/claude-sonnet-4.5' }] }], pick: { keyId: 'zz', model: 'nada' }, chat: [] };
  saveAi(ai, storage);
  assert.ok(!mem.has('entropia:v1'));
  const back = loadAi(storage);
  assert.equal(back.keys.length, 1);
  assert.deepEqual(currentPick(back), { keyId: 'k1', model: 'anthropic/claude-sonnet-4.5' });
  assert.equal(preferredModel('google', [{ id: 'gemini-2.5-pro' }, { id: 'gemini-2.5-flash' }]), 'gemini-2.5-flash');
});

test('propuestas: validación y aplicación', () => {
  let s = upsertItem(emptyState(), habit());
  assert.ok(describeProp(s, 'crear_habito', { nombre: 'Correr', dias: [] }, TODAY).error);
  assert.ok(describeProp(s, 'editar_tarea', { id: 'nope', nombre: 'x' }, TODAY).error);
  const d = describeProp(s, 'crear_habito', { nombre: 'Correr', dias: [0, 2, 4], objetivo: 'Salud' }, TODAY);
  assert.equal(d.title, 'Nuevo hábito «Correr»');
  assert.ok(d.lines.some((l) => l.includes('Objetivo nuevo «Salud»')));

  let r = apply(s, 'crear_habito', { nombre: 'Correr', dias: [4, 0, 2, 2], objetivo: 'Salud' }, TODAY);
  s = r.state;
  const run = s.items.find((i) => i.name === 'Correr');
  assert.deepEqual(run.days, [0, 2, 4]);
  assert.equal(s.goals.length, 1);
  assert.equal(run.goalId, s.goals[0].id);
  // Crear el objetivo después no lo duplica.
  s = apply(s, 'crear_objetivo', { nombre: 'salud', color: 'rosa' }, TODAY).state;
  assert.equal(s.goals.length, 1);
  assert.equal(s.goals[0].color, 'rosa');

  // Cambiar días no repinta el pasado.
  s = apply(s, 'editar_tarea', { id: 'h1', dias: [5, 6] }, TODAY).state;
  const h = s.items.find((i) => i.id === 'h1');
  assert.deepEqual(h.schedule.at(-1), { from: TODAY, days: [5, 6] });
  assert.equal(dayStats(s, '2026-12-16', TODAY).total, 1);

  s = apply(s, 'pausar_habito', { id: 'h1', hasta: '2026-12-31' }, TODAY).state;
  assert.ok(isPausedNow(s.items.find((i) => i.id === 'h1'), TODAY));
  assert.ok(apply(s, 'pausar_habito', { id: 'h1' }, TODAY).error);

  r = apply(s, 'marcar_tarea', { id: run.id, dia: 'hoy', valor: 1 }, TODAY); // jueves: no toca correr
  assert.ok(r.error);
  assert.ok(apply(s, 'marcar_tarea', { id: run.id, dia: 'ayer', valor: 1 }, TODAY).error); // se creó hoy
  const fresh = upsertItem(emptyState(), habit({ target: 8, unit: 'vasos' }));
  r = apply(fresh, 'marcar_tarea', { id: 'h1', dia: 'ayer', valor: 5 }, TODAY);
  assert.equal(r.state.logs['2026-12-16'].h1, 5);

  assert.ok(apply(s, 'programar_vacaciones', { desde: '2026-01-01' }, TODAY).error);
  s = apply(s, 'programar_vacaciones', { desde: '2026-12-24', hasta: '2026-12-31' }, TODAY).state;
  assert.equal(s.breaks.length, 1);
  assert.ok(apply(s, 'cambiar_ajustes', { recordatorio: '25:00' }, TODAY).error);
  s = apply(s, 'cambiar_ajustes', { tema: 'claro', recordatorio: '21:30' }, TODAY).state;
  assert.equal(s.settings.theme, 'light');
  assert.equal(s.settings.reminder, '21:30');
});

test('contexto y lectura de días', () => {
  let s = upsertItem(emptyState(), habit());
  s = { ...s, logs: { '2026-12-16': { h1: true } }, notes: { '2026-12-16': 'Buen día' } };
  const ctx = buildContext(s, TODAY);
  assert.ok(ctx.includes('id=h1'));
  assert.ok(ctx.includes('2026-12-16 (miércoles): 100 % · Leer ✓ · nota: «Buen día»'));
  assert.equal(readDays(s, '2026-12-15', '2026-12-16', TODAY).dias.length, 2);
  assert.ok(readDays(s, '2020-01-01', '2026-12-16', TODAY).error);
});

test('historial en texto, alternando y empezando por la persona', () => {
  const h = historyForModel([
    { role: 'assistant', text: 'hola' },
    { role: 'user', text: 'a' },
    { role: 'user', text: 'b' },
    { role: 'assistant', text: 'vale', proposals: [{ title: 'Nuevo hábito «X»', status: 'applied' }] },
    { role: 'error', text: 'falló' },
  ]);
  assert.deepEqual(h.map((m) => m.role), ['user', 'assistant']);
  assert.equal(h[0].text, 'a\n\nb');
  assert.ok(h[1].text.includes('aplicada'));
});

test('el agente convierte las llamadas en propuestas (con un proveedor simulado)', async () => {
  const s = upsertItem(emptyState(), habit());
  const replies = [
    { choices: [{ message: { content: '', tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'leer_dias', arguments: '{"desde":"2026-12-10","hasta":"2026-12-16"}' } },
      { id: 'c2', type: 'function', function: { name: 'crear_habito', arguments: '{"nombre":"Meditar","dias":[0,1,2,3,4]}' } },
      { id: 'c3', type: 'function', function: { name: 'pausar_habito', arguments: '{"id":"nope"}' } },
    ] } }] },
    { choices: [{ message: { content: 'Te propongo meditar entre semana.' } }] },
  ];
  const sent = [];
  globalThis.fetch = async (url, opts) => {
    sent.push(JSON.parse(opts.body));
    return { ok: true, status: 200, json: async () => replies.shift() };
  };
  const out = await runAgent({ provider: 'openrouter', key: 'k', model: 'm', state: s, today: TODAY, chat: [{ role: 'user', text: 'hola' }] });
  assert.equal(out.text, 'Te propongo meditar entre semana.');
  assert.equal(out.proposals.length, 1);
  assert.equal(out.proposals[0].tool, 'crear_habito');
  const toolMsgs = sent[1].messages.filter((m) => m.role === 'tool');
  assert.equal(toolMsgs.length, 3);
  assert.ok(toolMsgs[2].content.includes('error'));
  assert.equal(sent[0].tools.length, TOOLS.length);
});
