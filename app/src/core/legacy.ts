// Puente con las reglas de la versión anterior (js/store.js, js/logic.js), que trabajan sobre
// datos con forma v1. Mientras convivan, la nueva reutiliza esas reglas para no duplicarlas:
// toV1(estado) → regla de la v1 → fromV1. Así el resultado es idéntico en las dos versiones.
import { normalize as normalizeV1 } from '../../../js/store.js';
import { fromV1, toV1 } from './state';
import type { Store } from './store';
import type { StateV2 } from './types';

export function v2from(v1: any, prev: StateV2): StateV2 {
  const next = fromV1(normalizeV1(v1));
  return { ...next, core: { ...next.core, enabled: prev.core.enabled } };
}

/** Aplica una regla de la v1 al estado. Devuelve true si algo cambió (y se puede deshacer). */
export function viaV1(store: Store, fn: (v1: any) => any): boolean {
  return store.update((s) => {
    const before = toV1(s);
    const after = fn(before);
    return after === before || !after ? s : v2from(after, s);
  });
}
