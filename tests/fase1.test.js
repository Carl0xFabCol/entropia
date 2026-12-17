import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, normalize, upsertProject, deleteProject, upsertMilestone, toggleMilestone, addWin, upsertMoney, upsertItem, deleteGoal } from '../js/store.js';
import { dayStats, itemsForDay, winsOn, winDays, weekSummary, projectLastActivity, VIDA, PROYECTOS } from '../js/logic.js';
import { parseAmount, fmtMoney, monthSummary, matchCategory, addMonths } from '../js/money.js';
import { dayMarkdown, weekMarkdown, weekId } from '../js/export-md.js';
import { apply, describe, diffPatch, applyPatch, readMoney } from '../js/ai-agent.js';

const today = '2026-12-17';
function base() {
  let s = { ...emptyState(), goals: [{ id: 'g1', name: 'Ingresos propios', color: 'ambar', deadline: null }] };
  s = upsertProject(s, { id: 'p1', name: 'Entropía', goalId: 'g1', created: '2026-11-01' });
  s = upsertProject(s, { id: 'p2', name: 'Newsletter', goalId: 'g1', created: '2026-10-01' });
  s = upsertItem(s, { id: 'h1', kind: 'habit', name: 'Gimnasio', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-12-01', end: null, pauses: [], goalId: null, projectId: null });
  s = upsertItem(s, { id: 'h2', kind: 'habit', name: '1 h de código', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-12-01', end: null, pauses: [], goalId: 'g1', projectId: 'p1' });
  return s;
}

test('normalize conserva y limpia proyectos, hitos, logros y dinero', () => {
  const s = normalize({ projects: [{ id: 'p', name: 'X' }, { name: 'sin id' }], milestones: [{ id: 'm', projectId: 'p', name: 'v1' }],
    wins: [{ id: 'w', date: today, text: 'hecho' }, { id: 'x', date: 'mal', text: 'no' }], money: [{ id: 'a', date: today, kind: 'gasto', amount: 240 }, { id: 'b', date: today, kind: 'gasto', amount: -1 }] });
  assert.equal(s.projects.length, 1);
  assert.deepEqual(s.projects[0].links, {});
  assert.equal(s.milestones[0].done, null);
  assert.equal(s.wins.length, 1);
  assert.equal(s.money.length, 1);
  assert.equal(s.money[0].category, 'Otros');
  const old = normalize({ goals: [], items: [], logs: {} });
  assert.deepEqual([old.projects, old.wins, old.money, old.milestones], [[], [], [], []]);
});

test('filtros Vida y Proyectos separan tareas', () => {
  const s = base();
  assert.deepEqual(itemsForDay(s, today, VIDA).map((i) => i.id), ['h1']);
  assert.deepEqual(itemsForDay(s, today, PROYECTOS).map((i) => i.id), ['h2']);
  assert.equal(itemsForDay(s, today, 'g1').length, 1);
  assert.equal(dayStats(s, today, today).total, 2);
});

test('los logros no cambian el color del día y los cobros de proyecto cuentan como logro', () => {
  let s = base();
  const before = dayStats(s, today, today).pct;
  s = addWin(s, { date: today, text: 'PR fusionado', projectId: 'p1', source: 'github' });
  s = addWin(s, { date: today, text: 'Paseo largo' });
  s = upsertMoney(s, { id: 'm1', kind: 'ingreso', amount: 60000, date: today, category: 'Trabajo', note: 'Web', projectId: 'p1' });
  s = upsertMoney(s, { id: 'm2', kind: 'gasto', amount: 240, date: today, category: 'Cafés y ocio', projectId: null });
  assert.equal(dayStats(s, today, today).pct, before);
  assert.equal(winsOn(s, today).length, 3);
  assert.equal(winsOn(s, today, VIDA).length, 1);
  assert.equal(winsOn(s, today, PROYECTOS).length, 2);
  assert.ok(winDays(s, 'g1').has(today));
  assert.equal(projectLastActivity(s, 'p1'), today);
});

test('borrar un proyecto quita sus hitos y desenlaza lo demás; borrar objetivo suelta proyectos', () => {
  let s = upsertMilestone(base(), { id: 'ms', projectId: 'p1', name: 'v1' });
  s = deleteProject(s, 'p1');
  assert.equal(s.milestones.length, 0);
  assert.equal(s.items.find((i) => i.id === 'h2').projectId, null);
  s = deleteGoal(base(), 'g1');
  assert.ok(s.projects.every((p) => p.goalId === null));
});

test('resumen semanal: se movió y se paró', () => {
  let s = upsertMilestone(base(), { id: 'ms', projectId: 'p1', name: 'Publicar' });
  s = toggleMilestone(s, 'ms', '2026-12-15');
  s = addWin(s, { date: '2026-12-16', text: 'Vista Semana', projectId: 'p1' });
  const w = weekSummary(s, '2026-12-14', today);
  assert.equal(w.closed.length, 1);
  assert.equal(w.moved[0].project.id, 'p1');
  assert.equal(w.stalled[0].project.id, 'p2');
  assert.match(weekMarkdown(s, '2026-12-14', today), /## Se movió[\s\S]*Hito: Publicar[\s\S]*## Se paró/);
  assert.equal(weekId('2026-12-14'), '2026-W51');
  assert.match(dayMarkdown(s, today, today), /fecha: 2026-12-17/);
});

test('importes y categorías', () => {
  assert.equal(parseAmount('2,40'), 240);
  assert.equal(parseAmount('2.40'), 240);
  assert.equal(parseAmount('1.200,50 €'), 120050);
  assert.equal(parseAmount('1.200'), 120000);
  assert.equal(parseAmount(600), 60000);
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(fmtMoney(240, 'gasto').replace(/\s/g, ' '), '−2,40 €');
  assert.equal(matchCategory('gasto', 'café'), 'Cafés y ocio');
  assert.equal(matchCategory('gasto', 'zzz'), 'Otros');
  assert.equal(matchCategory('gasto', 'cafés y ocio'), 'Cafés y ocio');
  assert.equal(matchCategory('gasto', 'ocio'), 'Cafés y ocio');
  assert.equal(matchCategory('ingreso', 'trabajo'), 'Trabajo');
  assert.equal(addMonths('2026-01', -1), '2025-12');
});

test('resumen del mes por categoría', () => {
  let s = base();
  s = upsertMoney(s, { id: 'a', kind: 'gasto', amount: 240, date: today, category: 'Cafés y ocio' });
  s = upsertMoney(s, { id: 'b', kind: 'gasto', amount: 65000, date: '2026-12-01', category: 'Vivienda' });
  s = upsertMoney(s, { id: 'c', kind: 'ingreso', amount: 60000, date: today, category: 'Trabajo' });
  s = upsertMoney(s, { id: 'd', kind: 'gasto', amount: 100, date: '2026-11-30', category: 'Comida' });
  const m = monthSummary(s, '2026-12');
  assert.equal(m.gastos, 65240);
  assert.equal(m.ingresos, 60000);
  assert.equal(m.balance, -5240);
  assert.equal(m.cats.gasto[0].name, 'Vivienda');
  assert.equal(m.list.length, 3);
});

test('agente: apuntar café y cobro, logro, hito; deshacer con parche', () => {
  const s = base();
  const r1 = apply(s, 'apuntar_movimiento', { tipo: 'gasto', importe: 2.4, categoria: 'Cafés y ocio', concepto: 'Café' }, today);
  assert.equal(r1.state.money[0].amount, 240);
  const r2 = apply(r1.state, 'apuntar_movimiento', { tipo: 'ingreso', importe: 600, categoria: 'Trabajo', concepto: 'Web', proyecto: 'entropía' }, today);
  assert.equal(r2.state.money[1].projectId, 'p1');
  assert.ok(describe(s, 'apuntar_movimiento', { tipo: 'gasto', importe: 2, categoria: 'x', proyecto: 'nada' }, today).error);
  assert.ok(describe(s, 'apuntar_movimiento', { tipo: 'gasto', importe: -2, categoria: 'x' }, today).error);
  const r3 = apply(r2.state, 'registrar_logro', { texto: 'Login con Google', proyecto: 'p1' }, today);
  assert.equal(r3.state.wins[0].source, 'ia');
  const r4 = apply(r3.state, 'crear_hito', { proyecto: 'Entropía', nombre: 'v1' }, today);
  const msId = r4.state.milestones[0].id;
  const r5 = apply(r4.state, 'cerrar_hito', { id: msId }, today);
  assert.equal(r5.state.milestones[0].done, today);
  const undone = applyPatch(r5.state, diffPatch(s, r5.state));
  assert.equal(undone.money.length, 0);
  assert.equal(undone.wins.length, 0);
  assert.equal(undone.milestones.length, 0);
  const rm = readMoney(r5.state, null, today);
  assert.equal(rm.movimientos.length, 2);
  const rp = apply(s, 'crear_proyecto', { nombre: 'Web de clientes', objetivo: 'Ingresos propios' }, today);
  assert.equal(rp.state.projects.at(-1).goalId, 'g1');
});

import { setCategories, assetSummary, bubbleSizes, categories as moneyCats } from '../js/money.js';

test('setCategories renombra y manda lo borrado a Otros', () => {
  const s = { settings: {}, money: [
    { id: 'a', kind: 'gasto', amount: 100, category: 'Comida' },
    { id: 'b', kind: 'gasto', amount: 200, category: 'Transporte' },
  ], assets: [] };
  const rows = moneyCats(s, 'gasto').filter(c => c.name !== 'Transporte' && c.name !== 'Otros')
    .map(c => ({ name: c.name === 'Comida' ? 'Súper' : c.name, color: c.color, old: c.name }));
  const n = setCategories(s, 'gasto', rows);
  assert.equal(n.money[0].category, 'Súper');
  assert.equal(n.money[1].category, 'Otros');
  assert.equal(moneyCats(n, 'gasto').at(-1).name, 'Otros');
});

test('assetSummary resta deudas y bubbleSizes escala por valor', () => {
  const s = { settings: {}, money: [], assets: [
    { id: '1', name: 'Banco', kind: 'activo', value: 10000, category: 'Cuentas' },
    { id: '2', name: 'Préstamo', kind: 'deuda', value: 3000, category: 'Deudas' },
  ] };
  const r = assetSummary(s);
  assert.equal(r.activos, 10000);
  assert.equal(r.deudas, 3000);
  assert.equal(r.neto, 7000);
  const [a, b] = bubbleSizes([100, 400]);
  assert.ok(b > a);
});
