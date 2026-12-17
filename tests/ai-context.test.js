import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildContext, buildBaseContext, readProgress, readItem, systemPrompt, historyForModel } from '../js/ai-agent.js';
import { emptyState, upsertItem, upsertGoal, setLog } from '../js/store.js';
import { addDays, range } from '../js/dates.js';

const TODAY = '2026-12-17'; // jueves
const habit = (o = {}) => ({ id: 'h1', kind: 'habit', name: 'Leer', goalId: null, days: [0, 1, 2, 3, 4, 5, 6],
  schedule: [{ from: '2026-11-01', days: [0, 1, 2, 3, 4, 5, 6] }], start: '2026-11-01', end: null, pauses: [], target: null, unit: '', ...o });

function sample() {
  let s = upsertGoal(emptyState(), { id: 'g1', name: 'Salud', color: 'amber' });
  s = upsertItem(s, habit({ goalId: 'g1' }));
  s = upsertItem(s, habit({ id: 'h2', name: 'Correr', days: [0, 2, 4], schedule: [{ from: '2026-11-01', days: [0, 2, 4] }], goalId: 'g1' }));
  s = upsertItem(s, habit({ id: 'h3', name: 'Agua', target: 8, unit: 'vasos' }));
  s = upsertItem(s, { id: 'e1', kind: 'event', name: 'Dentista', date: '2026-12-02', goalId: null });
  for (const k of range('2026-11-18', TODAY)) {
    s = setLog(s, k, 'h1', 1);
    if (k.endsWith('5')) s = setLog(s, k, 'h3', 8);
  }
  s.notes = { [TODAY]: 'Buen día' };
  return s;
}

test('el contexto mínimo es mucho más corto y lleva lo indispensable', () => {
  const s = sample();
  const base = buildBaseContext(s, TODAY);
  const full = buildContext(s, TODAY);
  assert.ok(base.length * 3 < full.length, `${base.length} vs ${full.length}`);
  assert.match(base, /h2 · hábito «Correr» · LXV · obj g1/);
  assert.match(base, /h3 · hábito «Agua» · diario · meta 8 vasos/);
  assert.match(base, /g1 · «Salud»/);
  assert.match(base, /2026-12-17 \(jueves\)/);
  assert.match(base, /nota: «Buen día»/);
  assert.doesNotMatch(base, /Dentista/); // evento pasado: se consulta si hace falta
  assert.match(base, /1 más entre eventos pasados/);
});

test('el prompt mínimo pide consultar antes de dar cifras', () => {
  const p = systemPrompt(sample(), TODAY, 'importantes', [], null, 'minimo');
  assert.match(p, /leer_progreso/);
  assert.doesNotMatch(p, /Últimos 30 días/);
  assert.match(systemPrompt(sample(), TODAY, 'importantes', [], null, 'completo'), /Últimos 30 días/);
});

test('leer_progreso resume por periodo, tarea y objetivo', () => {
  const s = sample();
  const w = readProgress(s, { periodo: 'semana' }, TODAY);
  assert.equal(w.tramo, '2026-12-14 a 2026-12-17 (4 días)');
  assert.ok(w.por_tarea.some((l) => l.startsWith('h1 «Leer»: 4/4')));
  assert.ok(w.por_tarea.some((l) => l.startsWith('h2 «Correr»: 0/2')));
  const g = readProgress(s, { periodo: '30dias', id: 'g1' }, TODAY);
  assert.equal(g.ambito, 'objetivo «Salud»');
  assert.ok(g.por_tarea.every((l) => !l.includes('Agua')));
  const t = readProgress(s, { desde: '2026-12-01', hasta: '2026-12-17', id: 'h3' }, TODAY);
  assert.match(t.por_tarea[0], /h3 «Agua»: 2\/17 días cumplidos .* total 16 vasos/);
  assert.ok(readProgress(s, { id: 'zz' }, TODAY).error);
  assert.ok(readProgress(s, { desde: '2027-01-01', hasta: '2027-01-05' }, TODAY).error);
});

test('leer_tarea da la ficha y las últimas marcas', () => {
  const s = sample();
  const r = readItem(s, 'h2', TODAY);
  assert.match(r.ficha, /Correr/);
  assert.deepEqual(r.calendario, ['desde 2026-11-01: lunes, miércoles, viernes']);
  assert.ok(r.ultimos_14_dias.every((l) => l.endsWith('✗')));
  assert.equal(readItem(s, 'e1', TODAY).estado, 'sin hacer');
  assert.ok(readItem(s, 'nope', TODAY).error);
});

test('el historial enviado se puede acotar y siempre empieza por la persona', () => {
  const chat = [];
  for (let i = 0; i < 30; i++) chat.push({ role: 'user', text: `p${i}` }, { role: 'assistant', text: `r${i}` });
  const h = historyForModel(chat, 5);
  assert.equal(h[0].role, 'user');
  assert.ok(h.length <= 5);
  assert.equal(h[h.length - 1].text, 'r29');
});
