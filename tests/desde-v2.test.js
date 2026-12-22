import test from 'node:test';
import assert from 'node:assert/strict';
import { bringV2, fromV2, DONE, BACKUP } from '../js/desde-v2.js';
import { load } from '../js/store.js';

const mem = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; };
const v2 = {
  version: 2,
  core: { enabled: ['rutina'], settings: { onboarded: false, theme: 'light' }, goals: [{ id: 'g', name: 'Salud' }], log: { wins: [{ id: 'w', date: '2026-12-21', text: 'Hecho', projectId: null, source: 'manual' }], activity: { github: { 'a/b': { '2026-12-20': 3 } } } } },
  modules: {
    rutina: { items: [{ id: 'h', kind: 'habit', name: 'Leer', days: [0, 1, 2], start: '2026-12-01' }], logs: { '2026-12-21': { h: true } }, breaks: [{ id: 'b', from: '2026-12-24', to: null }], settings: { reminder: '21:00' } },
    proyectos: { projects: [{ id: 'p', name: 'Web' }], milestones: [{ id: 'm', name: 'v1', projectId: 'p' }] },
    finanzas: { money: [{ id: 'x', date: '2026-12-21', kind: 'gasto', amount: 240, category: 'Café' }], assets: [{ id: 'a', name: 'Cuenta', value: 100 }], cats: { gasto: [{ name: 'Café', color: '#fff' }] } },
    notas: { notes: { '2026-12-21': 'Buen día' } }, panel: {},
  },
};

test('recoge todo lo apuntado en la versión por módulos, con copia de lo anterior', () => {
  const old = JSON.stringify({ version: 1, items: [], settings: { onboarded: true } });
  const s = mem({ 'entropia:v2': JSON.stringify(v2), 'entropia:v1': old, 'entropia:ia': JSON.stringify({ keys: [{ id: 'k' }] }) });
  assert.equal(bringV2(s), true);
  const st = load(s);
  assert.equal(st.items[0].name, 'Leer');
  assert.deepEqual(st.logs, { '2026-12-21': { h: true } });
  assert.equal(st.money[0].amount, 240);
  assert.equal(st.assets.length + st.projects.length + st.milestones.length + st.wins.length + st.goals.length + st.breaks.length, 6);
  assert.equal(st.notes['2026-12-21'], 'Buen día');
  assert.equal(st.activity.github['a/b']['2026-12-20'], 3);
  assert.deepEqual([st.settings.onboarded, st.settings.theme, st.settings.reminder, st.settings.ai, st.settings.moneyCats.gasto[0].name], [true, 'light', '21:00', true, 'Café']);
  assert.equal(s.getItem(BACKUP), old);
  assert.equal(s.getItem('entropia:v2'), JSON.stringify(v2));
});

test('solo lo hace una vez, y sin datos v2 (o dañados) no toca nada', () => {
  const s = mem({ 'entropia:v2': JSON.stringify(v2) });
  bringV2(s);
  s.setItem('entropia:v1', '{"items":[]}');
  assert.equal(bringV2(s), false);
  assert.equal(s.getItem('entropia:v1'), '{"items":[]}');
  assert.ok(s.getItem(DONE));
  for (const bad of [{}, { 'entropia:v2': '{roto' }, { 'entropia:v2': '{"version":3}' }]) { const m = mem({ ...bad, 'entropia:v1': 'x' }); assert.equal(bringV2(m), false); assert.equal(m.getItem('entropia:v1'), 'x'); }
  assert.equal(fromV2(null), null);
  assert.equal(fromV2({ version: 2 }).settings.onboarded, undefined);
});
