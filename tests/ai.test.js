import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, maskKey, currentPick, preferredModel, loadAi, saveAi } from '../js/ai-keys.js';
import { describe as describeProp, apply, buildContext, readDays, historyForModel, TOOLS, READ_TOOLS, runAgent } from '../js/ai-agent.js';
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
  assert.equal(h[1].text, 'vale');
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
  assert.equal(sent[0].tools.length, TOOLS.length + READ_TOOLS.length);
});

import { isFree, friendly, listModels } from '../js/ai-providers.js';
import { addUsage, usageSummary, emptyAi } from '../js/ai-keys.js';
import { encodeWav, pickTranscriber } from '../js/ai-voice.js';

test('modelos gratuitos', () => {
  assert.ok(isFree('openrouter', { id: 'meta/llama:free' }));
  assert.ok(isFree('openrouter', { id: 'x/y', free: true }));
  assert.ok(!isFree('openrouter', { id: 'x/y' }));
  assert.ok(isFree('google', { id: 'gemini-3-flash-preview' }));
  assert.ok(isFree('google', { id: 'gemini-flash-lite-latest' }));
  assert.ok(!isFree('google', { id: 'gemini-3-pro-preview' }));
  assert.ok(!isFree('anthropic', { id: 'claude-haiku-4-5' }));
});

test('errores legibles y con el detalle del proveedor', () => {
  assert.match(friendly(503, { error: { message: 'The model is overloaded.' } }, 'Google'), /Google está saturado.*503.*overloaded/);
  assert.match(friendly(429, { error: { message: 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 20 per day' } }, 'Google'), /límite gratuito de Google por hoy/);
  assert.match(friendly(429, {}, 'OpenRouter', 30), /30 s/);
  assert.equal(friendly(400, { error: { message: 'API key not valid.' } }, 'Google'), 'La clave no es válida o no tiene permiso.');
});

test('reintenta cuando el proveedor está saturado', async () => {
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    if (n < 3) return { ok: false, status: 503, headers: { get: () => null }, json: async () => ({ error: { message: 'overloaded' } }) };
    return { ok: true, status: 200, json: async () => ({ models: [{ name: 'models/gemini-3-flash', displayName: 'Flash', supportedGenerationMethods: ['generateContent'] }] }) };
  };
  const t0 = Date.now();
  const models = await listModels('google', 'AIza-x');
  assert.equal(n, 3);
  assert.equal(models[0].id, 'gemini-3-flash');
  assert.ok(Date.now() - t0 >= 1400);
});

test('una respuesta vacía de Gemini da un error claro', async () => {
  const s = upsertItem(emptyState(), habit());
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL', content: { parts: [] } }] }) });
  await assert.rejects(runAgent({ provider: 'google', key: 'k', model: 'm', state: s, today: TODAY, chat: [{ role: 'user', text: 'hola' }] }), /se ha liado/);
});

test('si falla el segundo paso, las propuestas ya hechas se conservan', async () => {
  const s = upsertItem(emptyState(), habit());
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    if (n === 1) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'crear_habito', args: { nombre: 'Meditar', dias: [0] } } }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20 } }) };
    return { ok: false, status: 400, headers: { get: () => null }, json: async () => ({ error: { message: 'raro' } }) };
  };
  const out = await runAgent({ provider: 'google', key: 'k', model: 'm', state: s, today: TODAY, chat: [{ role: 'user', text: 'hola' }] });
  assert.equal(out.proposals.length, 1);
  assert.match(out.text, /No he podido terminar/);
  assert.deepEqual([out.usage.input, out.usage.output, out.usage.requests], [1000, 20, 1]);
});

test('registro de consumo', () => {
  let ai = emptyAi();
  ai = addUsage(ai, { provider: 'openrouter', model: 'a', input: 100, output: 10, cost: 0.002 });
  ai = addUsage(ai, { provider: 'openrouter', model: 'a', input: 50, output: 5, cost: 0.001 });
  ai = addUsage(ai, { provider: 'google', model: 'b', kind: 'voz', input: 300, output: 30 });
  ai.usage.push({ at: '2020-01-01T10:00:00Z', provider: 'google', model: 'b', input: 1, output: 1, requests: 1 });
  const s = usageSummary(ai.usage);
  assert.equal(s.today.input, 450);
  assert.equal(s.all.requests, 4);
  assert.ok(Math.abs(s.today.cost - 0.003) < 1e-9);
  assert.equal(s.models[0].model, 'b');
});

test('voz: WAV válido y elección de clave para transcribir', () => {
  const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16000);
  assert.equal(wav.size, 44 + 8);
  const keys = [{ id: 'a', provider: 'anthropic' }, { id: 'o', provider: 'openai' }, { id: 'g', provider: 'google' }];
  assert.equal(pickTranscriber(keys, 'a').id, 'g');
  assert.equal(pickTranscriber(keys, 'o').id, 'o');
  assert.equal(pickTranscriber([{ id: 'a', provider: 'anthropic' }], 'a'), null);
});

test('modelo de Google por defecto: Flash, no Flash-Lite ni Pro', () => {
  const ids = ['gemini-flash-lite-latest', 'gemini-3-pro-preview', 'gemini-3-flash-preview', 'gemini-2.5-flash-lite'].map((id) => ({ id }));
  assert.equal(preferredModel('google', ids), 'gemini-3-flash-preview');
  assert.equal(preferredModel('google', [...ids, { id: 'gemini-flash-latest' }]), 'gemini-flash-latest');
});

import { diffPatch, applyPatch, needsConfirm, systemPrompt } from '../js/ai-agent.js';

test('deshacer: el parche solo revierte lo que tocó el cambio', () => {
  let s = upsertItem(emptyState(), habit());
  const r = apply(s, 'crear_habito', { nombre: 'Correr', dias: [0], objetivo: 'Salud' }, TODAY);
  const patch = diffPatch(s, r.state);
  // Después, la persona marca otra cosa: deshacer no lo pisa.
  const later = apply(r.state, 'marcar_tarea', { id: 'h1', dia: 'hoy', valor: 1 }, TODAY).state;
  const undone = applyPatch(later, patch);
  assert.deepEqual(undone.items.map((i) => i.name), ['Leer']);
  assert.equal(undone.goals.length, 0);
  assert.equal(undone.logs[TODAY].h1, true);
  // Ajustes y notas
  const t = apply(s, 'cambiar_ajustes', { tema: 'claro' }, TODAY).state;
  assert.equal(applyPatch(t, diffPatch(s, t)).settings.theme, s.settings.theme ?? null);
  const n = apply({ ...s, notes: { [TODAY]: 'antes' } }, 'escribir_nota', { dia: 'hoy', texto: 'después' }, TODAY).state;
  assert.equal(applyPatch(n, diffPatch({ ...s, notes: { [TODAY]: 'antes' } }, n)).notes[TODAY], 'antes');
});

test('modo de confirmación y cambios rápidos aplicados al momento', async () => {
  assert.equal(needsConfirm('cambiar_ajustes', 'importantes'), false);
  assert.equal(needsConfirm('crear_habito', 'importantes'), true);
  assert.equal(needsConfirm('cambiar_ajustes', 'todo'), true);
  assert.equal(needsConfirm('eliminar_tarea', 'nada'), false);
  assert.match(systemPrompt(emptyState(), TODAY, 'importantes', [{ role: 'assistant', proposals: [{ title: 'Cambiar ajustes', lines: ['Tema claro'], status: 'applied' }] }]), /Cambiar ajustes \(Tema claro\): aplicado/);

  let live = upsertItem(emptyState(), habit());
  const replies = [
    { choices: [{ message: { content: '', tool_calls: [
      { id: 'a', type: 'function', function: { name: 'cambiar_ajustes', arguments: '{"tema":"claro"}' } },
      { id: 'b', type: 'function', function: { name: 'crear_habito', arguments: '{"nombre":"Correr","dias":[0]}' } },
    ] } }] },
    { choices: [{ message: { content: 'Listo.' } }] },
  ];
  const sent = [];
  globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => replies.shift() }; };
  const out = await runAgent({
    provider: 'openai', key: 'k', model: 'm', state: () => live, today: TODAY, chat: [{ role: 'user', text: 'claro y correr' }], mode: 'importantes',
    applyNow: (p) => { const r = apply(live, p.tool, p.args, TODAY); live = r.state; p.status = 'applied'; return { ok: true }; },
  });
  assert.equal(live.settings.theme, 'light');
  assert.deepEqual(out.proposals.map((p) => p.status), ['applied', 'pending']);
  const tools = sent[1].messages.filter((m) => m.role === 'tool').map((m) => m.content);
  assert.match(tools[0], /Aplicado ya/);
  assert.match(tools[1], /Tarjeta mostrada/);
});

import { specialties, dueForCheck, checkModel, healthKey } from '../js/ai-models.js';

test('especialidades de cada modelo', () => {
  assert.deepEqual(specialties('google', { id: 'gemini-flash-lite-latest', name: 'Gemini Flash-Lite' }), ['rápido']);
  assert.ok(specialties('openrouter', { id: 'qwen/qwen3-coder:free', name: 'Qwen3 Coder', description: 'agentic coding model' }).includes('código'));
  assert.ok(specialties('openrouter', { id: 'nvidia/nemotron-3.5-super-vl:free', name: 'Nemotron VL', vision: true }).includes('visión'));
  assert.ok(specialties('anthropic', { id: 'claude-opus-4-5', name: 'Claude Opus 4.5' }).includes('potente'));
  assert.deepEqual(specialties('openai', { id: 'x', name: 'x' }), ['uso general']);
  assert.ok(specialties('openai', { id: 'gpt-5-mini', name: 'gpt-5-mini' }).length <= 3);
});

test('comprobación de modelos gratuitos', async () => {
  const k = { id: 'k', provider: 'openrouter', key: 'sk-or', models: [{ id: 'a/b:free', free: true }, { id: 'c/d' }] };
  assert.deepEqual(dueForCheck(k, {}).map((m) => m.id), ['a/b:free']);
  assert.deepEqual(dueForCheck(k, { [healthKey('k', 'a/b:free')]: { ok: true, at: new Date().toISOString() } }), []);
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ data: { endpoints: [{ status: 0, uptime_last_5m: 100 }] } }), url });
  assert.equal((await checkModel(k, k.models[0])).ok, true);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: { endpoints: [{ status: -2, uptime_last_5m: 0 }] } }) });
  assert.equal((await checkModel(k, k.models[0])).ok, false);
  const g = { id: 'g', provider: 'google', key: 'AIza', models: [{ id: 'gemini-flash-latest' }] };
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  const h = await checkModel(g, g.models[0]);
  assert.equal(h.ok, false);
  assert.equal(h.limited, true);
});

test('un modelo que solo llama herramientas no se queda en bucle', async () => {
  const s = upsertItem(emptyState(), habit());
  const sent = [];
  globalThis.fetch = async (u, o) => {
    const body = JSON.parse(o.body);
    sent.push(body);
    if (body.tool_choice === 'none') return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Esta semana vas al 80 %.' } }] }) };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: `c${sent.length}`, type: 'function', function: { name: 'leer_dias', arguments: '{"desde":"2026-12-14","hasta":"2026-12-17"}' } }] } }] }) };
  };
  const out = await runAgent({ provider: 'openrouter', key: 'k', model: 'm', state: s, today: TODAY, chat: [{ role: 'user', text: '¿qué tal la semana?' }] });
  assert.equal(out.text, 'Esta semana vas al 80 %.');
  assert.equal(sent.length, 3); // llamada, repetición detectada, respuesta forzada sin herramientas
  // Si ni así escribe, se dice claramente.
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: 'x', type: 'function', function: { name: 'leer_dias', arguments: '{"desde":"2026-12-14","hasta":"2026-12-17"}' } }] } }] }) });
  const out2 = await runAgent({ provider: 'openrouter', key: 'k', model: 'm', state: s, today: TODAY, chat: [{ role: 'user', text: 'hola' }] });
  assert.match(out2.text, /Prueba con otro modelo/);
});

test('se descartan los modelos que solo saben usar herramientas', async () => {
  const { toolOnly } = await import('../js/ai-providers.js');
  assert.ok(toolOnly({ id: 'scaledown/toolcall-fast:free' }));
  assert.ok(toolOnly({ id: 'x/y', description: 'It is constrained to the tools you provide' }));
  assert.ok(!toolOnly({ id: 'google/gemma-4-31b-it:free', description: 'Open model' }));
});
