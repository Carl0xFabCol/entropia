import type { Ctx } from '../../core/types';
import { dayTotals, type RutinaState } from './logic';

export function RutinaWidget({ ctx, today }: { ctx: Ctx; today: string }) {
  const t = dayTotals(ctx, ctx.get<RutinaState>('rutina')!, today, today);
  return (
    <>
      <span class="muted">Rutina · hoy</span>
      <span class="big">{t.total ? `${t.complete} de ${t.total}` : 'Descanso'}</span>
      <span class="muted">{t.total ? 'tareas cumplidas' : 'nada programado hoy'}</span>
    </>
  );
}
