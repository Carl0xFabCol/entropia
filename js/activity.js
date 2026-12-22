// Registro por fuente para el modo Actividad del mapa y los carriles de cada proyecto.
// Sin DOM: series por día, niveles de color y el paso de sesiones de agentes al registro.
import { addDays, toKey } from './dates.js';
import { AUTO_SOURCES, sourceValue, dayStats, progress, projectRepos } from './logic.js';
import { recordActivity } from './store.js';

/** Fuentes que se pintan, en orden, con su paleta (las de logic.PALETTES). */
export const LANES = [
  { id: 'tareas', name: 'Tareas', palette: 'ambar' },
  { id: 'aprender', name: 'Aprender', palette: 'verde' },
  { id: 'github', name: 'GitHub', palette: 'azul' },
  { id: 'claude-code', name: 'Claude Code', palette: 'coral' },
  { id: 'codex', name: 'Codex', palette: 'turquesa' },
];
export const LANE_BY_ID = Object.fromEntries(LANES.map((l) => [l.id, l]));

/**
 * Sesiones de Claude Code y Codex (las del servidor) a registro: sesiones por proyecto y día.
 * Se mezcla con `max`, así el historial no se pierde aunque el servidor devuelva solo las últimas.
 */
export function withSessions(state, sessions = []) {
  const by = {};
  for (const s of sessions) {
    if (!AUTO_SOURCES[s?.tool] || s.tool === 'github' || s.tool === 'aprender') continue;
    const when = s.started || s.updated;
    if (!when) continue;
    const d = toKey(new Date(when));
    const key = s.projectId || '-';
    const row = ((by[s.tool] ||= {})[key] ||= {});
    row[d] = (row[d] || 0) + 1;
  }
  let next = state;
  for (const [tool, data] of Object.entries(by)) next = recordActivity(next, tool, data);
  return next;
}

/** Tareas cumplidas ese día (todas o las de un proyecto). */
export function tasksDone(state, key, today, projectId = null) {
  const st = dayStats(state, key, today);
  if (st.kind !== 'done') return 0;
  return st.items.filter((it) => (!projectId || it.projectId === projectId) && progress(it, st.log[it.id]) >= 1).length;
}

/** Valor de un carril un día. 'todo' suma tareas cumplidas, commits y sesiones. */
export function laneValue(state, lane, key, today, projectId = null) {
  if (key > today) return 0;
  if (lane === 'tareas') return tasksDone(state, key, today, projectId);
  if (lane === 'todo') return LANES.reduce((n, l) => n + laneValue(state, l.id, key, today, projectId), 0);
  return sourceValue(state, lane, key, projectId);
}

/** Valores de los días from..to (incluidos). */
export function series(state, lane, from, to, today, projectId = null) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push({ key: k, v: laneValue(state, lane, k, today, projectId) });
  return out;
}

/**
 * Cortes de color como el calendario de GitHub: los días con algo se reparten en cuatro
 * tramos según sus cuartiles. Devuelve una función valor → nivel 0..4.
 */
export function leveler(values) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nz.length) return () => 0;
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return (v) => (v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
}

/** Resumen de una serie: total, días con algo y racha más larga. */
export function seriesStats(list) {
  let total = 0;
  let active = 0;
  let run = 0;
  let best = 0;
  for (const { v } of list) {
    total += v;
    if (v > 0) { active++; run++; best = Math.max(best, run); } else run = 0;
  }
  return { total, active, streak: best };
}

/** ¿Hay algo de esa fuente para este proyecto (o en general) en el registro? */
export function hasSource(state, lane, projectId = null) {
  if (lane === 'tareas') return true;
  if (lane === 'aprender') return !projectId && Object.keys(state.learn?.days || {}).length > 0;
  const bucket = state.activity?.[lane];
  if (!bucket) return false;
  if (lane !== 'github') return projectId ? !!bucket[projectId] && Object.keys(bucket[projectId]).length > 0 : Object.keys(bucket).length > 0;
  if (!projectId) return Object.keys(bucket).length > 0;
  const repos = projectRepos(state, projectId);
  return Object.keys(bucket).some((r) => repos.has(r.toLowerCase()));
}

/** Repositorios importados que no están enlazados a ningún proyecto. */
export function unlinkedRepos(state, linked) {
  return Object.entries(state.activity?.github || {})
    .filter(([repo]) => !linked.has(repo.toLowerCase()))
    .map(([repo, days]) => ({ repo, commits: Object.values(days).reduce((a, b) => a + b, 0) }))
    .filter((r) => r.commits > 0)
    .sort((a, b) => b.commits - a.commits);
}

/** Texto de una línea del registro del día para una fuente. */
export function registryText(lane, n) {
  const u = AUTO_SOURCES[lane]?.unit || ['vez', 'veces'];
  return `${n} ${n === 1 ? u[0] : u[1]}`;
}
