// Datos de la versión 2: un núcleo común y una parte por módulo.
import { allModules, getModule } from './registry';
import type { Activity, CoreState, Ctx, StateV2, V1State, Win } from './types';
import { DAY_RE } from './dates';

export const KEY_V2 = 'entropia:v2';
export const KEY_V1 = 'entropia:v1';
/** Copia intacta de los datos v1 tomada justo antes de migrar. */
export const KEY_V1_BACKUP = 'entropia:v1-antes-de-v2';

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

export function emptyCore(): CoreState {
  return {
    enabled: allModules().filter((m) => m.defaultOn).map((m) => m.id),
    settings: { onboarded: false },
    goals: [],
    log: { wins: [], activity: {} },
  };
}

export function emptyState(): StateV2 {
  const modules: Record<string, unknown> = {};
  for (const m of allModules()) modules[m.id] = m.empty();
  return { version: 2, core: emptyCore(), modules };
}

function cleanActivity(raw: unknown): Activity {
  const out: Activity = {};
  if (!isObj(raw)) return out;
  for (const [src, bucket] of Object.entries(raw)) {
    if (!isObj(bucket)) continue;
    for (const [k, days] of Object.entries(bucket)) {
      if (!isObj(days)) continue;
      for (const [d, n] of Object.entries(days)) {
        if (DAY_RE.test(d) && Number.isFinite(n) && (n as number) > 0) ((out[src] ||= {})[k] ||= {})[d] = Math.round(n as number);
      }
    }
  }
  return out;
}

const cleanWins = (raw: unknown): Win[] => (Array.isArray(raw) ? raw : [])
  .filter((w) => isObj(w) && typeof w.id === 'string' && DAY_RE.test(w.date) && typeof w.text === 'string')
  .map((w) => ({ projectId: null, source: 'manual', ...w }));

function normalizeCore(raw: unknown): CoreState {
  const base = emptyCore();
  if (!isObj(raw)) return base;
  const known = new Set(allModules().map((m) => m.id));
  return {
    enabled: Array.isArray(raw.enabled) ? raw.enabled.filter((id: unknown) => typeof id === 'string' && known.has(id)) : base.enabled,
    settings: { ...base.settings, ...(isObj(raw.settings) ? raw.settings : {}) },
    goals: (Array.isArray(raw.goals) ? raw.goals : []).filter((g: any) => isObj(g) && typeof g.id === 'string' && typeof g.name === 'string'),
    log: { wins: cleanWins(raw.log?.wins), activity: cleanActivity(raw.log?.activity) },
  };
}

/** Acepta datos guardados o importados de la v2 y los deja con la forma actual. */
export function normalize(raw: unknown): StateV2 {
  if (!isObj(raw) || raw.version !== 2) return emptyState();
  const modules: Record<string, unknown> = {};
  for (const m of allModules()) modules[m.id] = m.normalize(isObj(raw.modules) ? raw.modules[m.id] : undefined);
  return { version: 2, core: normalizeCore(raw.core), modules };
}

/**
 * De la versión 1 a la 2. Recibe los datos v1 ya normalizados por js/store.js.
 * Los ajustes que declara un módulo pasan a él; el resto se queda en el núcleo para no perder nada.
 */
export function fromV1(v1: V1State): StateV2 {
  const owned = new Set(allModules().flatMap((m) => m.settingsKeys || []));
  const settings: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(v1.settings || {})) if (!owned.has(k)) settings[k] = v;
  const modules: Record<string, unknown> = {};
  for (const m of allModules()) modules[m.id] = m.fromV1(v1);
  // Los módulos activos se guardan en los ajustes de la v1 mientras las dos versiones conviven.
  const known = new Set(allModules().map((m) => m.id));
  const saved = Array.isArray(settings[ENABLED_KEY]) ? (settings[ENABLED_KEY] as unknown[]).filter((id): id is string => typeof id === 'string' && known.has(id)) : null;
  delete settings[ENABLED_KEY];
  // Un módulo nuevo que viene activo de serie se enciende una vez, aunque ya hubiera lista guardada.
  const seen = Array.isArray(settings[SEEN_KEY]) ? (settings[SEEN_KEY] as string[]) : ['rutina', 'proyectos', 'finanzas', 'notas'];
  delete settings[SEEN_KEY];
  if (saved) for (const m of allModules()) if (m.defaultOn && !seen.includes(m.id) && !saved.includes(m.id)) saved.push(m.id);
  return {
    version: 2,
    core: {
      enabled: saved || emptyCore().enabled,
      settings: { onboarded: false, ...settings },
      goals: Array.isArray(v1.goals) ? v1.goals : [],
      log: { wins: cleanWins(v1.wins), activity: cleanActivity(v1.activity) },
    },
    modules,
  };
}

/** Clave de los ajustes v1 donde va la lista de módulos activos. */
export const ENABLED_KEY = 'modulos';
/** Módulos que la app ya conocía la última vez que guardó (para encender los nuevos una vez). */
export const SEEN_KEY = 'modulosConocidos';

/**
 * De la versión 2 a la 1: lo inverso de fromV1. Mientras convivan las dos versiones,
 * la nueva guarda así, en `entropia:v1`, y la anterior ve los mismos datos.
 */
export function toV1(state: StateV2): V1State {
  const m = state.modules as Record<string, any>;
  const settings: Record<string, unknown> = { ...state.core.settings };
  for (const def of allModules()) {
    const part = m[def.id];
    if (def.id === 'finanzas' && part?.cats && Object.keys(part.cats).length) settings.moneyCats = part.cats;
    if (def.id === 'rutina') Object.assign(settings, part?.settings || {});
  }
  settings[ENABLED_KEY] = state.core.enabled;
  settings[SEEN_KEY] = allModules().map((d) => d.id);
  return {
    version: 1,
    goals: state.core.goals,
    items: m.rutina?.items || [],
    logs: m.rutina?.logs || {},
    breaks: m.rutina?.breaks || [],
    notes: m.notas?.notes || {},
    projects: m.proyectos?.projects || [],
    milestones: m.proyectos?.milestones || [],
    wins: state.core.log.wins,
    money: m.finanzas?.money || [],
    assets: m.finanzas?.assets || [],
    activity: state.core.log.activity,
    settings,
  };
}

export function makeCtx(state: StateV2): Ctx {
  return { state, core: state.core, get: <T,>(id: string) => state.modules[id] as T | undefined };
}

export const isEnabled = (state: StateV2, id: string) => state.core.enabled.includes(id) && !!getModule(id);

export function setEnabled(state: StateV2, id: string, on: boolean): StateV2 {
  if (!getModule(id)) return state;
  const rest = state.core.enabled.filter((x) => x !== id);
  return { ...state, core: { ...state.core, enabled: on ? [...rest, id] : rest } };
}

/** Cambia la parte de un módulo sin tocar lo demás. */
export function updateModule<S>(state: StateV2, id: string, fn: (s: S) => S): StateV2 {
  return { ...state, modules: { ...state.modules, [id]: fn(state.modules[id] as S) } };
}

export function uid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
