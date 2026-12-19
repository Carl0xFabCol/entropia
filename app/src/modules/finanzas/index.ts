import type { ModuleDef } from '../../core/types';
import { FinanzasWidget } from './Widget';
import { FinanzasScreen } from './Screen';
import { DAY_RE } from '../../core/dates';
import type { Asset, FinanzasState, Movement } from './logic';

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (raw: unknown, ok: (x: any) => boolean) => (Array.isArray(raw) ? raw : []).filter((x) => isObj(x) && typeof x.id === 'string' && ok(x));

function clean(raw: any): FinanzasState {
  const r = isObj(raw) ? raw : {};
  return {
    money: list(r.money, (m) => DAY_RE.test(m.date) && (m.kind === 'gasto' || m.kind === 'ingreso') && Number.isInteger(m.amount) && m.amount > 0)
      .map((m) => ({ category: 'Otros', note: '', projectId: null, via: 'manual', ...m }) as Movement),
    assets: list(r.assets, (a) => typeof a.name === 'string' && Number.isInteger(a.value) && a.value >= 0)
      .map((a) => ({ kind: 'activo', category: 'Otros', updated: null, ...a }) as Asset),
    cats: isObj(r.cats) ? r.cats : {},
  };
}

export const finanzas: ModuleDef<FinanzasState> = {
  id: 'finanzas',
  name: 'Finanzas',
  description: 'Gastos, ingresos, patrimonio y categorías propias.',
  icon: 'M12 3v18M17 7H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6',
  defaultOn: true,
  empty: () => clean({}),
  normalize: clean,
  fromV1: (v1) => clean({ money: v1.money, assets: v1.assets, cats: v1.settings?.moneyCats }),
  settingsKeys: ['moneyCats'],
  dayLayer(ctx, key) {
    const n = ctx.get<FinanzasState>('finanzas')!.money.filter((m) => m.date === key).length;
    return { scheduled: 0, progress: 0, complete: 0, count: n };
  },
  Widget: FinanzasWidget,
  Screen: FinanzasScreen,
  tools: ['apuntar_movimiento', 'actualizar_patrimonio', 'leer_finanzas', 'buscar_movimientos', 'editar_movimiento',
    'eliminar_movimiento', 'recategorizar_movimientos', 'editar_categoria', 'eliminar_patrimonio'],
};
