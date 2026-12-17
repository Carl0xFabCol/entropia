import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekday, range } from '../js/dates.js';
import { dayStats, level, canEdit, isScheduled, yearStats, progress, toCSV, daySummary } from '../js/logic.js';
import { emptyState, setLog, upsertItem, removeItem, togglePause, normalize, isPausedNow, pauseEnd, startBreak, endBreak, currentBreak, setNote } from '../js/store.js';

const TODAY = '2026-12-17'; // jueves
const habit = (o = {}) => ({ id: 'h1', kind: 'habit', name: 'Leer', goalId: null, days: [0, 1, 2, 3, 4, 5, 6],
  start: '2026-12-01', end: null, pauses: [], target: null, unit: '', ...o });

test('fechas: lunes es 0 y domingo 6', () => {
  assert.equal(weekday('2026-12-14'), 0);
  assert.equal(weekday('2026-12-20'), 6);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-29', 1), '2026-03-30'); // cambio de hora en España
  assert.equal(range('2026-02-27', '2026-03-02').length, 4);
});

test('niveles de color', () => {
  assert.equal(level(0), 0);
  assert.equal(level(0.25), 1);
  assert.equal(level(0.33), 1);
  assert.equal(level(0.5), 2);
  assert.equal(level(0.75), 3);
  assert.equal(level(0.999), 3);
  assert.equal(level(1), 4);
});

test('descanso, nada cumplido, futuro y parcial', () => {
  let s = upsertItem(emptyState(), habit({ days: [0, 2, 4] })); // L, X, V
  assert.equal(dayStats(s, '2026-12-13', TODAY).kind, 'rest'); // domingo
  const zero = dayStats(s, '2026-12-16', TODAY); // miércoles sin marcar
  assert.equal(zero.kind, 'done');
  assert.equal(zero.pct, 0);
  assert.equal(dayStats(s, '2026-12-18', TODAY).kind, 'future');
  assert.equal(dayStats(s, '2026-12-19', TODAY).kind, 'none');
  assert.equal(dayStats(s, '2026-11-30', TODAY).kind, 'rest'); // antes de empezar
  s = upsertItem(s, { id: 'e1', kind: 'event', name: 'Inscripción', date: '2026-12-16', goalId: null, target: null });
  s = setLog(s, '2026-12-16', 'e1', true);
  assert.equal(dayStats(s, '2026-12-16', TODAY).pct, 0.5);
});

test('cantidad aporta su fracción hasta 1', () => {
  const it = habit({ target: 8, unit: 'vasos' });
  assert.equal(progress(it, 5), 0.625);
  assert.equal(progress(it, 12), 1);
  assert.equal(progress(habit(), true), 1);
});

test('solo se edita hoy y ayer', () => {
  assert.ok(canEdit(TODAY, TODAY));
  assert.ok(canEdit('2026-12-16', TODAY));
  assert.ok(!canEdit('2026-12-15', TODAY));
  assert.ok(!canEdit('2026-12-18', TODAY));
});

test('cambiar días guarda el pasado', () => {
  const it = habit({ days: [5, 6], schedule: [{ from: '2026-12-01', days: [0, 1, 2, 3, 4, 5, 6] }, { from: TODAY, days: [5, 6] }] });
  assert.ok(isScheduled(it, '2026-12-16'));
  assert.ok(!isScheduled(it, '2026-12-18'));
  assert.ok(isScheduled(it, '2026-12-19'));
});

test('pausar saca del cálculo sin borrar historial', () => {
  let s = upsertItem(emptyState(), habit());
  s = setLog(s, '2026-12-10', 'h1', true);
  s = togglePause(s, 'h1', '2026-12-12');
  assert.equal(dayStats(s, '2026-12-12', TODAY).kind, 'rest');
  assert.equal(dayStats(s, '2026-12-10', TODAY).pct, 1);
  s = togglePause(s, 'h1', '2026-12-15');
  assert.equal(dayStats(s, '2026-12-14', TODAY).kind, 'rest');
  assert.equal(dayStats(s, '2026-12-15', TODAY).kind, 'done');
});

test('eliminar un hábito con historial lo archiva', () => {
  let s = upsertItem(emptyState(), habit());
  s = setLog(s, '2026-12-10', 'h1', true);
  s = removeItem(s, 'h1', TODAY);
  assert.equal(s.items[0].archived, true);
  assert.equal(dayStats(s, '2026-12-10', TODAY).pct, 1);
  assert.equal(dayStats(s, TODAY, TODAY).kind, 'rest');
  let t = upsertItem(emptyState(), habit({ id: 'h2', start: TODAY }));
  t = removeItem(t, 'h2', TODAY);
  assert.equal(t.items.length, 0);
});

test('resumen del año y CSV', () => {
  let s = upsertItem(emptyState(), habit({ start: '2026-12-14' }));
  s = setLog(s, '2026-12-14', 'h1', true);
  s = setLog(s, '2026-12-15', 'h1', true);
  const ys = yearStats(s, 2026, TODAY);
  assert.equal(ys.perfect, 2);
  assert.equal(ys.counted, 4);
  assert.equal(ys.avg, 0.5);
  assert.equal(ys.bestMonth, 11);
  assert.match(toCSV(s), /2026-12-14,Leer,hábito,,1,1,1.00/);
});

test('normalize tolera datos incompletos', () => {
  const s = normalize({ items: [{ id: 'x', kind: 'habit', name: 'a', days: [0], start: TODAY }] });
  assert.deepEqual(s.items[0].pauses, []);
  assert.equal(s.settings.onboarded, false);
  assert.equal(normalize(null).items.length, 0);
});

test('pausa con fecha de vuelta: el hábito vuelve solo', () => {
  let s = upsertItem(emptyState(), habit());
  s = togglePause(s, 'h1', '2026-12-12', '2026-12-14');
  assert.equal(dayStats(s, '2026-12-13', TODAY).kind, 'rest');
  assert.equal(dayStats(s, '2026-12-14', TODAY).kind, 'rest');
  assert.equal(dayStats(s, '2026-12-15', TODAY).kind, 'done');
  assert.equal(isPausedNow(s.items[0], '2026-12-13'), true);
  assert.equal(pauseEnd(s.items[0], '2026-12-13'), '2026-12-14');
  assert.equal(isPausedNow(s.items[0], '2026-12-15'), false);
  // Reanudar antes de tiempo cierra la pausa ayer.
  s = togglePause(s, 'h1', '2026-12-14');
  assert.deepEqual(s.items[0].pauses, [{ from: '2026-12-12', to: '2026-12-13' }]);
});

test('vacaciones: pausan todos los hábitos, no los eventos', () => {
  let s = upsertItem(emptyState(), habit());
  s = upsertItem(s, habit({ id: 'h2', name: 'Agua' }));
  s = upsertItem(s, { id: 'e1', kind: 'event', name: 'Cena', date: '2026-12-17', goalId: null });
  const r = startBreak(s, '2026-12-16', '2026-12-20', TODAY);
  assert.ok(r.state);
  s = r.state;
  const hoy = dayStats(s, TODAY, TODAY);
  assert.equal(hoy.total, 1); // solo el evento
  assert.ok(hoy.brk);
  const ayer = dayStats(s, '2026-12-16', TODAY);
  assert.equal(ayer.kind, 'rest');
  assert.equal(daySummary(ayer).title, 'De vacaciones');
  assert.equal(dayStats(s, '2026-12-15', TODAY).total, 2);
  assert.equal(dayStats(s, '2026-12-21', TODAY).kind, 'future');
  assert.equal(currentBreak(s, TODAY).to, '2026-12-20');
});

test('vacaciones: no reescriben el pasado ni se solapan', () => {
  const s = upsertItem(emptyState(), habit());
  assert.match(startBreak(s, '2026-12-15', null, TODAY).error, /ayer/);
  assert.match(startBreak(s, '2026-12-20', '2026-12-18', TODAY).error, /antes/);
  const r = startBreak(s, '2026-12-24', null, TODAY).state;
  assert.match(startBreak(r, '2026-12-30', '2027-01-02', TODAY).error, /Ya tienes/);
  assert.ok(startBreak(r, '2026-12-18', '2026-12-20', TODAY).state);
});

test('terminar vacaciones: cierra ayer o anula si no empezaron', () => {
  let s = upsertItem(emptyState(), habit());
  s = startBreak(s, '2026-12-16', null, TODAY).state;
  const id = s.breaks[0].id;
  s = endBreak(s, id, TODAY);
  assert.deepEqual(s.breaks.map(({ from, to }) => ({ from, to })), [{ from: '2026-12-16', to: '2026-12-16' }]);
  assert.equal(dayStats(s, TODAY, TODAY).total, 1);
  assert.equal(currentBreak(s, TODAY), null);
  let f = startBreak(upsertItem(emptyState(), habit()), '2026-12-24', '2026-12-26', TODAY).state;
  f = endBreak(f, f.breaks[0].id, TODAY);
  assert.deepEqual(f.breaks, []);
});

test('vacaciones viajan en la copia de seguridad', () => {
  const s = normalize({ items: [], breaks: [{ id: 'b', from: '2026-12-20', to: null }, 'basura'] });
  assert.deepEqual(s.breaks, [{ id: 'b', from: '2026-12-20', to: null }]);
});

test('nota del día: se guarda recortada, vacía se borra y viaja en CSV', () => {
  let s = setNote(emptyState(), TODAY, '  Llovió, pero salí a correr  ');
  assert.equal(s.notes[TODAY], 'Llovió, pero salí a correr');
  s = setNote(s, TODAY, 'x'.repeat(400));
  assert.equal(s.notes[TODAY].length, 280);
  assert.match(toCSV(setNote(s, TODAY, 'Día "raro"')), /2026-12-17,"Día ""raro""",nota/);
  s = setNote(s, TODAY, '   ');
  assert.deepEqual(s.notes, {});
  assert.deepEqual(normalize({ items: [], notes: { '2026-12-01': ' hola ', basura: 'x', '2026-12-02': 5 } }).notes, { '2026-12-01': 'hola' });
});
