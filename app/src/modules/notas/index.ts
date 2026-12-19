import type { ModuleDef } from '../../core/types';
import { NotasWidget } from './Widget';
import { NotasScreen } from './Screen';
import { DAY_RE } from '../../core/dates';

export const NOTE_MAX = 280;
export interface NotasState { notes: Record<string, string> }

function clean(raw: any): NotasState {
  const notes: Record<string, string> = {};
  const src = raw && typeof raw === 'object' ? raw.notes : null;
  if (src && typeof src === 'object') {
    for (const [k, v] of Object.entries(src)) {
      if (DAY_RE.test(k) && typeof v === 'string' && v.trim()) notes[k] = v.trim().slice(0, NOTE_MAX);
    }
  }
  return { notes };
}

export const notas: ModuleDef<NotasState> = {
  id: 'notas',
  name: 'Notas',
  description: 'Nota del día, resumen de la semana y Obsidian.',
  icon: 'M6 3h9l4 4v14H6zM9 12h6M9 16h6',
  defaultOn: true,
  empty: () => clean({}),
  normalize: clean,
  fromV1: (v1) => clean({ notes: v1.notes }),
  dayLayer(ctx, key) {
    return { scheduled: 0, progress: 0, complete: 0, count: ctx.get<NotasState>('notas')!.notes[key] ? 1 : 0 };
  },
  Widget: NotasWidget,
  Screen: NotasScreen,
  tools: ['escribir_nota'],
};

/** Nota del día: una línea para recordar qué pasó. Vacía la borra. Igual que en la v1. */
export function setNote(s: NotasState, key: string, text: string): NotasState {
  const notes = { ...s.notes };
  const t = String(text || '').trim().slice(0, NOTE_MAX);
  if (t) notes[key] = t; else delete notes[key];
  return { notes };
}
