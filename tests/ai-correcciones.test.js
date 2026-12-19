// La IA también corrige lo que ya hay: movimientos, categorías, patrimonio, proyectos e hitos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe, apply, searchMoney, diffPatch, applyPatch, runAgent, TOOLS, READ_TOOLS, systemPrompt } from '../js/ai-agent.js';
import { emptyState } from '../js/store.js';
import { categories } from '../js/money.js';
import { adapters } from '../js/ai-providers.js';

const TODAY = '2026-12-19';
const base = () => ({
  ...emptyState(),
  money: [
    { id: 'm1', kind: 'gasto', amount: 1250, date: '2026-12-18', category: 'Otros', note: 'Mercadona', projectId: null },
    { id: 'm2', kind: 'gasto', amount: 300, date: '2026-12-19', category: 'Otros', note: 'Mercadona fruta', projectId: null },
    { id: 'm3', kind: 'gasto', amount: 900, date: '2026-12-10', category: 'Transporte', note: 'Gasolina', projectId: null },
  ],
  assets: [{ id: 'a1', name: 'Cuenta vieja', kind: 'activo', category: 'Cuentas', value: 1000 }],
  projects: [{ id: 'p1', name: 'Entropía', goalId: null, links: {}, archived: false }],
  milestones: [{ id: 'h1', projectId: 'p1', name: 'Publicar v1', date: null, done: null }],
});

test('cambia la categoría de un movimiento y se puede deshacer', () => {
  const s = base();
  const d = describe(s, 'editar_movimiento', { id: 'm1', categoria: 'comida' }, TODAY);
  assert.deepEqual(d.lines, ['Categoría: Otros → Comida']);
  const r = apply(s, 'editar_movimiento', { id: 'm1', categoria: 'Comida', concepto: 'Súper' }, TODAY);
  const m = r.state.money.find((x) => x.id === 'm1');
  assert.equal(m.category, 'Comida');
  assert.equal(m.note, 'Súper');
  const back = applyPatch(r.state, diffPatch(s, r.state));
  assert.equal(back.money.find((x) => x.id === 'm1').category, 'Otros');
});

test('una categoría que no existe da error con la lista, sin caer en «Otros» a escondidas', () => {
  const e = describe(base(), 'editar_movimiento', { id: 'm1', categoria: 'Supermercado' }, TODAY).error;
  assert.match(e, /No hay ninguna categoría/);
  assert.match(e, /editar_categoria/);
  assert.ok(describe(base(), 'editar_movimiento', { id: 'zz', categoria: 'Comida' }, TODAY).error);
});

test('crea, renombra y borra categorías moviendo sus movimientos', () => {
  let s = base();
  s = apply(s, 'editar_categoria', { tipo: 'gasto', accion: 'crear', nombre: 'Supermercado' }, TODAY).state;
  const names = categories(s, 'gasto').map((c) => c.name);
  assert.ok(names.includes('Supermercado'));
  assert.equal(names.at(-1), 'Otros');
  assert.ok(describe(s, 'editar_categoria', { tipo: 'gasto', accion: 'crear', nombre: 'supermercado' }, TODAY).error);
  s = apply(s, 'editar_movimiento', { id: 'm1', categoria: 'Supermercado' }, TODAY).state;
  s = apply(s, 'editar_categoria', { tipo: 'gasto', accion: 'renombrar', nombre: 'Supermercado', nuevo_nombre: 'Súper' }, TODAY).state;
  assert.equal(s.money.find((x) => x.id === 'm1').category, 'Súper');
  const d = describe(s, 'editar_categoria', { tipo: 'gasto', accion: 'eliminar', nombre: 'Súper' }, TODAY);
  assert.ok(d.lines[0].includes('1 movimiento'));
  s = apply(s, 'editar_categoria', { tipo: 'gasto', accion: 'eliminar', nombre: 'Súper' }, TODAY).state;
  assert.equal(s.money.find((x) => x.id === 'm1').category, 'Otros');
  assert.ok(describe(s, 'editar_categoria', { tipo: 'gasto', accion: 'eliminar', nombre: 'Otros' }, TODAY).error);
});

test('recategoriza varios movimientos de golpe por concepto', () => {
  const s = base();
  assert.ok(describe(s, 'recategorizar_movimientos', { tipo: 'gasto', a: 'Comida' }, TODAY).error);
  const d = describe(s, 'recategorizar_movimientos', { tipo: 'gasto', a: 'Comida', concepto: 'mercadona' }, TODAY);
  assert.equal(d.title, 'Pasar 2 gastos a Comida');
  const r = apply(s, 'recategorizar_movimientos', { tipo: 'gasto', a: 'Comida', concepto: 'mercadona' }, TODAY);
  assert.deepEqual(r.state.money.map((m) => m.category), ['Comida', 'Comida', 'Transporte']);
});

test('busca movimientos con su id y borra uno', () => {
  const s = base();
  const f = searchMoney(s, { texto: 'mercadona' });
  assert.equal(f.encontrados, 2);
  assert.ok(f.movimientos[0].startsWith('m2 · '));
  const r = apply(s, 'eliminar_movimiento', { id: 'm3' }, TODAY);
  assert.equal(r.state.money.length, 2);
});

test('quita patrimonio y cambia proyectos e hitos', () => {
  let s = base();
  s = apply(s, 'eliminar_patrimonio', { nombre: 'cuenta vieja' }, TODAY).state;
  assert.equal(s.assets.length, 0);
  s = apply(s, 'editar_proyecto', { proyecto: 'entropía', nombre: 'Entropía ERP', repo: 'https://github.com/x/y', archivado: true }, TODAY).state;
  assert.deepEqual([s.projects[0].name, s.projects[0].links.repo, s.projects[0].archived], ['Entropía ERP', 'https://github.com/x/y', true]);
  s = apply(s, 'editar_hito', { id: 'h1', fecha: '2027-01-15' }, TODAY).state;
  assert.equal(s.milestones[0].date, '2027-01-15');
  s = apply(s, 'eliminar_hito', { id: 'h1' }, TODAY).state;
  assert.equal(s.milestones.length, 0);
});

test('las herramientas de módulos apagados no se ofrecen y el prompt anima a corregir', async () => {
  const sent = [];
  const orig = adapters.google;
  adapters.google = { start: (system, history) => ({ system, history }), send: async (conv, o) => { sent.push({ conv, tools: o.tools }); return { text: 'Hola', calls: [], raw: null }; }, addResults: () => {} };
  try {
    await runAgent({ provider: 'google', key: 'k', model: 'm', state: base(), today: TODAY, chat: [{ role: 'user', text: 'hola' }], allow: (n) => !n.includes('movimiento'), modules: 'Rutina, Finanzas' });
  } finally { adapters.google = orig; }
  const names = sent[0].tools.map((t) => t.name);
  assert.ok(!names.includes('editar_movimiento'));
  assert.ok(names.length < TOOLS.length + READ_TOOLS.length);
  assert.match(sent[0].conv.system, /Módulos activos: Rutina, Finanzas/);
  assert.match(systemPrompt(base(), TODAY), /Antes de decir que no puedes/);
});
