import type { Ctx } from '../../core/types';
import { fmtMoney, monthSummary, type FinanzasState } from './logic';
import { MONTHS } from '../../core/dates';

export function FinanzasWidget({ ctx, today }: { ctx: Ctx; today: string }) {
  const m = monthSummary(ctx.get<FinanzasState>('finanzas')!, today.slice(0, 7));
  return (
    <>
      <span class="muted">Finanzas · {MONTHS[Number(today.slice(5, 7)) - 1].slice(0, 3)}</span>
      <span class="big">{fmtMoney(m.gastos, null, true)}</span>
      <span class="muted">gastado · balance {fmtMoney(m.balance, null, true)}</span>
    </>
  );
}
