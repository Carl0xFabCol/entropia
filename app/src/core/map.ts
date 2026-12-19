// El mapa: cada módulo activo aporta lo programado y lo cumplido de cada día; el núcleo lo suma.
import { getModule } from './registry';
import { isEnabled } from './state';
import type { Ctx, DayLayer } from './types';
import type { DayKey } from './dates';

export type DayKind = 'future' | 'none' | 'rest' | 'done';

export interface DayCell extends DayLayer { key: DayKey; kind: DayKind; pct: number; level: 0 | 1 | 2 | 3 | 4 }

/** Intensidad 0–4 (0 = nada cumplido, 4 = día perfecto). Igual que en la v1. */
export function level(pct: number): 0 | 1 | 2 | 3 | 4 {
  if (pct >= 1) return 4;
  if (pct <= 0) return 0;
  const p = Math.round(pct * 100);
  if (p <= 33) return 1;
  if (p <= 66) return 2;
  return 3;
}

const ZERO: DayLayer = { scheduled: 0, progress: 0, complete: 0, count: 0 };

/** Un día del mapa: de todos los módulos activos, o solo de `only` para su capa propia. */
export function dayCell(ctx: Ctx, key: DayKey, today: DayKey, only: string | null = null): DayCell {
  const acc = { ...ZERO };
  const ids = only ? [only] : ctx.core.enabled;
  for (const id of ids) {
    const m = getModule(id);
    if (!m?.dayLayer || !isEnabled(ctx.state, id)) continue;
    const l = m.dayLayer(ctx, key, today);
    acc.scheduled += l.scheduled;
    acc.progress += l.progress;
    acc.complete += l.complete;
    acc.count += l.count;
  }
  const pct = acc.scheduled ? acc.progress / acc.scheduled : 0;
  const kind: DayKind = key > today ? (acc.scheduled ? 'future' : 'none') : (acc.scheduled ? 'done' : 'rest');
  return { ...acc, key, kind, pct, level: level(pct) };
}
