// Entre el 19 y el 22 de diciembre de 2026 hubo otra versión publicada (por módulos) que guardaba en
// `entropia:v2`. Aquí se recogen esos datos una sola vez y se pasan a la forma de esta versión.
// `entropia:v2` no se toca, y lo que hubiera en `entropia:v1` se guarda en una copia.
const V1 = 'entropia:v1';
const V2 = 'entropia:v2';
export const DONE = 'entropia:v2-recogida';
export const BACKUP = 'entropia:v1-antes-de-recoger-v2';

const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const list = (x) => (Array.isArray(x) ? x : []);

/** Datos de la versión por módulos con la forma de esta. null si no lo son. */
export function fromV2(raw) {
  if (obj(raw).version !== 2) return null;
  const core = obj(raw.core); const m = obj(raw.modules);
  const rutina = obj(m.rutina); const proyectos = obj(m.proyectos); const finanzas = obj(m.finanzas);
  const { modulos, modulosConocidos, ...settings } = { ...obj(core.settings), ...obj(rutina.settings) };
  if (Object.keys(obj(finanzas.cats)).length) settings.moneyCats = finanzas.cats;
  const v1 = {
    version: 1,
    goals: list(core.goals), items: list(rutina.items), logs: obj(rutina.logs), breaks: list(rutina.breaks), notes: obj(obj(m.notas).notes),
    projects: list(proyectos.projects), milestones: list(proyectos.milestones), wins: list(obj(core.log).wins),
    money: list(finanzas.money), assets: list(finanzas.assets), activity: obj(obj(core.log).activity),
    settings,
  };
  // Aquella versión no tenía bienvenida: si hay datos, la persona ya usa la app.
  if (['goals', 'items', 'projects', 'wins', 'money', 'assets'].some((k) => v1[k].length) || Object.keys(v1.notes).length) settings.onboarded = true;
  return v1;
}

/** Recoge los datos si hace falta. Devuelve true si ha traído algo. */
export function bringV2(storage = globalThis.localStorage) {
  try {
    if (storage.getItem(DONE)) return false;
    const txt = storage.getItem(V2);
    if (!txt) return false;
    const v1 = fromV2(JSON.parse(txt));
    if (!v1) return false;
    const old = storage.getItem(V1);
    // Lo que solo existe en esta versión (cursos) no se pierde si ya se había usado.
    try { const learn = JSON.parse(old)?.learn; if (learn) v1.learn = learn; } catch { /* sin datos anteriores */ }
    // Allí la IA no tenía interruptor: si hay claves guardadas, sigue encendida.
    try { if (v1.settings.ai === undefined && JSON.parse(storage.getItem('entropia:ia'))?.keys?.length) v1.settings.ai = true; } catch { /* sin IA */ }
    if (old && !storage.getItem(BACKUP)) storage.setItem(BACKUP, old);
    storage.setItem(V1, JSON.stringify(v1));
    storage.setItem(DONE, new Date().toISOString());
    return true;
  } catch {
    return false; // almacenamiento lleno o datos dañados: se sigue con lo que haya
  }
}
