// Datos guardados en el dispositivo (localStorage). Sin cuenta ni servidor.
import { todayKey, addDays } from './dates.js';
import { emptyLearn, normalizeLearn } from './learn/engine.js';

const KEY = 'entropia:v1';

export function emptyState() {
  return {
    version: 1,
    goals: [],
    items: [],
    logs: {},
    breaks: [],
    notes: {},
    projects: [],
    milestones: [],
    wins: [],
    money: [],
    assets: [],
    activity: {},
    learn: emptyLearn(),
    settings: { onboarded: false, reminder: null, closeReminder: null },
  };
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Acepta datos de una versión o importación y los deja con la forma actual. */
export function normalize(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    items: Array.isArray(raw.items) ? raw.items.map((it) => ({ pauses: [], end: null, target: null, unit: '', goalId: null, projectId: null, time: null, ...it })) : [],
    logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
    notes: cleanNotes(raw.notes),
    breaks: Array.isArray(raw.breaks) ? raw.breaks.filter((b) => b && typeof b.from === 'string') : [],
    projects: list(raw.projects, (p) => typeof p.name === 'string').map((p) => ({ goalId: null, links: {}, archived: false, ...p })),
    milestones: list(raw.milestones, (m) => typeof m.name === 'string' && typeof m.projectId === 'string').map((m) => ({ date: null, done: null, ...m })),
    wins: list(raw.wins, (w) => DAY.test(w.date) && typeof w.text === 'string').map((w) => ({ projectId: null, source: 'manual', ...w })),
    money: list(raw.money, (m) => DAY.test(m.date) && (m.kind === 'gasto' || m.kind === 'ingreso') && Number.isInteger(m.amount) && m.amount > 0)
      .map((m) => ({ category: 'Otros', note: '', projectId: null, via: 'manual', ...m })),
    assets: list(raw.assets, (a) => typeof a.name === 'string' && Number.isInteger(a.value) && a.value >= 0)
      .map((a) => ({ kind: 'activo', category: 'Otros', updated: null, ...a })),
    activity: cleanActivity(raw.activity),
    learn: normalizeLearn(raw.learn),
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
}

/** Registro por fuente: { fuente: { clave: { día: número > 0 } } }. Lo que no encaja se descarta. */
function cleanActivity(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [src, bucket] of Object.entries(raw)) {
    if (!bucket || typeof bucket !== 'object') continue;
    for (const [k, days] of Object.entries(bucket)) {
      if (!days || typeof days !== 'object') continue;
      for (const [d, n] of Object.entries(days)) {
        if (DAY.test(d) && Number.isFinite(n) && n > 0) ((out[src] ||= {})[k] ||= {})[d] = Math.round(n);
      }
    }
  }
  return out;
}

/**
 * Mete en el registro los números de una fuente: `data` = { clave: { día: n } }.
 * `max` (por defecto) se queda con el mayor de lo que había y lo nuevo, para que una
 * consulta parcial no borre historia; `set` sustituye los días que trae.
 */
export function recordActivity(state, source, data, mode = 'max') {
  const cur = state.activity?.[source] || {};
  const next = { ...cur };
  let changed = false;
  for (const [k, days] of Object.entries(data || {})) {
    const row = { ...(next[k] || {}) };
    for (const [d, n0] of Object.entries(days || {})) {
      const n = Math.round(Number(n0) || 0);
      if (!DAY.test(d)) continue;
      const v = mode === 'set' ? n : Math.max(row[d] || 0, n);
      if ((row[d] || 0) === v) continue;
      if (v > 0) row[d] = v; else delete row[d];
      changed = true;
    }
    next[k] = row;
  }
  return changed ? { ...state, activity: { ...(state.activity || {}), [source]: next } } : state;
}

const list = (raw, ok) => (Array.isArray(raw) ? raw.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && ok(x)) : []);

export const NOTE_MAX = 280;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function cleanNotes(raw) {
  const notes = {};
  if (!raw || typeof raw !== 'object') return notes;
  for (const [k, v] of Object.entries(raw)) {
    if (DAY.test(k) && typeof v === 'string' && v.trim()) notes[k] = v.trim().slice(0, NOTE_MAX);
  }
  return notes;
}

/** Nota del día: una línea para recordar qué pasó. Vacía la borra. */
export function setNote(state, key, text) {
  const notes = { ...(state.notes || {}) };
  const t = String(text || '').trim().slice(0, NOTE_MAX);
  if (t) notes[key] = t;
  else delete notes[key];
  return { ...state, notes };
}

export function load(storage = globalThis.localStorage) {
  try {
    const txt = storage.getItem(KEY);
    return txt ? normalize(JSON.parse(txt)) : emptyState();
  } catch {
    return emptyState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // almacenamiento bloqueado o lleno: la sesión sigue en memoria
  }
}

export function clear(storage = globalThis.localStorage) {
  try { storage.removeItem(KEY); } catch { /* nada que borrar */ }
}

// ——— Cambios sobre el estado. Devuelven un estado nuevo; no mutan. ———

export function setLog(state, key, itemId, value) {
  const day = { ...(state.logs[key] || {}) };
  if (!value) delete day[itemId];
  else day[itemId] = value;
  const logs = { ...state.logs };
  if (Object.keys(day).length) logs[key] = day;
  else delete logs[key];
  return { ...state, logs };
}

export function upsertGoal(state, goal) {
  const exists = state.goals.some((g) => g.id === goal.id);
  return { ...state, goals: exists ? state.goals.map((g) => (g.id === goal.id ? goal : g)) : [...state.goals, goal] };
}

export function deleteGoal(state, goalId) {
  return {
    ...state,
    goals: state.goals.filter((g) => g.id !== goalId),
    items: state.items.map((it) => (it.goalId === goalId ? { ...it, goalId: null } : it)),
    projects: (state.projects || []).map((p) => (p.goalId === goalId ? { ...p, goalId: null } : p)),
  };
}

// ——— Proyectos, hitos, logros y dinero ———

const upsert = (arr, x) => (arr.some((y) => y.id === x.id) ? arr.map((y) => (y.id === x.id ? x : y)) : [...arr, x]);

export function upsertProject(state, project) {
  const p = { links: {}, archived: false, goalId: null, ...project };
  // Las tareas del proyecto siguen al objetivo del proyecto.
  const items = state.items.map((it) => (it.projectId === p.id ? { ...it, goalId: p.goalId } : it));
  return { ...state, items, projects: upsert(state.projects || [], p) };
}

/** Borra un proyecto: sus hitos se van; tareas, logros y movimientos se quedan sin proyecto. */
export function deleteProject(state, id) {
  const unlink = (x) => (x.projectId === id ? { ...x, projectId: null } : x);
  return {
    ...state,
    projects: (state.projects || []).filter((p) => p.id !== id),
    milestones: (state.milestones || []).filter((m) => m.projectId !== id),
    items: state.items.map(unlink),
    wins: (state.wins || []).map(unlink),
    money: (state.money || []).map(unlink),
  };
}

export function upsertMilestone(state, m) {
  return { ...state, milestones: upsert(state.milestones || [], { date: null, done: null, ...m }) };
}

/** Cierra un hito con la fecha de hoy, o lo vuelve a abrir. */
export function toggleMilestone(state, id, today = todayKey()) {
  return { ...state, milestones: (state.milestones || []).map((m) => (m.id === id ? { ...m, done: m.done ? null : today } : m)) };
}

export function deleteMilestone(state, id) {
  return { ...state, milestones: (state.milestones || []).filter((m) => m.id !== id) };
}

export const WIN_MAX = 140;
export const WIN_SOURCES = { manual: 'A mano', ia: 'Agente de Entropía', 'claude-code': 'Claude Code', chatgpt: 'ChatGPT', github: 'GitHub', mcp: 'Agente externo' };

/** Un logro: algo que ya pasó, programado o no. No cambia el color del día. */
export function addWin(state, { date, text, projectId = null, source = 'manual', ref = null, url = null }) {
  const t = String(text || '').trim().slice(0, WIN_MAX);
  if (!t || !DAY.test(date || '')) return state;
  // Con `ref` (p. ej. un commit o un PR) el logro no se duplica: se actualiza el que ya había.
  const old = ref ? (state.wins || []).find((w) => w.ref === ref) : null;
  if (old) {
    if (old.text === t && old.date === date && (old.projectId || null) === (projectId || null)) return state;
    return { ...state, wins: state.wins.map((w) => (w === old ? { ...w, text: t, date, projectId: projectId || null, ...(url ? { url } : {}) } : w)) };
  }
  const win = { id: uid(), date, text: t, projectId: projectId || null, source: WIN_SOURCES[source] ? source : 'manual', at: new Date().toISOString() };
  if (ref) win.ref = String(ref).slice(0, 200);
  if (url && /^https:\/\//.test(url)) win.url = String(url).slice(0, 500);
  return { ...state, wins: [...(state.wins || []), win] };
}

export function deleteWin(state, id) {
  return { ...state, wins: (state.wins || []).filter((w) => w.id !== id) };
}

/** Gasto o ingreso. amount en céntimos, siempre positivo. */
export function upsertMoney(state, m) {
  return { ...state, money: upsert(state.money || [], { category: 'Otros', note: '', projectId: null, via: 'manual', ...m }) };
}

/** Un activo (cuenta, inversión, casa…) o una deuda, con su valor actual en céntimos. */
export function upsertAsset(state, a) {
  return { ...state, assets: upsert(state.assets || [], { kind: 'activo', category: 'Otros', ...a }) };
}

export function deleteAsset(state, id) {
  return { ...state, assets: (state.assets || []).filter((a) => a.id !== id) };
}

export function deleteMoney(state, id) {
  return { ...state, money: (state.money || []).filter((m) => m.id !== id) };
}

export function upsertItem(state, item) {
  const exists = state.items.some((i) => i.id === item.id);
  return { ...state, items: exists ? state.items.map((i) => (i.id === item.id ? item : i)) : [...state.items, item] };
}

/**
 * Un hábito con historial se archiva (deja de programarse desde hoy) para no borrar
 * días ya pintados. Si no tiene marcas, o es un evento futuro, se elimina del todo.
 */
export function removeItem(state, itemId, today = todayKey()) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return state;
  const hasHistory = Object.entries(state.logs).some(([k, day]) => k < today && day[itemId]);
  const pastEvent = item.kind === 'event' && item.date < today;
  // Una tarea que se cumple sola tiene historial aunque nadie la marcara.
  const autoHistory = !!item.auto && item.kind === 'habit' && (item.start || today) < today;
  if ((item.kind === 'habit' && (hasHistory || autoHistory)) || pastEvent) {
    const archived = item.kind === 'habit' ? { ...item, end: dayBefore(today), archived: true } : { ...item, archived: true };
    let next = upsertItem(state, archived);
    if (item.kind === 'habit') next = setLog(next, today, itemId, null);
    return next;
  }
  const logs = {};
  for (const [k, day] of Object.entries(state.logs)) {
    const { [itemId]: _drop, ...rest } = day;
    if (Object.keys(rest).length) logs[k] = rest;
  }
  return { ...state, items: state.items.filter((i) => i.id !== itemId), logs };
}

const dayBefore = (key) => addDays(key, -1);

const covers = (p, key) => key >= p.from && (!p.to || key <= p.to);

/**
 * Pausa o reanuda un hábito. `until` (opcional) es el último día de pausa: al pasar,
 * el hábito vuelve solo. Reanudar cierra la pausa ayer; si empezó hoy, se anula.
 */
export function togglePause(state, itemId, today = todayKey(), until = null) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return state;
  const pauses = [...(item.pauses || [])];
  const cur = pauses.findIndex((p) => covers(p, today));
  if (cur >= 0) {
    if (pauses[cur].from >= today) pauses.splice(cur, 1);
    else pauses[cur] = { ...pauses[cur], to: dayBefore(today) };
  } else {
    pauses.push({ from: today, to: until && until >= today ? until : null });
  }
  return upsertItem(state, { ...item, pauses });
}

export function isPausedNow(item, today = todayKey()) {
  return (item.pauses || []).some((p) => covers(p, today));
}

/** Fin de la pausa actual de un hábito (null si no tiene fecha o no está en pausa). */
export function pauseEnd(item, today = todayKey()) {
  return (item.pauses || []).find((p) => covers(p, today))?.to || null;
}

// ——— Vacaciones: pausan todos los hábitos a la vez ———

/** Vacaciones en curso o la próxima programada. */
export function currentBreak(state, today = todayKey()) {
  return (state.breaks || [])
    .filter((b) => !b.to || b.to >= today)
    .sort((a, b) => (a.from < b.from ? -1 : 1))[0] || null;
}

/**
 * Programa vacaciones de `from` a `to` (incluido; null = sin fecha de vuelta).
 * Pueden empezar ayer como pronto, para no reescribir días ya cerrados.
 * Devuelve { state } o { error }.
 */
export function startBreak(state, from, to = null, today = todayKey()) {
  if (!from || from < dayBefore(today)) return { error: 'Las vacaciones pueden empezar ayer como pronto.' };
  if (to && to < from) return { error: 'La vuelta no puede ser antes de la salida.' };
  const end = to || '9999-12-31';
  const clash = (state.breaks || []).some((b) => b.from <= end && (!b.to || b.to >= from));
  if (clash) return { error: 'Ya tienes vacaciones en esas fechas.' };
  const breaks = [...(state.breaks || []), { id: uid(), from, to: to || null }];
  return { state: { ...state, breaks } };
}

/** Termina las vacaciones hoy (vuelves hoy) o las anula si aún no han empezado. */
export function endBreak(state, id, today = todayKey()) {
  const breaks = (state.breaks || []).flatMap((b) => {
    if (b.id !== id) return [b];
    if (b.from >= today) return [];
    return [{ ...b, to: dayBefore(today) }];
  });
  return { ...state, breaks };
}
