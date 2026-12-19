import type { ModuleDef } from '../../core/types';
import { RutinaWidget } from './Widget';
import { dayTotals, type RutinaState, type Item } from './logic';

const SETTINGS = ['dayModes', 'focus', 'reminder', 'closeReminder'];
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

function clean(raw: any): RutinaState {
  const r = isObj(raw) ? raw : {};
  return {
    items: (Array.isArray(r.items) ? r.items : []).filter((it: any) => isObj(it) && typeof it.id === 'string')
      .map((it: any) => ({ pauses: [], end: null, target: null, unit: '', goalId: null, projectId: null, time: null, ...it }) as Item),
    logs: isObj(r.logs) ? r.logs : {},
    breaks: (Array.isArray(r.breaks) ? r.breaks : []).filter((b: any) => isObj(b) && typeof b.from === 'string'),
    settings: isObj(r.settings) ? r.settings : {},
  };
}

export const rutina: ModuleDef<RutinaState> = {
  id: 'rutina',
  name: 'Rutina',
  description: 'Tareas y hábitos de cada día, vacaciones y pausas.',
  icon: 'M4 12l5 5L20 6',
  defaultOn: true,
  empty: () => clean({}),
  normalize: clean,
  fromV1: (v1) => clean({
    items: v1.items, logs: v1.logs, breaks: v1.breaks,
    settings: Object.fromEntries(SETTINGS.filter((k) => v1.settings && k in v1.settings).map((k) => [k, v1.settings![k]])),
  }),
  settingsKeys: SETTINGS,
  dayLayer(ctx, key, today) {
    const s = ctx.get<RutinaState>('rutina')!;
    const t = dayTotals(ctx, s, key, today);
    return { scheduled: t.total, progress: t.sum, complete: t.complete, count: 0 };
  },
  today(ctx, today) {
    const s = ctx.get<RutinaState>('rutina')!;
    const t = dayTotals(ctx, s, today, today);
    return t.items.map((it) => {
      const v = t.log[it.id];
      const p = !v ? 0 : it.target ? Math.min(Number(v) / it.target, 1) : 1;
      return { id: it.id, moduleId: 'rutina', text: it.name, done: p >= 1, progress: p, time: it.time };
    });
  },
  Widget: RutinaWidget,
  tools: ['crear_habito', 'crear_evento', 'editar_tarea', 'pausar_habito', 'reanudar_habito', 'eliminar_tarea',
    'programar_vacaciones', 'terminar_vacaciones', 'marcar_tarea', 'leer_dias', 'leer_progreso', 'leer_tarea'],
};
