// Progreso de aprendizaje: XP, racha, cargas, ligas, repaso espaciado y qué toca ahora.
// Sin DOM. Todo lo que se puede deducir (racha, cargas, liga) se calcula, no se guarda:
// así juntar dos dispositivos es unir días y quedarse con el mayor.
import { addDays, weekday, range } from '../dates.js';

export const STREAK_PROBLEMS = 3; // 3 problemas o 1 concepto mantienen la racha
export const CHARGE_EVERY = 5;
export const CHARGE_MAX = 2;
export const XP = { base: 20, first: 10, helped: 5, practice: 6, review: 5, puzzle: 40, check: 60, arcade: 10 };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const TIERS = [
  { id: 'nebulosa', name: 'Nebulosa', k: 10, goal: 80, color: '#6E7BA8' },
  { id: 'nitrogeno', name: 'Nitrógeno', k: 77, goal: 150, color: '#7FA6D9' },
  { id: 'hielo', name: 'Hielo', k: 273, goal: 220, color: '#8FD3EE' },
  { id: 'geiser', name: 'Géiser', k: 373, goal: 300, color: '#6FE3DA' },
  { id: 'ascua', name: 'Ascua', k: 900, goal: 400, color: '#C9482E' },
  { id: 'lava', name: 'Lava', k: 1400, goal: 500, color: '#EE6A35' },
  { id: 'acero', name: 'Acero fundido', k: 1800, goal: 650, color: '#F58F3A' },
  { id: 'enana', name: 'Enana roja', k: 3500, goal: 800, color: '#FFB057' },
  { id: 'sol', name: 'Sol', k: 5772, goal: 1000, color: '#FFD36B' },
  { id: 'sirio', name: 'Sirio', k: 9940, goal: 1300, color: '#CFE3FF' },
];

export function emptyLearn() {
  return {
    start: null, prof: {}, cur: null, enrolled: {}, done: {}, prac: {}, checks: {}, xp: {}, days: {},
    review: {}, arcade: {}, puzzles: {}, custom: [], prefs: { sound: true, goal: 1 },
  };
}

const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const num = (x, min = 0) => (Number.isFinite(x) ? Math.max(min, Math.round(x)) : min);
const mapObj = (raw, fn) => {
  const out = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    if (k === '__proto__') continue;
    const r = fn(v, k);
    if (r !== undefined) out[k] = r;
  }
  return out;
};
const record = (v) => (v && typeof v === 'object' && DAY.test(v.at) ? { at: v.at, best: Math.min(100, num(v.best)), n: num(v.n, 1), ...(v.test ? { test: true } : {}) } : undefined);

/** Deja los datos de aprendizaje con la forma actual, descartando lo que no encaje. */
export function normalizeLearn(raw) {
  const r = obj(raw);
  const base = emptyLearn();
  return {
    start: DAY.test(r.start) ? r.start : null,
    prof: obj(r.prof),
    cur: typeof r.cur === 'string' ? r.cur : null,
    enrolled: mapObj(r.enrolled, (v) => (DAY.test(v) ? v : undefined)),
    done: mapObj(r.done, record),
    prac: mapObj(r.prac, record),
    checks: mapObj(r.checks, record),
    xp: mapObj(r.xp, (v, k) => (DAY.test(k) ? mapObj(v, (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : undefined)) : undefined)),
    days: mapObj(r.days, (v, k) => (DAY.test(k) && v && typeof v === 'object' ? { p: num(v.p), c: num(v.c), s: num(v.s) } : undefined)),
    review: mapObj(r.review, (v) => (v && typeof v === 'object' && DAY.test(v.due) ? { box: Math.min(5, num(v.box)), due: v.due, at: DAY.test(v.at) ? v.at : v.due } : undefined)),
    arcade: mapObj(r.arcade, (v) => (v && typeof v === 'object' ? { best: num(v.best), n: num(v.n), at: DAY.test(v.at) ? v.at : null } : undefined)),
    puzzles: mapObj(r.puzzles, (v, k) => (DAY.test(k) && v ? 1 : undefined)),
    custom: Array.isArray(r.custom) ? r.custom.filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.steps)).slice(-30) : [],
    prefs: { ...base.prefs, ...obj(r.prefs) },
  };
}

export const learnOf = (state) => state.learn || emptyLearn();
export const hasLearn = (state) => { const l = learnOf(state); return !!l.start || Object.keys(l.xp).length > 0 || Object.keys(l.done).length > 0; };

/** Une el progreso de dos dispositivos. Repetirlo no cambia nada (es idempotente). */
export function mergeLearn(mine, theirs) {
  const a = normalizeLearn(mine); const b = normalizeLearn(theirs);
  const join = (x, y, fn) => { const out = { ...y }; for (const [k, v] of Object.entries(x)) out[k] = k in y ? fn(v, y[k]) : v; return out; };
  const maxes = (x, y) => join(x, y, (m, n) => Math.max(m, n));
  const rec = (x, y) => ({ at: x.at < y.at ? x.at : y.at, best: Math.max(x.best, y.best), n: Math.max(x.n, y.n), ...(x.test && y.test ? { test: true } : {}) });
  const custom = new Map(b.custom.map((l) => [l.id, l]));
  for (const l of a.custom) custom.set(l.id, l);
  return normalizeLearn({
    start: a.start && b.start ? (a.start < b.start ? a.start : b.start) : a.start || b.start,
    prof: { ...b.prof, ...a.prof },
    cur: a.cur || b.cur,
    enrolled: join(a.enrolled, b.enrolled, (x, y) => (x < y ? x : y)),
    done: join(a.done, b.done, rec), prac: join(a.prac, b.prac, rec), checks: join(a.checks, b.checks, rec),
    xp: join(a.xp, b.xp, maxes),
    days: join(a.days, b.days, maxes),
    review: join(a.review, b.review, (x, y) => (x.at >= y.at ? x : y)),
    arcade: join(a.arcade, b.arcade, (x, y) => ({ best: Math.max(x.best, y.best), n: Math.max(x.n, y.n), at: (x.at || '') > (y.at || '') ? x.at : y.at })),
    puzzles: { ...b.puzzles, ...a.puzzles },
    custom: [...custom.values()],
    prefs: { ...b.prefs, ...a.prefs },
  });
}

// ——— XP ———
const sum = (o) => Object.values(o || {}).reduce((n, v) => n + v, 0);
export const xpOn = (l, day) => sum(l.xp[day]);
export const totalXp = (l) => Object.values(l.xp).reduce((n, d) => n + sum(d), 0);
export const mondayOf = (key) => addDays(key, -weekday(key));
export const weekXp = (l, monday) => range(monday, addDays(monday, 6)).reduce((n, k) => n + xpOn(l, k), 0);

/** Suma XP a un día. La clave identifica qué se hizo: repetirlo el mismo día no suma dos veces. */
export function addXp(l, day, key, amount) {
  if (!(amount > 0)) return l;
  const cur = l.xp[day] || {};
  return { ...l, xp: { ...l.xp, [day]: { ...cur, [key]: Math.max(cur[key] || 0, Math.round(amount)) } } };
}

const bumpDay = (l, day, patch) => {
  const d = l.days[day] || { p: 0, c: 0, s: 0 };
  return { ...l, days: { ...l.days, [day]: { p: d.p + (patch.p || 0), c: d.c + (patch.c || 0), s: d.s + (patch.s || 0) } } };
};
/** Cuenta problemas resueltos: 3 en un día ya mantienen la racha. */
export const addProblems = (l, day, n = 1) => (n > 0 ? bumpDay(l, day, { p: n }) : l);

// ——— Racha y cargas ———
export const activeDay = (l, day) => { const d = l.days[day]; return !!d && (d.c > 0 || d.p >= STREAK_PROBLEMS); };

/**
 * Recorre los días desde el primero. Cada día activo suma uno; cada 5 activos seguidos dan una carga
 * (máximo 2). Un día perdido gasta una carga y, si no hay, la racha vuelve a cero. Las vacaciones no
 * gastan cargas ni suman. Hoy, si aún no has aprendido, no cuenta como perdido.
 */
export function streakInfo(l, today, onBreak = () => false) {
  const active = Object.keys(l.days).filter((k) => k <= today && activeDay(l, k)).sort();
  const out = { count: 0, best: 0, charges: 1, todayDone: activeDay(l, today), saved: new Set(), next: CHARGE_EVERY, total: active.length };
  if (!active.length) return out;
  let since = 0;
  for (let k = active[0]; k <= today; k = addDays(k, 1)) {
    if (activeDay(l, k)) {
      out.count++;
      since++;
      if (since % CHARGE_EVERY === 0) out.charges = Math.min(CHARGE_MAX, out.charges + 1);
      out.best = Math.max(out.best, out.count);
    } else if (onBreak(k)) {
      out.saved.add(k);
    } else if (k === today) {
      break;
    } else if (out.count && out.charges > 0) {
      out.charges--;
      out.saved.add(k);
    } else {
      out.count = 0;
      since = 0;
    }
  }
  out.next = CHARGE_EVERY - (since % CHARGE_EVERY);
  return out;
}

/** Próxima meta de racha cercana: 3 → 7 → 14 → 30… */
export const streakTarget = (n) => [3, 7, 14, 30, 50, 100, 200, 365].find((t) => t > n) || Math.ceil((n + 1) / 365) * 365;

// ——— Ligas ———
/** Liga actual, deducida semana a semana: llegar a la meta sube, quedarse por debajo de un tercio baja. */
export function leagueInfo(l, today) {
  const days = Object.keys(l.xp).filter((k) => k <= today).sort();
  const thisMon = mondayOf(today);
  const weeks = [];
  let tier = 0;
  if (days.length) {
    for (let m = mondayOf(days[0]); m < thisMon; m = addDays(m, 7)) {
      const xp = weekXp(l, m);
      const from = tier;
      if (xp >= TIERS[tier].goal) tier = Math.min(TIERS.length - 1, tier + 1);
      else if (xp < TIERS[tier].goal / 3) tier = Math.max(0, tier - 1);
      weeks.push({ monday: m, xp, tier: from, move: tier - from });
    }
  }
  const goal = TIERS[tier].goal;
  return { tier, xp: weekXp(l, thisMon), goal, floor: Math.ceil(goal / 3), weeks, monday: thisMon, daysLeft: 7 - weekday(today), last: weeks[weeks.length - 1] || null };
}

/** Tabla de la semana: tú ahora frente a tus propias semanas anteriores. */
export function leagueTable(l, today, max = 8) {
  const info = leagueInfo(l, today);
  const rows = info.weeks.filter((w) => w.xp > 0).slice(-(max - 1)).map((w) => ({ monday: w.monday, xp: w.xp, now: false }));
  rows.push({ monday: info.monday, xp: info.xp, now: true });
  return rows.sort((a, b) => b.xp - a.xp || (a.now ? -1 : 1));
}

// ——— Repaso espaciado (cajas de Leitner) ———
export const BOX_DAYS = [1, 2, 5, 12, 30, 90];
export function reviewResult(l, id, ok, day) {
  const cur = l.review[id];
  // Lo que sale a la primera sin haber fallado nunca vuelve más tarde.
  const box = ok ? Math.min(5, cur ? cur.box + 1 : 3) : 0;
  return { ...l, review: { ...l.review, [id]: { box, due: addDays(day, BOX_DAYS[box]), at: day } } };
}
export const dueReviews = (l, today) => Object.entries(l.review).filter(([, r]) => r.due <= today)
  .sort((a, b) => a[1].box - b[1].box || a[1].due.localeCompare(b[1].due)).map(([id]) => id);
export const mistakes = (l) => Object.entries(l.review).filter(([, r]) => r.box === 0).map(([id]) => id);

// ——— Terminar cosas ———
const keep = (old, day, score) => ({ at: old?.at || day, best: Math.max(old?.best || 0, score), n: (old?.n || 0) + 1 });

/** XP de una lección: base + cada problema a la primera (o con ayuda). Repetir da la mitad. */
export function lessonXp(results, repeat = false) {
  const n = XP.base + results.reduce((a, r) => a + (r === 'first' ? XP.first : r === 'helped' ? XP.helped : 0), 0);
  return Math.round(repeat ? n / 2 : n);
}
export const scoreOf = (results) => (results.length ? Math.round((results.reduce((a, r) => a + (r === 'first' ? 1 : r === 'helped' ? 0.5 : 0), 0) / results.length) * 100) : 100);

/**
 * Cierra una sesión del reproductor. kind: 'lesson' | 'practice' | 'check' | 'review' | 'puzzle' | 'custom'.
 * results: 'first' | 'helped' | 'shown' por problema; keys: id de cada problema para el repaso.
 */
export function finishSession(l, { kind, id, results = [], keys = [], day, course = null }) {
  const score = scoreOf(results);
  const solved = results.filter((r) => r !== 'shown').length;
  let next = l;
  let xp = 0;
  let passed = true;
  if (kind === 'lesson' || kind === 'custom') {
    xp = lessonXp(results, !!l.done[id] && !l.done[id].test);
    next = { ...next, done: { ...next.done, [id]: keep(l.done[id], day, score) } };
  } else if (kind === 'practice') {
    xp = solved * XP.practice;
    next = { ...next, prac: { ...next.prac, [id]: keep(l.prac[id], day, score) } };
  } else if (kind === 'check') {
    passed = score >= 80;
    xp = passed ? XP.check : solved * XP.review;
    next = { ...next, checks: { ...next.checks, [id]: keep(l.checks[id], day, score) } };
  } else if (kind === 'puzzle') {
    xp = XP.puzzle;
    next = { ...next, puzzles: { ...next.puzzles, [day]: 1 } };
  } else xp = solved * XP.review;
  const before = xpOn(l, day);
  const key = kind === 'review' ? `review:${(l.days[day]?.s || 0) + 1}` : `${kind}:${id}`;
  next = addXp(next, day, key, xp);
  next = bumpDay(next, day, kind === 'review' ? { s: 1 } : { c: 1 });
  keys.forEach((k, i) => { if (k) next = reviewResult(next, k, results[i] === 'first', day); });
  if (course) next = { ...next, cur: course, enrolled: { ...next.enrolled, [course]: next.enrolled[course] || day } };
  return { learn: next, xp: xpOn(next, day) - before, score, passed };
}

/** Superar la prueba de un nivel desbloquea sus conceptos sin tener que hacerlos. */
export function skipLessons(l, ids, day) {
  const done = { ...l.done };
  for (const id of ids) if (!done[id]) done[id] = { at: day, best: 80, n: 1, test: true };
  return { ...l, done };
}

export function arcadeResult(l, game, score, day) {
  const cur = l.arcade[game] || { best: 0, n: 0 };
  const before = xpOn(l, day);
  let next = { ...l, arcade: { ...l.arcade, [game]: { best: Math.max(cur.best, score), n: cur.n + 1, at: day } } };
  next = addXp(next, day, `arcade:${game}`, XP.arcade * Math.min(5, score));
  if (score > 0) next = addProblems(next, day, 1);
  return { learn: next, xp: xpOn(next, day) - before, record: score > cur.best };
}

// ——— Recorrido ———
export const courseLessons = (c) => c.units.flatMap((u) => u.lessons);
export function courseProgress(l, c) {
  const all = courseLessons(c);
  const done = all.filter((x) => l.done[x.id]).length;
  return { done, total: all.length, pct: all.length ? done / all.length : 0 };
}
/** Primer concepto sin hacer, o null si el curso está completo. */
export const nextLesson = (l, c) => courseLessons(c).find((x) => !l.done[x.id]) || null;
export function lessonState(l, c, id) {
  if (l.done[id]) return 'done';
  return nextLesson(l, c)?.id === id ? 'next' : 'locked';
}

/** Cursos recomendados según lo que contó la persona al empezar y lo que ya ha hecho. */
export function recommend(l, courses, n = 6) {
  const areas = l.prof.areas || [];
  const level = Number.isFinite(l.prof.level) ? l.prof.level : 1;
  return courses
    .filter((c) => courseProgress(l, c).pct < 1)
    .map((c, i) => ({ c, s: (areas.includes(c.area) ? 4 : 0) + (l.enrolled[c.id] ? -2 : 0) - Math.abs((c.level || 1) - level) - i / 100 }))
    .sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.c);
}

/** Resumen corto para el chat de la IA. */
export function learnContext(l, today, courses = []) {
  if (!l.start) return 'Aprendizaje: aún no ha empezado ningún curso.';
  const s = streakInfo(l, today);
  const lg = leagueInfo(l, today);
  const on = courses.map((c) => ({ c, p: courseProgress(l, c) })).filter((x) => x.p.done).map((x) => `${x.c.name} ${x.p.done}/${x.p.total}`);
  return `Aprendizaje: racha ${s.count} días (hoy ${s.todayDone ? 'hecho' : 'pendiente'}, ${s.charges} cargas) · ${totalXp(l)} XP · liga ${TIERS[lg.tier].name} (${lg.xp}/${lg.goal} XP esta semana) · repasos pendientes ${dueReviews(l, today).length} · conceptos hechos ${Object.keys(l.done).length}${on.length ? ` · cursos: ${on.join(', ')}` : ''}.`;
}
