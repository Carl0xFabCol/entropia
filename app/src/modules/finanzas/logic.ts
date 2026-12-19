// Finanzas (antes js/money.js). Importes en céntimos.
import type { DayKey } from '../../core/dates';

export type Kind = 'gasto' | 'ingreso';
export interface Movement { id: string; kind: Kind; amount: number; date: DayKey; category: string; note: string; projectId: string | null; via: string; at?: string }
export interface Asset { id: string; name: string; kind: 'activo' | 'deuda'; value: number; category: string; updated: DayKey | null }
export interface Cat { name: string; color: string }
export interface FinanzasState { money: Movement[]; assets: Asset[]; cats: Partial<Record<Kind | 'patrimonio', Cat[]>> }

export const CATEGORIES: Record<Kind | 'patrimonio', string[]> = {
  gasto: ['Vivienda', 'Comida', 'Cafés y ocio', 'Transporte', 'Herramientas IA', 'Salud', 'Compras', 'Otros'],
  ingreso: ['Trabajo', 'Ventas', 'Inversiones', 'Regalos', 'Otros'],
  patrimonio: ['Cuentas', 'Efectivo', 'Inversiones', 'Cripto', 'Inmuebles', 'Vehículos', 'Otros'],
};
export const CAT_COLORS = ['#FFC24A', '#FF9A73', '#7CC4FF', '#C9A2FF', '#6FE3DA', '#FF8FB8', '#D08A22', '#8FD67A', '#A39C93'];
export const OTHER = 'Otros';

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const EUR0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', maximumFractionDigits: 0 });

export function fmtMoney(cents: number, sign: Kind | null = null, short = false): string {
  const f = short && Math.abs(cents) >= 100000 ? EUR0 : EUR;
  const s = f.format(Math.abs(cents) / 100);
  if (sign === 'gasto') return `−${s}`;
  if (sign === 'ingreso') return `+${s}`;
  return cents < 0 ? `−${s}` : s;
}

export function categories(s: FinanzasState, kind: Kind | 'patrimonio'): Cat[] {
  const saved = s.cats[kind];
  const list = Array.isArray(saved) && saved.length
    ? saved.filter((c) => c && typeof c.name === 'string' && c.name.trim()).map((c, i) => ({ name: c.name.trim(), color: c.color || CAT_COLORS[i % CAT_COLORS.length] }))
    : CATEGORIES[kind].map((name, i) => ({ name, color: name === OTHER ? CAT_COLORS.at(-1)! : CAT_COLORS[i % CAT_COLORS.length] }));
  const rest = list.filter((c) => c.name !== OTHER);
  return [...rest, list.find((c) => c.name === OTHER) || { name: OTHER, color: CAT_COLORS.at(-1)! }];
}

export function periodSummary(s: FinanzasState, from: DayKey, to: DayKey) {
  const list = s.money.filter((m) => m.date >= from && m.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
  const sum = (k: Kind) => list.filter((m) => m.kind === k).reduce((a, m) => a + m.amount, 0);
  const byCat = (k: Kind) => {
    const map = new Map<string, number>();
    for (const m of list) if (m.kind === k) map.set(m.category, (map.get(m.category) || 0) + m.amount);
    return [...map.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };
  const ingresos = sum('ingreso');
  const gastos = sum('gasto');
  return { from, to, list, ingresos, gastos, balance: ingresos - gastos, cats: { gasto: byCat('gasto'), ingreso: byCat('ingreso') } };
}

export function monthSummary(s: FinanzasState, ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const last = `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
  return { ym, ...periodSummary(s, `${ym}-01`, last) };
}
