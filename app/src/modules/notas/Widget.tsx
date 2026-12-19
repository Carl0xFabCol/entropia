import type { Ctx } from '../../core/types';
import type { NotasState } from './index';
import { addDays } from '../../core/dates';

export function NotasWidget({ ctx, today }: { ctx: Ctx; today: string }) {
  const notes = ctx.get<NotasState>('notas')!.notes;
  const text = notes[today] || notes[addDays(today, -1)];
  return (
    <>
      <span class="muted">Notas</span>
      <span style="font-size:14px;line-height:1.4">{text || 'Sin nota de hoy ni de ayer'}</span>
    </>
  );
}
