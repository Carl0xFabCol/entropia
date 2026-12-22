// Progreso de aprendizaje: racha, cargas, ligas, repaso, copia, cuentas y tutor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyLearn, normalizeLearn, mergeLearn, addXp, xpOn, totalXp, addProblems, activeDay, streakInfo, streakTarget, leagueInfo, leagueTable, TIERS,
  reviewResult, dueReviews, finishSession, skipLessons, arcadeResult, courseProgress, nextLesson, lessonState, recommend, learnContext, XP,
} from '../js/learn/engine.js';
import { COURSES, courseById } from '../js/learn/catalog.js';
import { askTutor, createLesson, safeSteps, parseLesson, tutorPrompt, describeStep, offlineHint, LESSON_TOOL } from '../js/learn/tutor.js';
import { check, isGraded } from '../js/learn/checks.js';
import { normalize, emptyState } from '../js/store.js';
import { mergeStates, hasData } from '../js/account.js';
import { makeBackup, readBackup } from '../js/backup.js';
import { dayStats, sourceValue } from '../js/logic.js';
import { buildBaseContext } from '../js/ai-agent.js';
import { addDays } from '../js/dates.js';

const T = '2026-12-23'; // miércoles
const withDays = (...ago) => ago.reduce((l, n) => ({ ...l, days: { ...l.days, [addDays(T, -n)]: { p: 0, c: 1, s: 0 } } }), emptyLearn());

test('racha: 3 problemas o un concepto cuentan; hoy pendiente no la rompe', () => {
  let l = withDays(1, 2, 3);
  assert.equal(streakInfo(l, T).count, 3);
  assert.equal(streakInfo(l, T).todayDone, false);
  l = addProblems(l, T, 2);
  assert.equal(activeDay(l, T), false);
  l = addProblems(l, T, 1);
  assert.equal(streakInfo(l, T).count, 4);
  assert.equal(streakTarget(4), 7);
  assert.equal(streakInfo(emptyLearn(), T).count, 0);
});

test('cargas: una de regalo, otra cada 5 días, y se gastan solas al faltar', () => {
  const gap = withDays(1, 3, 4); // falta el día 2: lo cubre la carga inicial
  const s = streakInfo(gap, T);
  assert.equal(s.count, 3);
  assert.equal(s.charges, 0);
  assert.ok(s.saved.has(addDays(T, -2)));
  assert.equal(streakInfo(withDays(1, 5, 6), T).count, 1); // tres días seguidos sin nada: se pierde
  assert.equal(streakInfo(withDays(1, 2, 3, 4, 5), T).charges, 2);
  // Las vacaciones protegen sin gastar cargas.
  const holiday = streakInfo(withDays(1, 6, 7), T, (k) => k >= addDays(T, -5) && k <= addDays(T, -2));
  assert.equal(holiday.count, 3);
  assert.equal(holiday.charges, 1);
});

test('XP: repetir lo mismo el mismo día no suma dos veces', () => {
  let l = addXp(emptyLearn(), T, 'lesson:a', 40);
  l = addXp(l, T, 'lesson:a', 30);
  assert.equal(xpOn(l, T), 40);
  l = addXp(l, T, 'lesson:b', 10);
  assert.equal(totalXp(l), 50);
  assert.equal(addXp(l, T, 'x', 0), l);
});

test('liga: subir al llegar a la meta, bajar por debajo de un tercio', () => {
  const mon = '2026-12-07';
  let l = addXp(emptyLearn(), mon, 'a', TIERS[0].goal);
  assert.equal(leagueInfo(l, T).tier, 0, 'subió y la semana vacía siguiente la devolvió abajo');
  l = addXp(l, '2026-12-15', 'b', TIERS[1].goal);
  const lg = leagueInfo(l, T);
  assert.equal(lg.tier, 2);
  assert.equal(lg.xp, 0);
  assert.equal(lg.daysLeft, 5);
  assert.deepEqual(leagueTable(l, T).map((r) => r.xp), [150, 80, 0]);
  assert.ok(leagueTable(l, T)[2].now);
});

test('repaso espaciado: fallar vuelve mañana, acertar lo aleja', () => {
  let l = reviewResult(emptyLearn(), 'x#1', false, T);
  assert.deepEqual(dueReviews(l, T), []);
  assert.deepEqual(dueReviews(l, addDays(T, 1)), ['x#1']);
  l = reviewResult(l, 'x#1', true, addDays(T, 1));
  assert.deepEqual(dueReviews(l, addDays(T, 2)), []);
  assert.deepEqual(dueReviews(l, addDays(T, 3)), ['x#1']);
});

test('terminar un concepto: XP, avance, siguiente y repaso de lo fallado', () => {
  const c = courseById('algebra'); const [a, b] = c.units[0].lessons;
  assert.equal(nextLesson(emptyLearn(), c).id, a.id);
  const r = finishSession(emptyLearn(), { kind: 'lesson', id: a.id, results: ['first', 'helped', 'shown'], keys: ['k#0', 'k#1', 'k#2'], day: T, course: c.id });
  assert.equal(r.xp, XP.base + XP.first + XP.helped);
  assert.equal(r.score, 50);
  assert.equal(lessonState(r.learn, c, a.id), 'done');
  assert.equal(lessonState(r.learn, c, b.id), 'next');
  assert.equal(courseProgress(r.learn, c).done, 1);
  assert.deepEqual(dueReviews(r.learn, addDays(T, 1)), ['k#1', 'k#2']);
  assert.equal(streakInfo(r.learn, T).count, 1);
  const again = finishSession(r.learn, { kind: 'lesson', id: a.id, results: ['first'], day: addDays(T, 1), course: c.id });
  assert.equal(again.xp, (XP.base + XP.first) / 2);
});

test('prueba de nivel: con 80 % se supera y desbloquea sin contar como hecho a mano', () => {
  const c = courseById('algebra'); const ids = c.units[0].lessons.map((l) => l.id);
  const bad = finishSession(emptyLearn(), { kind: 'check', id: 'algebra:0', results: ['first', 'shown'], day: T });
  assert.equal(bad.passed, false);
  const ok = finishSession(emptyLearn(), { kind: 'check', id: 'algebra:0', results: ['first', 'first', 'first', 'first', 'shown'], day: T });
  assert.equal(ok.passed, true);
  const l = skipLessons(ok.learn, ids, T);
  assert.equal(nextLesson(l, c).id, c.units[1].lessons[0].id);
  assert.ok(ids.every((id) => l.done[id].test));
});

test('juegos: guardan el mejor nivel y dan XP una vez al día', () => {
  const a = arcadeResult(emptyLearn(), 'nim', 2, T);
  assert.equal(a.xp, 20);
  assert.ok(a.record);
  const b = arcadeResult(a.learn, 'nim', 1, T);
  assert.equal(b.xp, 0);
  assert.equal(b.learn.arcade.nim.best, 2);
});

test('juntar dos dispositivos suma días distintos y no duplica al repetir', () => {
  const a = finishSession({ ...emptyLearn(), start: T }, { kind: 'lesson', id: 'algebra/balanza', results: ['first'], keys: ['algebra/balanza#0'], day: T, course: 'algebra' }).learn;
  const b = finishSession({ ...emptyLearn(), start: addDays(T, -1) }, { kind: 'practice', id: 'logica/veraces', results: ['first'], day: addDays(T, -1), course: 'logica' }).learn;
  const m = mergeLearn(a, b);
  assert.equal(totalXp(m), totalXp(a) + totalXp(b));
  assert.equal(streakInfo(m, T).count, 2);
  assert.equal(m.start, addDays(T, -1));
  assert.deepEqual(mergeLearn(m, b), m);
  assert.deepEqual(mergeLearn(m, m), m);
});

test('el estado, la copia y las cuentas conservan lo aprendido; los datos antiguos siguen valiendo', () => {
  assert.deepEqual(normalize({ items: [] }).learn, emptyLearn());
  const s = { ...emptyState(), learn: finishSession({ ...emptyLearn(), start: T }, { kind: 'lesson', id: 'algebra/balanza', results: ['first'], day: T, course: 'algebra' }).learn };
  assert.ok(hasData(s), 'solo con lecciones ya hay datos que guardar en la cuenta');
  const back = readBackup(JSON.stringify(makeBackup(s)));
  assert.ok(back.ok);
  assert.deepEqual(back.state.learn, s.learn);
  assert.equal(mergeStates(emptyState(), s).learn.done['algebra/balanza'].best, 100);
  const dirty = normalizeLearn({ xp: { ayer: { a: 1 }, [T]: { a: -5, b: 'x', c: 3 } }, done: { z: 4 }, days: { [T]: null }, custom: [{ id: 1 }], prof: [] });
  assert.deepEqual(dirty.xp, { [T]: { c: 3 } });
  assert.deepEqual([dirty.done, dirty.days, dirty.custom, dirty.prof], [{}, {}, [], {}]);
});

test('el hábito «Aprender algo» se marca solo', () => {
  const item = { id: 'h', kind: 'habit', name: 'Aprender algo', auto: 'aprender', days: [0, 1, 2, 3, 4, 5, 6], start: addDays(T, -1), pauses: [], end: null, target: null };
  const s = { ...emptyState(), items: [item] };
  assert.equal(dayStats(s, T, T).pct, 0);
  s.learn = withDays(0);
  assert.equal(sourceValue(s, 'aprender', T), 1);
  assert.equal(dayStats(s, T, T).pct, 1);
});

test('recomendaciones: primero lo que interesa y a tu nivel, sin cursos acabados', () => {
  const l = { ...emptyLearn(), prof: { areas: ['ia'], level: 1 } };
  assert.equal(recommend(l, COURSES)[0].id, 'chatbots');
  const done = skipLessons(l, courseById('chatbots').units.flatMap((u) => u.lessons.map((x) => x.id)), T);
  assert.notEqual(recommend(done, COURSES)[0].id, 'chatbots');
});

test('el chat conoce tu progreso', () => {
  const s = { ...emptyState(), learn: { ...withDays(0, 1), start: T } };
  assert.match(buildBaseContext(s, T), /racha 2 días/);
  assert.match(learnContext(emptyLearn(), T), /aún no ha empezado/);
});

// ——— Tutor ———
const step = COURSES.find((c) => c.id === 'fracciones').units[0].lessons[0].steps[2];

test('tutor: ve la pantalla, sabe la solución y tiene prohibido decirla hasta que se resuelve', () => {
  const before = describeStep(step, { value: 1, tries: 1 });
  assert.match(before, /Intentos fallidos: 1/);
  assert.match(before, /no la reveles/);
  assert.match(before, /«3\/5»|tiene puesta ahora: 3\/5/);
  assert.match(describeStep(step, { value: 0, solved: true }), /YA LO HA RESUELTO/);
  assert.match(tutorPrompt({ lesson: 'X', course: 'Y', screen: before }), /Nunca des la respuesta/);
  for (const c of COURSES) for (const l of c.units.flatMap((u) => u.lessons)) for (const s of l.steps) assert.ok(!/undefined|\[object/.test(describeStep(s)), `${l.id} ${s.t}`);
});

test('tutor sin IA: da pistas de menos a más y se detiene', () => {
  const first = offlineHint(step, 0).text; assert.ok(first.length > 10);
  assert.equal(offlineHint(step, 99).last, true);
  for (const s of COURSES.flatMap((c) => c.units.flatMap((u) => u.lessons.flatMap((l) => l.steps)))) assert.ok(offlineHint(s, 0).text);
});

const fake = (res) => { const seen = []; return { seen, start: (system, history) => ({ system, history }), send: async (conv, opts) => { seen.push({ conv, opts }); return { calls: [], text: '', usage: { input: 1, output: 1 }, ...res }; } }; };
const k = { provider: 'anthropic', key: 'x' };

test('askTutor manda la pantalla y la conversación, sin herramientas', async () => {
  const ad = fake({ text: '¿Cuántas porciones ves en total?' });
  const r = await askTutor({ k, model: 'm', history: [{ role: 'user', text: 'no lo veo' }], ctx: { lesson: 'Partes', screen: describeStep(step) }, ad });
  assert.equal(r.text, '¿Cuántas porciones ves en total?');
  assert.deepEqual(ad.seen[0].opts.tools, []);
  assert.match(ad.seen[0].conv.system, /PANTALLA AHORA/);
  await assert.rejects(askTutor({ k, model: 'm', history: [], ctx: {}, ad: fake({ text: ' ' }) }), /No he recibido respuesta/);
});

const good = { titulo: 'Volcanes', pasos: [
  { tipo: 'opcion', pregunta: '¿Qué sale de un volcán?', correctas: ['Lava'], incorrectas: ['Arena', 'Nieve'], explicacion: 'Es roca fundida.', pista: '¿Qué hay bajo tierra?' },
  { tipo: 'info', texto: 'El magma se llama lava al salir.' },
  { tipo: 'numero', pregunta: '2 + 2', numero: 4, explicacion: 'Son cuatro.' },
  { tipo: 'orden', pregunta: 'Ordena', correctas: ['a', 'b', 'c'], explicacion: 'Porque sí.' },
  { tipo: 'parejas', pregunta: 'Une', parejas: [{ a: '1', b: 'uno' }, { a: '2', b: 'dos' }], explicacion: 'Eso.' },
  { tipo: 'clasificar', pregunta: 'Clasifica', grupos: ['X', 'Y'], elementos: [{ texto: 'p', grupo: 0 }, { texto: 'q', grupo: 1 }, { texto: 'r', grupo: 0 }], explicacion: 'Eso.' },
  { tipo: 'huecos', pregunta: 'Completa', texto: 'La ___ quema', correctas: ['lava'], incorrectas: ['nieve'], explicacion: 'Mucho.' },
] };

test('lecciones a medida: se convierten a pasos de la app y se descartan los defectuosos', () => {
  const l = parseLesson(good);
  assert.equal(l.name, 'Volcanes');
  assert.deepEqual(l.steps.map((s) => s.t), ['pick', 'info', 'num', 'order', 'match', 'sort', 'fill']);
  assert.ok(check(l.steps[0], 0).ok);
  const messy = parseLesson({ ...good, pasos: [...good.pasos, { tipo: 'opcion', pregunta: 'sin opciones', explicacion: 'x' }, { tipo: 'numero', pregunta: 'mal', numero: 'hola', explicacion: 'x' }, { tipo: 'inventado' }] });
  assert.equal(messy.steps.length, 7);
  assert.equal(parseLesson({ titulo: 'x', pasos: [good.pasos[1]] }), null);
  assert.equal(parseLesson('hola'), null);
  assert.deepEqual(LESSON_TOOL.parameters.required, ['titulo', 'pasos']);
  assert.ok(l.steps.filter(isGraded).length >= 3);
});

test('createLesson acepta herramienta o JSON en texto y avisa si no sirve', async () => {
  const a = await createLesson({ k, model: 'm', topic: 'volcanes', ad: fake({ calls: [{ name: 'crear_leccion', args: good }] }) });
  assert.equal(a.topic, 'volcanes');
  const b = await createLesson({ k, model: 'm', topic: 'volcanes', ad: fake({ text: `Aquí va: ${JSON.stringify(good)}` }) });
  assert.equal(b.steps.length, 7);
  await assert.rejects(createLesson({ k, model: 'm', topic: 'volcanes', ad: fake({ text: 'no sé' }) }), /no ha conseguido/);
});

test('una lección guardada con contenido raro no llega a pantalla', () => {
  const steps = [{ t: 'info', md: 'a', fig: ['draw', { els: [['circle', 1, 1, 1, '"><img src=x onerror=alert(1)>']] }] }, { t: 'slide', q: 'x' }, { t: 'pick', q: 'x', why: 'y', opts: [{ fig: ['draw', {}] }, 'b'], a: 0 }, null, { t: 'sort', q: 'x', why: 'z' }];
  const out = safeSteps(steps);
  assert.ok(out.every((s) => !s.fig && (s.opts || []).every((o) => typeof o === 'string')));
  assert.ok(!out.some((s) => s.t === 'slide' || s.t === 'sort'));
  assert.deepEqual(safeSteps(null), []);
});
