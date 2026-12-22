// Kelvin sin IA: consejos, diagnóstico de respuestas y comentarios. Y lo que cuenta como concepto o problema.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homeAdvice, courseAdvice, introFor, diagnose, endComment, chatIdeas, answerText } from '../js/learn/coach.js';
import { emptyLearn, finishSession, problemXp, weakLessons, learnContext, activeDay, addProblems, XP } from '../js/learn/engine.js';
import { COURSES, courseById } from '../js/learn/catalog.js';
import { check, isGraded } from '../js/learn/checks.js';
import { wrongOpener, tutorPrompt } from '../js/learn/tutor.js';
import { GAMES } from '../js/learn/games.js';
import { md } from '../js/learn/text.js';
import { rng } from '../js/learn/rng.js';
import { addDays } from '../js/dates.js';

const T = '2026-12-23';
const algebra = courseById('algebra');
const [a, b] = algebra.units[0].lessons;
const did = (over = {}) => ({ ...emptyLearn(), start: T, enrolled: { algebra: T }, cur: 'algebra', done: { [a.id]: { at: T, best: 90, n: 1 } }, ...over });
const home = (l, x = {}) => homeAdvice({ l, today: T, course: algebra, courses: COURSES, puzzle: { name: 'Nim' }, ...x });

test('inicio: aconseja lo que más conviene, por orden', () => {
  assert.match(home({ ...emptyLearn(), start: T }).text, new RegExp(`Soy Kelvin.*${a.name}`));
  assert.match(home(did(), { half: true }).text, new RegExp(`${b.name}.*a medias`));
  const due = Object.fromEntries([0, 1, 2].map((i) => [`${a.id}#${i}`, { box: 0, due: T, at: T }]));
  assert.equal(home(did({ review: due })).act.go, '#repaso');
  const weak = did({ done: { [a.id]: { at: T, best: 40, n: 1 } } });
  assert.equal(home(weak).act.go, `#practica/${a.id}`);
  assert.equal(home({ ...weak, prac: { [a.id]: { at: T, best: 90, n: 1 } } }).act, null);
  const lit = did({ days: { [T]: { p: 0, c: 1, s: 0 } } });
  assert.equal(home(lit).act.go, '#puzle');
  assert.equal(home({ ...lit, puzzles: { [T]: 1 } }).act, null);
  assert.match(home(did()).text, new RegExp(b.name));
});

test('cursos: Kelvin solo interviene si aporta algo', () => {
  assert.match(courseAdvice(emptyLearn(), algebra).text, new RegExp(a.name));
  assert.equal(courseAdvice(did(), algebra), null);
  assert.equal(courseAdvice(did({ done: { [a.id]: { at: T, best: 40, n: 1 } } }), algebra).act.go, `#practica/${a.id}`);
  assert.match(introFor({ kind: 'lesson', lesson: a }), /^Hoy: /);
  assert.equal(introFor({ kind: 'arcade' }), '');
});

test('diagnóstico: orienta sin decir la respuesta', () => {
  const num = { t: 'num', a: 12 };
  assert.match(diagnose(num, '15'), /menos/);
  assert.match(diagnose(num, '3'), /más/);
  assert.match(diagnose(num, '-12'), /signo/);
  assert.match(diagnose(num, '120'), /ceros/);
  assert.equal(diagnose(num, 'hola'), null);
  const multi = { t: 'multi', a: [0, 1], opts: ['a', 'b', 'c'] };
  assert.match(diagnose(multi, [0]), /falta/);
  assert.match(diagnose(multi, [0, 1, 2]), /sobra/i);
  assert.match(diagnose(multi, [0, 2]), /Sobra.*falta/);
  assert.match(diagnose({ t: 'order', items: ['a', 'b', 'c'] }, ['a', 'c', 'b']), /^1 de 3/);
  assert.match(diagnose({ t: 'order', items: ['a', 'b', 'c'] }, ['b', 'c', 'a']), /nada en su sitio/);
  assert.match(diagnose({ t: 'point', a: [2, 5] }, { x: 5, y: 2 }), /orden/);
});

test('diagnóstico: funciona con cualquier respuesta equivocada del catálogo y nunca chiva un número', () => {
  const wrong = {
    pick: (s) => s.opts.findIndex((_, i) => i !== s.a), multi: (s) => (s.a.length < s.opts.length ? s.opts.map((_, i) => i) : [0]), num: (s) => String(s.a + 7).replace('.', ','), order: (s) => [...s.items].reverse(),
    match: (s) => Object.fromEntries(s.pairs.map((_, i) => [i, (i + 1) % s.pairs.length])), sort: (s) => s.items.map((x) => (x[1] + 1) % s.groups.length), fill: (s) => s.a.map(() => 'otra'), cells: () => [0],
    bits: (s) => Array(s.n).fill(0), roles: (s) => s.who.map(() => true), color: (s) => Object.fromEntries(s.nodes.map((n) => [n.id, 0])), balance: (s) => ({ l: s.l, r: s.r }), point: (s) => ({ x: (s.a?.[0] ?? 0) + 1, y: s.a?.[1] ?? 0 }),
  };
  for (const s of COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons.flatMap((l) => l.steps)))) {
    if (!isGraded(s) || !wrong[s.t]) continue;
    const v = wrong[s.t](s); if (check(s, v).ok) continue;
    const d = diagnose(s, v);
    if (d === null) continue;
    assert.ok(d.length > 8 && !/undefined|NaN|null/.test(d), `${s.t}: ${d}`);
    if (s.t === 'num' && Math.abs(s.a) > 9) assert.ok(!d.includes(String(s.a)), d);
  }
});

test('si acaba de fallar, Kelvin parte de su respuesta', () => {
  const s = { t: 'pick', q: '¿?', opts: ['sí', 'no'], a: 0 };
  assert.match(wrongOpener(s, null, answerText(s, 1)), /Has puesto \*\*no\*\*.*\?$/);
  assert.match(wrongOpener({ ...s, h: '¿Y si llueve?' }, 'Casi.'), /^Casi\. ¿Y si llueve\?$/);
  const p = tutorPrompt({ lesson: 'X', screen: '', memory: '- [m1] Le gusta el ajedrez', progress: 'Conceptos que le han costado: Y.' });
  assert.match(p, /ajedrez/);
  assert.match(p, /le han costado: Y/);
});

test('al terminar: señala lo que más ha costado', () => {
  const steps = [{ q: 'Primera' }, { q: 'Segunda **difícil**' }];
  assert.match(endComment({ kind: 'lesson', results: ['first', 'shown'], steps }), /«Segunda difícil» Mañana/);
  assert.match(endComment({ kind: 'lesson', results: ['helped', 'first'], steps }), /una vez/);
  assert.match(endComment({ kind: 'lesson', results: ['first', 'first'], steps }), /a la primera/);
  assert.equal(endComment({ kind: 'arcade', results: ['first'], steps }), '');
});

test('chat: las propuestas salen de por dónde vas y no se repiten', () => {
  const l = did({ done: { [a.id]: { at: T, best: 40, n: 1 } } });
  const ideas = chatIdeas(l, COURSES, T);
  assert.equal(ideas.length, 4);
  assert.equal(new Set(ideas).size, 4);
  assert.match(ideas[0], new RegExp(a.name));
  assert.equal(chatIdeas(emptyLearn(), COURSES, T).length, 3);
  assert.deepEqual(weakLessons(l, COURSES).map((x) => x.best), [40]);
  assert.match(learnContext(l, T, COURSES), /más le ha costado: .*40 %/);
});

test('solo las lecciones y las pruebas superadas cuentan como concepto', () => {
  const end = (kind, results) => finishSession({ ...emptyLearn(), start: T }, { kind, id: 'x', results, day: T }).learn;
  assert.equal(end('lesson', ['first']).days[T].c, 1);
  assert.equal(end('check', ['first']).days[T].c, 1);
  assert.equal(activeDay(end('check', ['shown']), T), false, 'suspender una prueba no enciende el día');
  assert.equal(end('practice', ['first']).days[T].c, 0);
  assert.equal(activeDay(end('puzzle', ['first']), T), false);
  assert.equal(activeDay(addProblems(end('practice', []), T, 3), T), true);
  assert.equal(end('review', ['first']).days[T].s, 1);
});

test('el XP que se anuncia en cada problema es el que se da', () => {
  for (const [kind, results] of [['practice', ['first', 'helped']], ['review', ['first', 'helped']]]) {
    const r = finishSession(emptyLearn(), { kind, id: 'x', results, day: T });
    assert.equal(r.xp, results.reduce((n, x) => n + problemXp(kind, x === 'first'), 0), kind);
  }
  assert.equal(problemXp('lesson', true), XP.first);
  assert.equal(problemXp('lesson', true, true), XP.first / 2);
  assert.equal(problemXp('check', true), 0);
});

test('la racha calculada no se queda vieja al cambiar el progreso', () => {
  const l = did({ days: { [addDays(T, -1)]: { p: 0, c: 1, s: 0 } } });
  assert.match(learnContext(l, T), /racha 1 días/);
  assert.match(learnContext(addProblems(l, T, 3), T), /racha 2 días/);
});

test('tras perder, el secreto cambia y la partida sigue siendo del mismo tamaño', () => {
  const r = rng(7);
  for (const id of ['codigo', 'moneda', 'busca', 'estima']) {
    const cfg = GAMES[id].make(5, r); const next = Array.from({ length: 6 }, () => GAMES[id].again(cfg, r));
    assert.ok(next.some((x) => JSON.stringify(x) !== JSON.stringify(cfg)), id);
    for (const x of next) assert.deepEqual(Object.keys(x), Object.keys(cfg));
  }
});

test('texto: listas pegadas a su frase, títulos y nada de HTML ajeno', () => {
  assert.equal(md('Mira:\n- uno\n- dos'), '<p>Mira:</p><ul><li>uno</li><li>dos</li></ul>');
  assert.equal(md('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
  assert.equal(md('## Hola\n\n*sí* y **no**'), '<p><strong>Hola</strong></p><p><em>sí</em> y <strong>no</strong></p>');
  assert.equal(md('<img src=x>'), '<p>&lt;img src=x&gt;</p>');
});
