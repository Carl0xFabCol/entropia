import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, maskKey, currentPick, preferredModel, loadAi, saveAi } from '../js/ai-keys.js';
import { historyForModel, runAgent, systemPrompt, MEMORY_TOOLS } from '../js/ai-agent.js';

const TODAY = '2026-12-17';
const ask = (o) => runAgent({ key: 'k', model: 'm', today: TODAY, chat: [{ role: 'user', text: 'hola' }], ...o });
const memory = () => ({ block: '', remember: (text) => ({ item: { id: 'm1', text } }), forget: (id) => ({ item: { id, text: 'x' } }) });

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
  assert.deepEqual([...mem.keys()], ['entropia:ia']);
  const back = loadAi(storage);
  assert.equal(back.keys.length, 1);
  assert.deepEqual(currentPick(back), { keyId: 'k1', model: 'anthropic/claude-sonnet-4.5' });
  assert.equal(preferredModel('google', [{ id: 'gemini-2.5-pro' }, { id: 'gemini-2.5-flash' }]), 'gemini-2.5-flash');
});

test('historial en texto, alternando y empezando por la persona', () => {
  const h = historyForModel([
    { role: 'assistant', text: 'hola' },
    { role: 'user', text: 'a' },
    { role: 'user', text: 'b' },
    { role: 'assistant', text: 'vale' },
    { role: 'assistant', text: '', proposals: [{ title: 'de una versión anterior' }] },
    { role: 'error', text: 'falló' },
  ]);
  assert.deepEqual(h.map((m) => m.role), ['user', 'assistant']);
  assert.equal(h[0].text, 'a\n\nb');
  assert.equal(h[1].text, 'vale');
});

test('sin memoria no se envían herramientas, y el prompt lleva el progreso y los cursos', async () => {
  const sent = [];
  globalThis.fetch = async (url, opts) => { sent.push(JSON.parse(opts.body)); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Hola.' } }] }) }; };
  const out = await ask({ provider: 'openrouter', progress: 'Aprendizaje: racha 4 días.', courses: ['Álgebra visual'] });
  assert.equal(out.text, 'Hola.');
  assert.equal('tools' in sent[0], false);
  assert.match(sent[0].messages[0].content, /racha 4 días/);
  assert.match(sent[0].messages[0].content, /Álgebra visual/);
});

test('el chat ya no sabe nada de hábitos, proyectos ni finanzas', () => {
  const p = systemPrompt({ today: TODAY, progress: 'x', courses: ['a'], memory: true }) + JSON.stringify(MEMORY_TOOLS);
  assert.doesNotMatch(p, /hábito|finanzas|gasto|proyecto|hito|vacaciones/i);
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
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL', content: { parts: [] } }] }) });
  await assert.rejects(ask({ provider: 'google', memory: memory() }), /se ha liado/);
});

test('si falla el segundo paso, lo que ya había recordado se conserva', async () => {
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    if (n === 1) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'recordar', args: { texto: 'Estudia física' } } }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 20 } }) };
    return { ok: false, status: 400, headers: { get: () => null }, json: async () => ({ error: { message: 'raro' } }) };
  };
  const out = await ask({ provider: 'google', memory: memory() });
  assert.deepEqual(out.memories.map((m) => m.text), ['Estudia física']);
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
  const sent = [];
  const call = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: `c${sent.length}`, type: 'function', function: { name: 'inventada', arguments: '{"a":1}' } }] } }] }) });
  globalThis.fetch = async (u, o) => {
    const body = JSON.parse(o.body);
    sent.push(body);
    if (body.tool_choice === 'none') return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Vamos a verlo.' } }] }) };
    return call();
  };
  const out = await ask({ provider: 'openrouter', memory: memory() });
  assert.equal(out.text, 'Vamos a verlo.');
  assert.equal(sent.length, 3); // llamada, repetición detectada, respuesta forzada sin herramientas
  // Si ni así escribe, se dice claramente.
  globalThis.fetch = async () => call();
  assert.match((await ask({ provider: 'openrouter', memory: memory() })).text, /Prueba con otro modelo/);
});

test('se descartan los modelos que solo saben usar herramientas', async () => {
  const { toolOnly } = await import('../js/ai-providers.js');
  assert.ok(toolOnly({ id: 'scaledown/toolcall-fast:free' }));
  assert.ok(toolOnly({ id: 'x/y', description: 'It is constrained to the tools you provide' }));
  assert.ok(!toolOnly({ id: 'google/gemma-4-31b-it:free', description: 'Open model' }));
});
