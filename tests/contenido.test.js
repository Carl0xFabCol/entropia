// El contenido se comprueba solo: cada problema tiene solución, su figura se dibuja y los juegos se pueden ganar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, PATHS, auditCatalog, courseById, practiceSteps, checkSteps, gameStep, dailyPuzzle, stepByKey } from '../js/learn/catalog.js';
import { GENS } from '../js/learn/gens.js';
import { GAMES, GAME_IDS, DAILY, MAZES, sudokuSolutions } from '../js/learn/games.js';
import { problemsIn, runRobot, progSize, solution, isGraded, parseNum, check, KINDS } from '../js/learn/checks.js';
import { figure, FIGS, evalExpr } from '../js/learn/figures.js';
import { SIMS } from '../js/learn/sims.js';
import { rng } from '../js/learn/rng.js';
import { addDays } from '../js/dates.js';

const steps = COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons.flatMap((l) => l.steps.map((s, i) => ({ s, at: `${l.id}#${i}` })))));
const figs = (s) => [s.fig, ...(s.opts || []).map((o) => o?.fig)].filter(Boolean);

test('todo el catálogo está bien formado y cada problema acepta su propia solución', () => {
  assert.deepEqual(auditCatalog(), []);
  assert.ok(COURSES.length >= 20);
  assert.ok(steps.filter((x) => isGraded(x.s)).length > 400);
});

test('cada figura existe, se dibuja y no contiene NaN ni undefined', () => {
  for (const { s, at } of steps) {
    for (const f of figs(s)) {
      assert.ok(FIGS[f[0]], `${at}: figura ${f[0]}`);
      const html = figure(f);
      assert.ok(html.length > 20 && !/NaN|undefined|Infinity/.test(html), `${at}: ${f[0]} mal dibujada`);
    }
    if (s.t === 'slide') {
      const start = Object.fromEntries(s.vars.map((v) => [v.k, v.v ?? v.min]));
      assert.equal(!!s.goal(start), false, `${at}: ya empieza resuelto`);
      for (const v of s.vars) for (const x of [v.min, v.max]) assert.ok(!/NaN|undefined|Infinity/.test(figure(s.live({ ...start, [v.k]: x })) + (s.out ? s.out({ ...start, [v.k]: x }) : '')), `${at}: extremo ${v.k}=${x}`);
      for (const v of s.vars) {
        const n = (s.sol[v.k] - v.min) / (v.step || 1);
        assert.ok(s.sol[v.k] >= v.min && s.sol[v.k] <= v.max && Math.abs(n - Math.round(n)) < 1e-6, `${at}: la solución de ${v.k} no se puede marcar en el deslizador`);
      }
    }
    if (s.t === 'sim') assert.ok(SIMS[s.sim], `${at}: simulador ${s.sim}`);
    if (s.t === 'game') assert.ok(GAMES[s.game], `${at}: juego ${s.game}`);
    if (s.t === 'balance') assert.ok(s.l.n <= 20 && s.r.n <= 20, `${at}: demasiadas bolas`);
    if (s.t === 'robot') assert.ok(progSize(s.sol) <= s.max, `${at}: la solución se pasa de bloques`);
  }
});

test('las respuestas numéricas se aceptan escritas como las escribe la gente', () => {
  assert.equal(parseNum('3,5'), 3.5);
  assert.equal(parseNum(' 1/2 '), 0.5);
  assert.equal(parseNum('−4'), -4);
  assert.equal(parseNum('1.200'), 1200);
  assert.equal(parseNum('1.200,5'), 1200.5);
  assert.equal(parseNum('25 %'), 25);
  assert.equal(parseNum('0.5'), 0.5);
  assert.equal(parseNum('hola'), null);
  assert.equal(parseNum(''), null);
  assert.equal(check({ t: 'num', a: 1 / 3, tol: 0.01 }, '1/3').ok, true);
});

test('los generadores dan siempre problemas resolubles', () => {
  for (const [id, gen] of Object.entries(GENS)) for (let i = 0; i < 150; i++) { const s = gen(rng(`${id}${i}`)); assert.deepEqual(problemsIn(s), [], `${id} semilla ${i}: ${s.q}`); for (const f of figs(s)) assert.ok(!/NaN|undefined/.test(figure(f))); }
});

test('la práctica y las pruebas salen de cualquier concepto, sin pistas y con clave de repaso válida', () => {
  for (const c of COURSES) c.units.forEach((u, ui) => {
    const ck = checkSteps(c, ui, rng(3));
    assert.ok(ck.length >= 4, `${c.id} nivel ${ui}`);
    for (const l of u.lessons) {
      const p = practiceSteps(l, rng(l.id));
      assert.ok(p.length >= 3, `${l.id}: ${p.length} problemas`);
      for (const x of [...p, ...ck]) { assert.equal(x.step.h, undefined); if (x.key) assert.ok(stepByKey(x.key), x.key); }
    }
  });
});

test('todos los minijuegos se pueden ganar en todos sus niveles', () => {
  for (const m of MAZES) { assert.ok(runRobot(m.map, m.sol).ok, m.map.join('/')); assert.ok(progSize(m.sol) <= m.max); }
  for (let level = 1; level <= 12; level++) for (let k = 0; k < 6; k++) {
    const r = rng(level * 100 + k);
    for (const id of GAME_IDS) {
      const s = gameStep(id, level, r);
      if (s.t !== 'game') { assert.deepEqual(problemsIn(s), [], id); continue; }
      const c = s.cfg;
      if (id === 'nim') assert.notEqual(c.n % (c.max + 1), 0, 'empezar en múltiplo de 4 sería perder');
      if (id === 'sudoku') { assert.equal(sudokuSolutions(c.g, c.n, c.bw, c.bh), 1); assert.equal(sudokuSolutions(c.full, c.n, c.bw, c.bh), 1); }
      if (id === 'circuito') assert.ok(Array.from({ length: 2 ** c.names.length }).some((_, m) => evalExpr(c.expr, Object.fromEntries(c.names.map((n, i) => [n, !!(m & (1 << i))])))));
      if (id === 'moneda') assert.ok(c.n <= 3 ** c.w, `${c.n} monedas en ${c.w} pesadas`);
      if (id === 'busca') assert.ok(c.max < 2 ** c.tries);
      if (id === 'binario') assert.ok(c.targets.every((t) => t < 2 ** c.bits));
      if (id === 'luces') assert.ok(c.press.length > 0);
    }
  }
});

test('el puzle del día es estable y va rotando', () => {
  assert.deepEqual(dailyPuzzle('2026-12-22'), dailyPuzzle('2026-12-22'));
  const seen = new Set(); for (let d = '2026-12-01', i = 0; i < DAILY.length; i++, d = addDays(d, 1)) seen.add(dailyPuzzle(d).id);
  assert.equal(seen.size, DAILY.length);
  assert.equal(dailyPuzzle('2026-12-21').level, 1); // lunes
  assert.equal(dailyPuzzle('2026-12-27').level, 7); // domingo
});

test('las rutas apuntan a cursos que existen y todos los tipos tienen texto de solución', () => {
  for (const p of PATHS) for (const id of p.courses) assert.ok(courseById(id), `${p.id}: ${id}`);
  for (const { s, at } of steps) if (isGraded(s) && s.t !== 'game') assert.ok(KINDS[s.t].text(s).length > 0 && !/undefined|NaN/.test(KINDS[s.t].text(s)), at);
  assert.ok(solution(steps.find((x) => x.s.t === 'roles').s));
});
