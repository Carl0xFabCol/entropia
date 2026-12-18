import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMin, modeConfig, modeAt, pickNext, laterItems, MODE_DEFAULTS } from '../js/logic.js';
import { normalize } from '../js/store.js';

const it = (id, o = {}) => ({ id, kind: 'habit', name: id, target: null, ...o });

test('horas: «HH:MM» a minutos', () => {
  assert.equal(toMin('06:00'), 360);
  assert.equal(toMin('7:05'), 425);
  assert.equal(toMin('24:00'), null);
  assert.equal(toMin(''), null);
  assert.equal(toMin(null), null);
});

test('modos: valores por defecto y horas desordenadas', () => {
  assert.deepEqual(modeConfig({}), MODE_DEFAULTS);
  assert.deepEqual(modeConfig({ dayModes: { planear: '07:00', hacer: '10:00', cerrar: '21:30' } }),
    { auto: true, planear: '07:00', hacer: '10:00', cerrar: '21:30' });
  assert.deepEqual(modeConfig({ dayModes: { auto: false, planear: '12:00', hacer: '10:00' } }), { ...MODE_DEFAULTS, auto: false });
});

test('modos: el que toca según la hora', () => {
  const c = MODE_DEFAULTS;
  assert.equal(modeAt(toMin('05:59'), c), 'cerrar');
  assert.equal(modeAt(toMin('06:00'), c), 'planear');
  assert.equal(modeAt(toMin('10:59'), c), 'planear');
  assert.equal(modeAt(toMin('11:00'), c), 'hacer');
  assert.equal(modeAt(toMin('19:59'), c), 'hacer');
  assert.equal(modeAt(toMin('20:00'), c), 'cerrar');
  assert.equal(modeAt(toMin('00:30'), c), 'cerrar');
});

test('siguiente: lo que toca ya, el foco, lo sin hora y lo próximo', () => {
  const items = [it('leer'), it('reunion', { time: '10:00' }), it('pr'), it('padel', { time: '19:00' })];
  assert.equal(pickNext(items, {}, 'pr', toMin('09:45')).id, 'reunion');
  assert.equal(pickNext(items, {}, 'pr', toMin('10:50')).id, 'reunion');
  assert.equal(pickNext(items, {}, 'pr', toMin('13:00')).id, 'pr');
  assert.equal(pickNext(items, { pr: true }, 'pr', toMin('13:00')).id, 'leer');
  assert.equal(pickNext(items, { pr: true, leer: true }, 'pr', toMin('13:00')).id, 'padel');
  assert.equal(pickNext(items, { pr: true, leer: true, reunion: true, padel: true }, 'pr', 600), null);
  const qty = [it('agua', { target: 8 })];
  assert.equal(pickNext(qty, { agua: 3 }, null, 600).id, 'agua');
  assert.equal(pickNext(qty, { agua: 8 }, null, 600), null);
});

test('luego: primero lo que tiene hora', () => {
  const items = [it('leer'), it('padel', { time: '19:00' }), it('reunion', { time: '10:00' }), it('pr')];
  assert.deepEqual(laterItems(items, { leer: true }, items[3]).map((x) => x.id), ['reunion', 'padel']);
});

test('tareas: la hora es opcional y se conserva', () => {
  const s = normalize({ items: [{ id: 'a', kind: 'habit', name: 'A', days: [0] }, { id: 'b', kind: 'event', name: 'B', date: '2026-12-18', time: '19:00' }] });
  assert.equal(s.items[0].time, null);
  assert.equal(s.items[1].time, '19:00');
});
