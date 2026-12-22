// Catálogo: áreas, rutas y cursos, y cómo se monta cada sesión (lección, práctica, prueba, repaso, puzle).
import mates from './courses/mates.js';
import logica from './courses/logica.js';
import programacion from './courses/programacion.js';
import datos from './courses/datos.js';
import ciencia from './courses/ciencia.js';
import ia from './courses/ia.js';
import vida from './courses/vida.js';
import { GENS } from './gens.js';
import { GAMES, DAILY } from './games.js';
import { isGraded, problemsIn } from './checks.js';
import { rng, hash } from './rng.js';

/** c: color de acento; c2: contraste; ink: texto sobre el acento. */
export const AREAS = [
  { id: 'matematicas', name: 'Matemáticas', c: '#FFC24A', c2: '#7CC4FF', deep: '#94601A' },
  { id: 'logica', name: 'Lógica', c: '#C9A2FF', c2: '#FFC24A', deep: '#5E3A93' },
  { id: 'programacion', name: 'Programación', c: '#7CC4FF', c2: '#FFC24A', deep: '#215A8F' },
  { id: 'datos', name: 'Datos', c: '#6FE3DA', c2: '#FF9A73', deep: '#17696B' },
  { id: 'ciencia', name: 'Ciencia', c: '#FF9A73', c2: '#7CC4FF', deep: '#8F3D22' },
  { id: 'ia', name: 'Inteligencia artificial', c: '#FF8FB8', c2: '#6FE3DA', deep: '#8C2F5A' },
  { id: 'vida', name: 'Vida diaria', c: '#A9DB7E', c2: '#FFC24A', deep: '#47702A' },
];
export const areaOf = (id) => AREAS.find((a) => a.id === id) || AREAS[0];

export const COURSES = [...mates, ...logica, ...programacion, ...datos, ...ciencia, ...ia, ...vida];
export const courseById = (id) => COURSES.find((c) => c.id === id) || null;
export const LEVELS = ['Desde cero', 'Inicial', 'Intermedio', 'Avanzado'];

/** Rutas: varios cursos en orden hacia una meta. */
export const PATHS = [
  { id: 'base', name: 'Mates desde cero', desc: 'De las fracciones a las curvas.', courses: ['fracciones', 'algebra', 'geometria', 'funciones', 'calculo'] },
  { id: 'programar', name: 'Aprender a programar', desc: 'Primero la idea, después el código.', courses: ['codigo', 'ordenador', 'algoritmos'] },
  { id: 'ia', name: 'Entender la IA', desc: 'Probabilidad, redes y chatbots.', courses: ['probabilidad', 'funciones', 'redes', 'chatbots'] },
  { id: 'critico', name: 'Que no te engañen', desc: 'Lógica, datos y sesgos.', courses: ['logica', 'estadistica', 'mente', 'dinero'] },
  { id: 'universo', name: 'Cómo funciona el mundo', desc: 'De los átomos a las estrellas.', courses: ['movimiento', 'quimica', 'entropia', 'biologia', 'cielo'] },
  { id: 'cabeza', name: 'Para darle vueltas', desc: 'Puzles, juegos e infinitos.', courses: ['estrategia', 'numeros', 'entropia'] },
];

const lessonIndex = new Map();
for (const c of COURSES) c.units.forEach((u, ui) => u.lessons.forEach((l) => lessonIndex.set(l.id, { course: c, unit: u, ui, lesson: l })));
export const findLesson = (id) => lessonIndex.get(id) || null;

/** Paso guardado para repasar: «curso/leccion#3». */
export function stepByKey(key) {
  const at = key.lastIndexOf('#');
  const hit = at > 0 && lessonIndex.get(key.slice(0, at));
  const step = hit && hit.lesson.steps[Number(key.slice(at + 1))];
  return step && isGraded(step) ? { step, ...hit } : null;
}
const graded = (l) => l.steps.map((s, i) => ({ s, key: `${l.id}#${i}` })).filter((x) => isGraded(x.s));
const noHelp = (s) => { const { h, ...rest } = s; return rest; };

/** Práctica de un concepto: problemas nuevos si hay generador, y mezcla con lo anterior. Sin pistas. */
export function practiceSteps(lesson, rand, n = 6) {
  const { course } = lessonIndex.get(lesson.id);
  const out = [];
  for (const g of lesson.gen || []) for (let i = 0; i < 4 && out.length < 4; i++) { const s = GENS[g](rand); if (!out.some((x) => x.step.q === s.q)) out.push({ step: noHelp(s), key: null }); }
  const own = rand.shuffle(graded(lesson)).slice(0, n - out.length - (out.length ? 1 : 2)).map((x) => ({ step: noHelp(x.s), key: x.key }));
  const all = course.units.flatMap((u) => u.lessons); const before = all.slice(0, all.findIndex((l) => l.id === lesson.id));
  const old = rand.shuffle(before.flatMap(graded)).slice(0, Math.max(0, n - out.length - own.length)).map((x) => ({ step: noHelp(x.s), key: x.key }));
  return rand.shuffle([...out, ...own, ...old]).slice(0, n);
}

/** Prueba de un nivel: uno o dos problemas de cada concepto. */
export function checkSteps(course, ui, rand, n = 8) {
  const ls = course.units[ui].lessons; const per = Math.max(2, Math.ceil(n / ls.length));
  return rand.shuffle(ls.flatMap((l) => rand.shuffle(graded(l)).slice(0, per).map((x) => ({ step: noHelp(x.s), key: x.key })))).slice(0, Math.max(n, ls.length * 2));
}

/** Un minijuego como paso del reproductor. */
export function gameStep(id, level, rand) {
  const g = GAMES[id]; const cfg = g.make(level, rand);
  return cfg.step ? { h: g.how, ...cfg.step } : { t: 'game', game: id, cfg, q: g.desc, h: g.how, why: g.how };
}
/** Puzle del día: el mismo todo el día, más difícil hacia el fin de semana. */
export function dailyPuzzle(day) {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
  const id = DAILY[n % DAILY.length];
  const dow = (n + 3) % 7; // lunes = 0
  return { id, level: 1 + dow, name: GAMES[id].name, seed: hash(`puzle:${day}`) };
}

/** Comprueba todo el contenido. Devuelve la lista de fallos. */
export function auditCatalog(courses = COURSES) {
  const out = []; const ids = new Set();
  for (const c of courses) {
    if (!AREAS.some((a) => a.id === c.area)) out.push(`${c.id}: área desconocida`);
    for (const l of c.units.flatMap((u) => u.lessons)) {
      if (ids.has(l.id)) out.push(`${l.id}: id repetido`);
      ids.add(l.id);
      if (graded(l).length < 3) out.push(`${l.id}: pocos problemas`);
      for (const g of l.gen || []) if (!GENS[g]) out.push(`${l.id}: generador ${g} no existe`);
      l.steps.forEach((s, i) => problemsIn(s).forEach((p) => out.push(`${l.id}#${i}: ${p}`)));
    }
  }
  return out;
}
export { rng };
