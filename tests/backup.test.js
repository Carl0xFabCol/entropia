import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBackup, summarize, backupFileName } from '../js/backup.js';
import { emptyState, upsertItem, upsertGoal, setLog, normalize } from '../js/store.js';

const habit = (o = {}) => ({ id: 'h1', kind: 'habit', name: 'Leer', goalId: 'g1', days: [0, 1, 2, 3, 4, 5, 6],
  start: '2026-12-01', end: null, pauses: [{ from: '2026-12-05', to: '2026-12-06' }], target: null, unit: '', ...o });

function sample() {
  let s = emptyState();
  s = upsertGoal(s, { id: 'g1', name: 'Correr', color: 'ambar' });
  s = upsertItem(s, habit());
  s = upsertItem(s, habit({ id: 'h2', name: 'Agua', target: 8, unit: 'vasos', goalId: null }));
  s = upsertItem(s, { id: 'e1', kind: 'event', name: 'Carrera', date: '2026-12-20', goalId: 'g1' });
  s = setLog(s, '2026-12-01', 'h1', true);
  s = setLog(s, '2026-12-02', 'h2', 5);
  return normalize({ ...s, settings: { ...s.settings, onboarded: true, theme: 'light', reminder: '21:00', lastBackup: '2026-12-17' } });
}

test('copia: ida y vuelta conserva todo el estado', () => {
  const s = sample();
  const text = JSON.stringify(makeBackup(s, new Date('2026-12-17T10:00:00Z')));
  const r = readBackup(text);
  assert.equal(r.ok, true);
  assert.deepEqual(r.state, s);
  assert.equal(r.exportedAt, '2026-12-17T10:00:00.000Z');
});

test('copia: acepta el JSON plano de la versión 0.1', () => {
  const s = sample();
  const r = readBackup(JSON.stringify(s));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state, s);
  assert.equal(r.exportedAt, null);
});

test('copia: rechaza archivos que no son de Entropía', () => {
  for (const t of ['no es json', '[]', '{"foo":1}', '{"app":"otra","data":{}}', 'null']) {
    assert.equal(readBackup(t).ok, false, t);
  }
  assert.match(readBackup(JSON.stringify({ app: 'entropia', format: 99, data: sample() })).error, /más nueva/);
  assert.match(readBackup(JSON.stringify(makeBackup(emptyState()))).error, /vacía/);
});

test('copia: limpia marcas huérfanas y referencias rotas', () => {
  const s = sample();
  s.logs['2026-12-03'] = { fantasma: true, h1: true };
  s.logs['basura'] = { h1: true };
  s.logs['2026-12-04'] = { h1: 'sí' };
  s.items.push({ id: 'x', kind: 'raro' });
  s.items[0] = { ...s.items[0], goalId: 'no-existe' };
  const r = readBackup(JSON.stringify(makeBackup(s)));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.logs['2026-12-03'], { h1: true });
  assert.equal(r.state.logs.basura, undefined);
  assert.equal(r.state.logs['2026-12-04'], undefined);
  assert.equal(r.state.items.some((i) => i.id === 'x'), false);
  assert.equal(r.state.items[0].goalId, null);
});

test('copia: tolera BOM y marca la app como configurada', () => {
  const s = { ...sample(), settings: { ...sample().settings, onboarded: false } };
  const r = readBackup('\uFEFF' + JSON.stringify(makeBackup(s)));
  assert.equal(r.ok, true);
  assert.equal(r.state.settings.onboarded, true);
});

test('copia: resumen y nombre de archivo', () => {
  assert.deepEqual(summarize(sample()), { goals: 1, habits: 2, events: 1, days: 2, notes: 0, concepts: 0, from: '2026-12-01', to: '2026-12-02' });
  assert.equal(backupFileName('2026-12-17'), 'entropia-copia-2026-12-17.json');
});
