// Reglas de Entropía, sin DOM: qué toca cada día, cuánto se cumplió y de qué color se pinta.
import { addDays, fromKey, weekday, range, shortDate } from './dates.js';

/** Paletas de cinco pasos: [nada, bajo, medio, alto, perfecto]. La vista general usa siempre ámbar. */
export const PALETTES = {
  ambar: { name: 'Ámbar', steps: ['#2E2B28', '#5C3B10', '#94601A', '#D08A22', '#FFC24A'] },
  azul: { name: 'Azul', steps: ['#2E2B28', '#173A5C', '#215A8F', '#3384C9', '#7CC4FF'] },
  violeta: { name: 'Violeta', steps: ['#2E2B28', '#3E2563', '#5E3A93', '#8657CC', '#C9A2FF'] },
  rosa: { name: 'Rosa', steps: ['#2E2B28', '#5A1F3A', '#8C2F5A', '#C9487F', '#FF8FB8'] },
  turquesa: { name: 'Turquesa', steps: ['#2E2B28', '#0F4446', '#17696B', '#22A3A0', '#6FE3DA'] },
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

export function itemsForDay(state, key, goalId = null) {
  const onBreak = !!breakOn(state, key);
  return state.items.filter((it) => (goalId === null || it.goalId === goalId)
    && !(onBreak && it.kind === 'habit') && isScheduled(it, key));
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
  const log = state.logs[key] || {};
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
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}
