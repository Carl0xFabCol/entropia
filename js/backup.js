// Copia de seguridad: un archivo que lleva todos los datos de un dispositivo a otro.
// Sin cuenta ni servidor: el archivo ES la cuenta. Restaurar reemplaza todo el estado,
// así que en el otro dispositivo la app sigue exactamente donde estaba.
import { normalize } from './store.js';
import { hasLearn, learnOf } from './learn/engine.js';

export const FORMAT = 1;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Envuelve el estado con una cabecera que identifica el archivo como copia de Entropía. */
export function makeBackup(state, now = new Date()) {
  return { app: 'entropia', format: FORMAT, exportedAt: now.toISOString(), data: state };
}

export function backupFileName(todayKey) {
  return `entropia-copia-${todayKey}.json`;
}

/** Cuenta lo que hay en un estado, para enseñarlo antes de restaurar. */
export function summarize(state) {
  const days = Object.keys(state.logs).filter((k) => Object.keys(state.logs[k] || {}).length).sort();
  return {
    goals: state.goals.length,
    habits: state.items.filter((i) => i.kind === 'habit' && !i.archived).length,
    events: state.items.filter((i) => i.kind === 'event').length,
    days: days.length,
    notes: Object.keys(state.notes || {}).length,
    concepts: Object.keys(learnOf(state).done).length,
    from: days[0] || null,
    to: days[days.length - 1] || null,
  };
}

export const isEmpty = (s) => !s.goals.length && !s.items.length && !Object.keys(s.logs).length && !hasLearn(s);

/**
 * Lee el texto de un archivo de copia. Acepta el formato con cabecera y también el JSON
 * plano de la versión 0.1 (el estado tal cual). Limpia lo que no encaje en vez de fallar,
 * pero rechaza archivos que no son de Entropía.
 * Devuelve { ok: true, state, exportedAt } o { ok: false, error }.
 */
export function readBackup(text) {
  let raw;
  try { raw = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { return fail('Ese archivo no es una copia de Entropía (no se puede leer).'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('Ese archivo no es una copia de Entropía.');

  let data = raw;
  let exportedAt = null;
  if (raw.app !== undefined || raw.data !== undefined) {
    if (raw.app !== 'entropia' || !raw.data || typeof raw.data !== 'object') return fail('Ese archivo no es una copia de Entropía.');
    if (Number(raw.format) > FORMAT) return fail('Esta copia viene de una versión más nueva de Entropía. Actualiza la app y vuelve a intentarlo.');
    data = raw.data;
    exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt : null;
  } else if (!Array.isArray(raw.items) && !Array.isArray(raw.goals)) {
    return fail('Ese archivo no es una copia de Entropía.');
  }

  const n = normalize(data);
  const goals = n.goals.filter((g) => g && typeof g.id === 'string');
  const goalIds = new Set(goals.map((g) => g.id));
  const items = n.items
    .filter((i) => i && typeof i.id === 'string' && (i.kind === 'habit' || i.kind === 'event'))
    .map((i) => (i.goalId && !goalIds.has(i.goalId) ? { ...i, goalId: null } : i));
  const itemIds = new Set(items.map((i) => i.id));
  const logs = {};
  for (const [day, marks] of Object.entries(n.logs)) {
    if (!DAY.test(day) || !marks || typeof marks !== 'object') continue;
    const kept = {};
    for (const [id, v] of Object.entries(marks)) {
      if (itemIds.has(id) && (v === true || (typeof v === 'number' && v > 0))) kept[id] = v;
    }
    if (Object.keys(kept).length) logs[day] = kept;
  }
  const state = { ...n, goals, items, logs, settings: { ...n.settings, onboarded: true } };
  if (isEmpty(state)) return fail('Esa copia está vacía: no tiene cursos, objetivos, hábitos ni días marcados.');
  return { ok: true, state, exportedAt };
}

const fail = (error) => ({ ok: false, error });
