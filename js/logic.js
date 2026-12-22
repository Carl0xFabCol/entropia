// Reglas de Entropía, sin DOM: qué toca cada día, cuánto se cumplió y de qué color se pinta.
import { addDays, fromKey, weekday, range, shortDate } from './dates.js';
import { reposOf } from './github.js';

/** Paletas de cinco pasos: [nada, bajo, medio, alto, perfecto]. La vista general usa siempre ámbar. */
export const PALETTES = {
  ambar: { name: 'Ámbar', steps: ['#2E2B28', '#5C3B10', '#94601A', '#D08A22', '#FFC24A'] },
  azul: { name: 'Azul', steps: ['#2E2B28', '#173A5C', '#215A8F', '#3384C9', '#7CC4FF'] },
  violeta: { name: 'Violeta', steps: ['#2E2B28', '#3E2563', '#5E3A93', '#8657CC', '#C9A2FF'] },
  rosa: { name: 'Rosa', steps: ['#2E2B28', '#5A1F3A', '#8C2F5A', '#C9487F', '#FF8FB8'] },
  turquesa: { name: 'Turquesa', steps: ['#2E2B28', '#0F4446', '#17696B', '#22A3A0', '#6FE3DA'] },
  verde: { name: 'Verde', steps: ['#2E2B28', '#24401A', '#3C6A28', '#62A040', '#A9DB7E'] },
  coral: { name: 'Coral', steps: ['#2E2B28', '#5C2716', '#8F3D22', '#CF5E36', '#FF9A73'] },
};
export const GOAL_COLORS = ['azul', 'violeta', 'rosa', 'turquesa', 'coral', 'ambar'];

/** Vacaciones: tramo en el que ningún hábito cuenta. Los eventos sí siguen contando. */
export function breakOn(state, key) {
  return (state.breaks || []).find((b) => key >= b.from && (!b.to || key <= b.to)) || null;
}

export function isPaused(item, key) {
  return (item.pauses || []).some((p) => key >= p.from && (!p.to || key <= p.to));
}

/**
 * Días de la semana en que tocaba un hábito en una fecha. Cambiar los días de un hábito
 * guarda un tramo nuevo desde hoy, así los días pasados conservan su color.
 */
export function daysOn(item, key) {
  const sched = item.schedule;
  if (!sched || !sched.length) return item.days;
  let days = sched[0].days;
  for (const s of sched) if (s.from <= key) days = s.days;
  return days;
}

export function isScheduled(item, key) {
  if (item.kind === 'event') return item.date === key;
  if (key < item.start) return false;
  if (item.end && key > item.end) return false;
  if (!daysOn(item, key).includes(weekday(key))) return false;
  return !isPaused(item, key);
}

/** Aporte de una tarea al día, de 0 a 1. */
export function progress(item, value) {
  if (!value) return 0;
  if (item.target) return Math.min(value / item.target, 1);
  return value ? 1 : 0;
}

/**
 * Filtros del mapa: null (todo), '@vida' (tareas sin proyecto), '@proyectos'
 * (tareas de algún proyecto) o el id de un objetivo.
 */
export const VIDA = '@vida';
export const PROYECTOS = '@proyectos';

export function matchesFilter(it, filter) {
  if (filter === null || filter === undefined) return true;
  if (filter === VIDA) return !it.projectId;
  if (filter === PROYECTOS) return !!it.projectId;
  return it.goalId === filter;
}

// ——— Registro por fuente y tareas que se cumplen solas ———

/**
 * Fuentes automáticas. `state.activity[fuente][clave][día] = número`:
 * GitHub por repositorio («dueño/repo») con commits; Claude Code y Codex por proyecto
 * (o '-' si la sesión no era de ningún proyecto) con sesiones.
 */
export const AUTO_SOURCES = {
  aprender: { name: 'Aprender', unit: ['concepto', 'conceptos'] },
  github: { name: 'GitHub', unit: ['commit', 'commits'] },
  'claude-code': { name: 'Claude Code', unit: ['sesión', 'sesiones'] },
  codex: { name: 'Codex', unit: ['sesión', 'sesiones'] },
};

const lower = (s) => String(s || '').toLowerCase();

/** Repositorios de un proyecto (o de todos si projectId es null), en minúsculas. */
export function projectRepos(state, projectId = null) {
  const out = new Set();
  for (const p of state.projects || []) {
    if (projectId && p.id !== projectId) continue;
    for (const r of reposOf(p)) out.add(lower(r));
  }
  return out;
}

/**
 * Cuánto hubo de una fuente en un día. Con proyecto, solo lo de ese proyecto;
 * sin proyecto, todo (en GitHub, todos tus repositorios importados).
 */
export function sourceValue(state, source, key, projectId = null) {
  // Lo aprendido vive con los cursos, no en el registro: conceptos, prácticas y repasos de ese día.
  if (source === 'aprender') { const d = projectId ? null : state.learn?.days?.[key]; return d ? (d.c || 0) + (d.s || 0) : 0; }
  const bucket = state.activity?.[source];
  if (!bucket) return 0;
  let n = 0;
  if (source === 'github') {
    const repos = projectId ? projectRepos(state, projectId) : null;
    for (const [repo, days] of Object.entries(bucket)) {
      if (repos && !repos.has(lower(repo))) continue;
      n += days?.[key] || 0;
    }
    return n;
  }
  if (projectId) return bucket[projectId]?.[key] || 0;
  for (const days of Object.values(bucket)) n += days?.[key] || 0;
  return n;
}

/** Valor de una tarea que se cumple sola: lo que diga su fuente ese día. */
export function autoValue(state, item, key) {
  return AUTO_SOURCES[item.auto] ? sourceValue(state, item.auto, key, item.projectId || null) : 0;
}

/** Registro del día de un día (y la del día con las tareas automáticas ya calculadas). */
export function dayLog(state, key, items = state.items) {
  const base = state.logs[key] || {};
  let log = base;
  for (const it of items) {
    if (!it.auto || !AUTO_SOURCES[it.auto]) continue;
    if (log === base) log = { ...base };
    const v = autoValue(state, it, key);
    if (v) log[it.id] = v;
    else delete log[it.id];
  }
  return log;
}

export function itemsForDay(state, key, goalId = null) {
  const onBreak = !!breakOn(state, key);
  return state.items.filter((it) => matchesFilter(it, goalId)
    && !(onBreak && it.kind === 'habit') && isScheduled(it, key));
}

// ——— Logros ———

/**
 * Logros de un día: los apuntados y los cobros enlazados a un proyecto.
 * No cambian el color del día; el mapa los marca con un punto.
 */
export function winsOn(state, key, filter = null) {
  const projects = new Map((state.projects || []).map((p) => [p.id, p]));
  const fromMoney = (state.money || [])
    .filter((m) => m.date === key && m.kind === 'ingreso' && m.projectId)
    .map((m) => ({ id: `money:${m.id}`, date: key, text: `Cobro: ${m.note || m.category}`, projectId: m.projectId, source: 'finanzas', at: m.at || '', moneyId: m.id, amount: m.amount }));
  const all = [...(state.wins || []).filter((w) => w.date === key), ...fromMoney];
  return all.filter((w) => {
    if (filter === null || filter === undefined) return true;
    if (filter === VIDA) return !w.projectId;
    if (filter === PROYECTOS) return !!w.projectId;
    return projects.get(w.projectId)?.goalId === filter;
  }).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/** Días con algún logro, para pintar el punto del mapa sin recorrer todo cada vez. */
export function winDays(state, filter = null) {
  const out = new Set();
  const keys = new Set([...(state.wins || []).map((w) => w.date), ...(state.money || []).filter((m) => m.kind === 'ingreso' && m.projectId).map((m) => m.date)]);
  for (const k of keys) if (winsOn(state, k, filter).length) out.add(k);
  return out;
}

/** Último día en que un proyecto se movió: logros, hitos cerrados, tareas cumplidas o cobros. */
export function projectLastActivity(state, projectId) {
  let last = null;
  const bump = (k) => { if (k && (!last || k > last)) last = k; };
  for (const w of state.wins || []) if (w.projectId === projectId) bump(w.date);
  for (const m of state.milestones || []) if (m.projectId === projectId) bump(m.done);
  for (const m of state.money || []) if (m.projectId === projectId && m.kind === 'ingreso') bump(m.date);
  // El registro también cuenta: commits en sus repositorios y sesiones de agentes.
  const repos = projectRepos(state, projectId);
  for (const [repo, days] of Object.entries(state.activity?.github || {})) {
    if (repos.has(lower(repo))) for (const k of Object.keys(days || {})) bump(k);
  }
  for (const src of ['claude-code', 'codex']) for (const k of Object.keys(state.activity?.[src]?.[projectId] || {})) bump(k);
  const ids = new Set(state.items.filter((it) => it.projectId === projectId).map((it) => it.id));
  if (ids.size) {
    for (const [k, day] of Object.entries(state.logs)) {
      if (Object.keys(day).some((id) => ids.has(id))) bump(k);
    }
  }
  return last;
}

/** Días desde la última actividad, o null si nunca se movió. */
export function daysSince(from, to) {
  if (!from) return null;
  return Math.round((fromKey(to) - fromKey(from)) / 864e5);
}

export const STALE_DAYS = 14;

/** Resumen de una semana (de lunes a domingo) para la vista Semana y la exportación. */
export function weekSummary(state, monday, today) {
  const keys = range(monday, addDays(monday, 6));
  const days = keys.map((k) => ({ ...dayStats(state, k, today), wins: winsOn(state, k) }));
  const counted = days.filter((d) => d.kind === 'done');
  const avg = counted.length ? counted.reduce((a, d) => a + d.pct, 0) / counted.length : null;
  const wins = days.flatMap((d) => d.wins);
  const closed = (state.milestones || []).filter((m) => m.done && m.done >= monday && m.done <= keys[6]);
  const projects = (state.projects || []).filter((p) => !p.archived);
  const moved = projects.map((p) => ({
    project: p,
    wins: wins.filter((w) => w.projectId === p.id),
    milestones: closed.filter((m) => m.projectId === p.id),
  })).filter((x) => x.wins.length || x.milestones.length)
    .sort((a, b) => b.wins.length + b.milestones.length - a.wins.length - a.milestones.length);
  const end = keys[6] < today ? keys[6] : today;
  const stalled = projects.filter((p) => !moved.some((x) => x.project.id === p.id)).map((p) => {
    const last = projectLastActivity(state, p.id);
    return { project: p, last, days: daysSince(last || p.created || null, end) };
  }).filter((x) => x.days !== null && x.days >= STALE_DAYS);
  return {
    from: monday, to: keys[6], days, avg, counted: counted.length,
    perfect: counted.filter((d) => d.pct >= 1).length,
    wins, closed, moved, stalled,
  };
}

/**
 * Estado de un día:
 *  - 'future': aún no ha llegado y tiene tareas
 *  - 'none':   aún no ha llegado y no tiene nada
 *  - 'rest':   pasado u hoy sin nada programado (descanso, no fracaso)
 *  - 'done':   pasado u hoy con tareas; pct de 0 a 1
 */
export function dayStats(state, key, today, goalId = null) {
  const items = itemsForDay(state, key, goalId);
  const log = key > today ? (state.logs[key] || {}) : dayLog(state, key, items);
  const total = items.length;
  let sum = 0;
  let complete = 0;
  for (const it of items) {
    const p = progress(it, log[it.id]);
    sum += p;
    if (p >= 1) complete++;
  }
  const pct = total ? sum / total : 0;
  let kind;
  if (key > today) kind = total ? 'future' : 'none';
  else kind = total ? 'done' : 'rest';
  return { key, kind, pct, total, complete, items, log, brk: breakOn(state, key) };
}

/** Intensidad 0–4 a partir del porcentaje (0 = nada cumplido, 4 = día perfecto). */
export function level(pct) {
  if (pct >= 1) return 4;
  if (pct <= 0) return 0;
  const p = Math.round(pct * 100);
  if (p <= 33) return 1;
  if (p <= 66) return 2;
  return 3;
}

/** Solo se puede marcar hoy y ayer: el mapa es honesto sin castigar un olvido. */
export function canEdit(key, today) {
  return key === today || key === addDays(today, -1);
}

export function yearStats(state, year, today, goalId = null) {
  const from = `${year}-01-01`;
  const last = `${year}-12-31`;
  const to = last < today ? last : today;
  const days = from <= to ? range(from, to).map((k) => dayStats(state, k, today, goalId)) : [];
  const counted = days.filter((d) => d.kind === 'done');
  const perfect = counted.filter((d) => d.pct >= 1).length;
  const lit = counted.filter((d) => d.pct > 0).length;
  const avg = counted.length ? counted.reduce((a, d) => a + d.pct, 0) / counted.length : null;
  const byMonth = new Map();
  for (const d of counted) {
    const m = fromKey(d.key).getMonth();
    const acc = byMonth.get(m) || { sum: 0, n: 0 };
    acc.sum += d.pct;
    acc.n++;
    byMonth.set(m, acc);
  }
  let bestMonth = null;
  let bestVal = -1;
  for (const [m, { sum, n }] of byMonth) {
    if (sum / n > bestVal) { bestVal = sum / n; bestMonth = m; }
  }
  return { perfect, lit, avg, bestMonth, counted: counted.length };
}

/** Cuenta de tareas cerradas y el texto amable del resumen del día. */
export function daySummary(stats) {
  if (stats.kind === 'rest' && stats.brk) {
    return { title: 'De vacaciones', hint: stats.brk.to ? `Tus hábitos descansan hasta el ${shortDate(stats.brk.to)}.` : 'Tus hábitos descansan hasta que vuelvas.' };
  }
  if (stats.kind === 'rest') return { title: 'Día de descanso', hint: 'No hay nada programado para hoy. También cuenta.' };
  const left = stats.total - stats.complete;
  const title = `${stats.complete} de ${stats.total} ${stats.total === 1 ? 'tarea' : 'tareas'}`;
  const hint = left === 0
    ? 'Día completo. Tu casilla de hoy ya brilla.'
    : `Te ${left === 1 ? 'queda 1 tarea' : `quedan ${left} tareas`} para cerrar el día.`;
  return { title, hint };
}

/** Exporta todas las marcas a CSV: fecha, tarea, tipo, objetivo, valor, meta, progreso. */
export function toCSV(state) {
  const goals = new Map(state.goals.map((g) => [g.id, g.name]));
  const items = new Map(state.items.map((i) => [i.id, i]));
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [['fecha', 'tarea', 'tipo', 'objetivo', 'valor', 'meta', 'progreso']];
  for (const key of Object.keys(state.logs).sort()) {
    for (const [id, value] of Object.entries(state.logs[key])) {
      const it = items.get(id);
      if (!it) continue;
      rows.push([key, it.name, it.kind === 'habit' ? 'hábito' : 'evento', goals.get(it.goalId) || '',
        value === true ? 1 : value, it.target || 1, progress(it, value).toFixed(2)]);
    }
  }
  for (const key of Object.keys(state.notes || {}).sort()) {
    rows.push([key, state.notes[key], 'nota', '', '', '', '']);
  }
  const projects = new Map((state.projects || []).map((p) => [p.id, p.name]));
  for (const w of [...(state.wins || [])].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([w.date, w.text, 'logro', projects.get(w.projectId) || '', '', '', '']);
  }
  for (const m of [...(state.money || [])].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push([m.date, m.note || m.category, m.kind, m.category, (m.kind === 'gasto' ? -m.amount : m.amount) / 100, '', '']);
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}

// ——— Modos de Hoy según la hora ———
export const DAY_MODES = ['planear', 'hacer', 'cerrar'];
export const MODE_DEFAULTS = { auto: true, planear: '06:00', hacer: '11:00', cerrar: '20:00' };

/** «HH:MM» a minutos desde medianoche; null si no es una hora. */
export function toMin(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Horas de los modos con sus valores por defecto; si no van en orden, vuelven las de siempre. */
export function modeConfig(settings) {
  const c = { ...MODE_DEFAULTS, ...(settings?.dayModes || {}) };
  const [a, b, d] = DAY_MODES.map((m) => toMin(c[m]));
  const auto = c.auto !== false;
  if (a == null || b == null || d == null || !(a < b && b < d)) return { ...MODE_DEFAULTS, auto };
  return { auto, planear: c.planear, hacer: c.hacer, cerrar: c.cerrar };
}

/** El modo que toca a una hora: de madrugada sigue el de cerrar el día. */
export function modeAt(min, cfg) {
  if (min >= toMin(cfg.cerrar) || min < toMin(cfg.planear)) return 'cerrar';
  return min >= toMin(cfg.hacer) ? 'hacer' : 'planear';
}

/**
 * Lo siguiente pendiente: una tarea con hora que toca ya (de 30 min antes a 1 h después),
 * si no el foco del día, si no la primera sin hora, si no la próxima con hora.
 */
export function pickNext(items, log, focusId, nowMin) {
  const pend = items.filter((it) => progress(it, log[it.id]) < 1);
  if (!pend.length) return null;
  const timed = pend.filter((it) => toMin(it.time) != null).sort((x, y) => toMin(x.time) - toMin(y.time));
  const now = timed.find((it) => toMin(it.time) - nowMin <= 30 && nowMin - toMin(it.time) <= 60);
  if (now) return now;
  const focus = pend.find((it) => it.id === focusId);
  if (focus) return focus;
  return pend.find((it) => toMin(it.time) == null) || timed.find((it) => toMin(it.time) > nowMin) || pend[0];
}

/** Lo pendiente después de `next`: primero lo que tiene hora (en orden), luego el resto. */
export function laterItems(items, log, next, n = 3) {
  const pend = items.filter((it) => it !== next && progress(it, log[it.id]) < 1);
  const t = (it) => toMin(it.time) ?? 99999;
  return pend.sort((x, y) => t(x) - t(y)).slice(0, n);
}
