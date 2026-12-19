import { dayCell } from '../core/map';
import { addDays, mondayOf } from '../core/dates';
import type { Ctx } from '../core/types';

/** Últimas `weeks` semanas, de lunes a domingo, del mapa global o de la capa de un módulo. */
export function MiniMap({ ctx, today, weeks = 18, only = null }: { ctx: Ctx; today: string; weeks?: number; only?: string | null }) {
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  // En una capa sin tareas (Finanzas, Notas…) la intensidad sale de la actividad del día.
  const layerMax = only ? Math.max(1, ...cols.flat().filter((k) => k <= today).map((k) => dayCell(ctx, k, today, only).count)) : 1;
  const cls = (k: string) => {
    const c = dayCell(ctx, k, today, only);
    const isToday = k === today ? ' today' : '';
    if (only && c.scheduled === 0) {
      if (k > today) return `cell none${isToday}`;
      if (!c.count) return `cell rest${isToday}`;
      return `cell l${Math.min(4, Math.max(1, Math.ceil((c.count / layerMax) * 4)))}${isToday}`;
    }
    if (c.kind === 'done') return `cell l${c.level}${isToday}`;
    return `cell ${c.kind}${isToday}`;
  };
  return (
    <div class="map" role="img" aria-label={`Mapa de las últimas ${weeks} semanas`}>
      {cols.map((col) => (
        <div class="w">{col.map((k) => <div class={cls(k)} title={k} />)}</div>
      ))}
    </div>
  );
}
