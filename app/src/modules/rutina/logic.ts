// Reglas de Rutina (antes js/logic.js): qué toca cada día y cuánto se cumplió. Mismo resultado que la v1.
import { addDays, weekday, type DayKey } from '../../core/dates';
import type { Ctx } from '../../core/types';
import type { ProyectosState } from '../proyectos/logic';
import { projectRepos } from '../proyectos/logic';

export interface Pause { from: DayKey; to: DayKey | null }
export interface Item {
  id: string;
  kind: 'habit' | 'event';
  name: string;
  goalId: string | null;
  projectId: string | null;
  days?: number[];
  schedule?: { from: DayKey; days: number[] }[];
  start?: DayKey;
  end?: DayKey | null;
  date?: DayKey;
  pauses: Pause[];
  target: number | null;
  unit: string;
  time: string | null;
  auto?: string | null;
  [k: string]: unknown;
}
export interface Break { id: string; from: DayKey; to: DayKey | null }
export interface RutinaState {
  items: Item[];
  logs: Record<DayKey, Record<string, number | boolean>>;
  breaks: Break[];
  settings: Record<string, unknown>;
}

export const AUTO_SOURCES: Record<string, { name: string }> = {
  github: { name: 'GitHub' },
  'claude-code': { name: 'Claude Code' },
  codex: { name: 'Codex' },
};

export const breakOn = (s: RutinaState, key: DayKey) => s.breaks.find((b) => key >= b.from && (!b.to || key <= b.to)) || null;
export const isPaused = (it: Item, key: DayKey) => (it.pauses || []).some((p) => key >= p.from && (!p.to || key <= p.to));

export function daysOn(it: Item, key: DayKey): number[] {
  const sched = it.schedule;
  if (!sched || !sched.length) return it.days || [];
  let days = sched[0].days;
  for (const s of sched) if (s.from <= key) days = s.days;
  return days;
}

export function isScheduled(it: Item, key: DayKey): boolean {
  if (it.kind === 'event') return it.date === key;
  if (!it.start || key < it.start) return false;
  if (it.end && key > it.end) return false;
  if (!daysOn(it, key).includes(weekday(key))) return false;
  return !isPaused(it, key);
}

/** Aporte de una tarea al día, de 0 a 1. */
export function progress(it: Item, value: number | boolean | null | undefined): number {
  if (!value) return 0;
  if (it.target) return Math.min(Number(value) / it.target, 1);
  return 1;
}

/** Cuánto hubo de una fuente externa en un día; con proyecto, solo lo suyo. */
export function sourceValue(ctx: Ctx, source: string, key: DayKey, projectId: string | null = null): number {
  const bucket = ctx.core.log.activity[source];
  if (!bucket) return 0;
  let n = 0;
  if (source === 'github') {
    const repos = projectId ? projectRepos(ctx.get<ProyectosState>('proyectos'), projectId) : null;
    for (const [repo, days] of Object.entries(bucket)) {
      if (repos && !repos.has(repo.toLowerCase())) continue;
      n += days?.[key] || 0;
    }
    return n;
  }
  if (projectId) return bucket[projectId]?.[key] || 0;
  for (const days of Object.values(bucket)) n += days?.[key] || 0;
  return n;
}

/** Registro del día con las tareas que se cumplen solas ya calculadas. */
export function dayLog(ctx: Ctx, s: RutinaState, key: DayKey, items = s.items): Record<string, number | boolean> {
  const base = s.logs[key] || {};
  let log = base;
  for (const it of items) {
    if (!it.auto || !AUTO_SOURCES[it.auto]) continue;
    if (log === base) log = { ...base };
    const v = sourceValue(ctx, it.auto, key, it.projectId || null);
    if (v) log[it.id] = v; else delete log[it.id];
  }
  return log;
}

export const VIDA = '@vida';
export const PROYECTOS = '@proyectos';
export function matchesFilter(it: Item, filter: string | null): boolean {
  if (filter === null || filter === undefined) return true;
  if (filter === VIDA) return !it.projectId;
  if (filter === PROYECTOS) return !!it.projectId;
  return it.goalId === filter;
}

export function itemsForDay(s: RutinaState, key: DayKey, filter: string | null = null): Item[] {
  const onBreak = !!breakOn(s, key);
  return s.items.filter((it) => matchesFilter(it, filter) && !(onBreak && it.kind === 'habit') && isScheduled(it, key));
}

/** Lo programado y lo cumplido de un día, como en dayStats de la v1. */
export function dayTotals(ctx: Ctx, s: RutinaState, key: DayKey, today: DayKey, filter: string | null = null) {
  const items = itemsForDay(s, key, filter);
  const log = key > today ? (s.logs[key] || {}) : dayLog(ctx, s, key, items);
  let sum = 0;
  let complete = 0;
  for (const it of items) {
    const p = progress(it, log[it.id]);
    sum += p;
    if (p >= 1) complete++;
  }
  return { items, log, total: items.length, sum, complete };
}

/** Solo se puede marcar hoy y ayer: el mapa es honesto sin castigar un olvido. */
export const canEdit = (key: DayKey, today: DayKey) => key === today || key === addDays(today, -1);

/** Apunta el valor de una tarea en un día; vacío lo borra. Igual que setLog de la v1. */
export function setLog(s: RutinaState, key: DayKey, itemId: string, value: number | boolean | null): RutinaState {
  const day: Record<string, any> = { ...(s.logs[key] || {}) };
  if (!value) delete day[itemId];
  else day[itemId] = value;
  const logs = { ...s.logs };
  if (Object.keys(day).length) logs[key] = day;
  else delete logs[key];
  return { ...s, logs };
}
