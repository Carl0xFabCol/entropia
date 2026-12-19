// Almacén de la v2: un estado inmutable, avisos a quien escucha, deshacer y guardado.
import { fromV1, normalize, emptyState, KEY_V1, KEY_V1_BACKUP, KEY_V2 } from './state';
import type { StateV2, V1State } from './types';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
type Listener = (s: StateV2) => void;

export const UNDO_MAX = 30;

export interface LoadResult { state: StateV2; migrated: boolean }

/**
 * Carga la v2; si no hay y sí hay v1, la migra. Con `persist`, guarda la v2 y una copia
 * intacta de la v1 antes de nada; los datos v1 no se tocan, así la app actual sigue igual.
 */
export function loadOrMigrate(storage: Storage, normalizeV1: (raw: unknown) => V1State, persist = false): LoadResult {
  const read = (k: string) => { try { return storage.getItem(k); } catch { return null; } };
  const v2 = read(KEY_V2);
  if (v2) {
    try { return { state: normalize(JSON.parse(v2)), migrated: false }; } catch { /* dañado: se intenta la v1 */ }
  }
  const v1 = read(KEY_V1);
  if (!v1) return { state: emptyState(), migrated: false };
  let parsed: unknown;
  try { parsed = JSON.parse(v1); } catch { return { state: emptyState(), migrated: false }; }
  const state = fromV1(normalizeV1(parsed));
  if (persist) {
    try {
      if (!read(KEY_V1_BACKUP)) storage.setItem(KEY_V1_BACKUP, v1);
      storage.setItem(KEY_V2, JSON.stringify(state));
    } catch { /* almacenamiento lleno o bloqueado: se sigue en memoria */ }
  }
  return { state, migrated: true };
}

export class Store {
  private past: StateV2[] = [];
  private listeners = new Set<Listener>();

  constructor(private current: StateV2, private storage: Storage | null = null) {}

  get state(): StateV2 { return this.current; }
  get canUndo(): boolean { return this.past.length > 0; }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  /** Aplica un cambio. Devuelve false si no cambió nada. */
  update(fn: (s: StateV2) => StateV2): boolean {
    const next = fn(this.current);
    if (next === this.current) return false;
    this.past.push(this.current);
    if (this.past.length > UNDO_MAX) this.past.shift();
    this.set(next);
    return true;
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (!prev) return false;
    this.set(prev);
    return true;
  }

  private set(s: StateV2): void {
    this.current = s;
    if (this.storage) {
      try { this.storage.setItem(KEY_V2, JSON.stringify(s)); } catch { /* sigue en memoria */ }
    }
    for (const fn of this.listeners) fn(s);
  }
}
