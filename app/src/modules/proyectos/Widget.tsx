import type { Ctx } from '../../core/types';
import { dayCell } from '../../core/map';
import { addDays, mondayOf, range } from '../../core/dates';
import type { ProyectosState } from './logic';

export function ProyectosWidget({ ctx, today }: { ctx: Ctx; today: string }) {
  const s = ctx.get<ProyectosState>('proyectos')!;
  const live = s.projects.filter((p) => !p.archived);
  const week = range(mondayOf(today), today).reduce((n, k) => n + dayCell(ctx, k, today, 'proyectos').count, 0);
  const due = s.milestones.filter((m) => !m.done && m.date && m.date >= today && m.date <= addDays(today, 7)).length;
  return (
    <>
      <span class="muted">Proyectos</span>
      <span class="big">{live.length} {live.length === 1 ? 'activo' : 'activos'}</span>
      <span class="muted">{week} movimientos esta semana · {due} {due === 1 ? 'hito' : 'hitos'} en 7 días</span>
    </>
  );
}
