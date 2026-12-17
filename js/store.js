// Datos guardados en el dispositivo (localStorage). Sin cuenta ni servidor.
import { todayKey, addDays } from './dates.js';

const KEY = 'entropia:v1';

export function emptyState() {
  return {
    version: 1,
    goals: [],
    items: [],
    logs: {},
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
    items: Array.isArray(raw.items) ? raw.items.map((it) => ({ pauses: [], end: null, target: null, unit: '', goalId: null, ...it })) : [],
    logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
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
  };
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
  if ((item.kind === 'habit' && hasHistory) || pastEvent) {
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

export function togglePause(state, itemId, today = todayKey()) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return state;
  const pauses = [...(item.pauses || [])];
  const open = pauses.findIndex((p) => !p.to);
  if (open >= 0) {
    // Reanudar: la pausa termina ayer; si empezó hoy, se anula.
    if (pauses[open].from >= today) pauses.splice(open, 1);
    else pauses[open] = { ...pauses[open], to: dayBefore(today) };
  } else {
    pauses.push({ from: today, to: null });
  }
  return upsertItem(state, { ...item, pauses });
}

export function isPausedNow(item) {
  return (item.pauses || []).some((p) => !p.to);
}
