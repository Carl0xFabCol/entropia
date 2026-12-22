// Datos guardados en el dispositivo (localStorage): lo aprendido y los ajustes.
import { emptyLearn, normalizeLearn } from './learn/engine.js';

const PREFIX = 'entropia:';
export const KEY = `${PREFIX}aprender`;
// Hasta la versión 1.0 lo aprendido iba junto a hábitos, proyectos y finanzas. Se lee de ahí la
// primera vez; esa clave no se modifica.
const OLD_KEY = `${PREFIX}v1`;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const emptyState = () => ({ version: 2, learn: emptyLearn(), settings: { theme: 'dark', reminder: null } });

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Deja los datos con la forma actual. De una versión anterior solo se queda con lo aprendido, el tema y el recordatorio. */
export function normalize(raw) {
  if (!raw || typeof raw !== 'object') return emptyState();
  const s = raw.settings || {};
  return {
    version: 2,
    learn: normalizeLearn(raw.learn),
    settings: { theme: s.theme === 'light' ? 'light' : 'dark', reminder: TIME.test(s.reminder || '') ? s.reminder : null },
  };
}

export function load(storage = globalThis.localStorage) {
  for (const k of [KEY, OLD_KEY]) {
    try {
      const txt = storage.getItem(k);
      if (txt) return normalize(JSON.parse(txt));
    } catch { /* dañado o sin acceso: se prueba el siguiente */ }
  }
  return emptyState();
}

export function save(state, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

/** Borra todo lo que Entropía ha guardado en este dispositivo, también lo de versiones anteriores. */
export function clearAll(storage = globalThis.localStorage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    keys.filter((k) => k?.startsWith(PREFIX)).forEach((k) => storage.removeItem(k));
  } catch { /* sin acceso */ }
}
