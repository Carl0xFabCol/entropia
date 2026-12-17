// Finanzas: gastos e ingresos apuntados a mano o con el agente. Importes en céntimos.

export const CATEGORIES = {
  gasto: ['Vivienda', 'Comida', 'Cafés y ocio', 'Transporte', 'Herramientas IA', 'Salud', 'Compras', 'Otros'],
  ingreso: ['Trabajo', 'Ventas', 'Inversiones', 'Regalos', 'Otros'],
};

/** Colores de las categorías, en el orden en que aparecen en el gráfico. */
export const CAT_COLORS = ['#FFC24A', '#FF9A73', '#7CC4FF', '#C9A2FF', '#6FE3DA', '#FF8FB8', '#D08A22', '#A39C93'];

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

/** 240 → "2,40 €". Con sign, antepone + o −. */
export function fmtMoney(cents, sign = null) {
  const s = EUR.format(Math.abs(cents) / 100);
  if (sign === 'gasto') return `−${s}`;
  if (sign === 'ingreso') return `+${s}`;
  return cents < 0 ? `−${s}` : s;
}

/** "2,40", "2.40", "1.200,50", "3 €" → céntimos (entero > 0) o null. */
export function parseAmount(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) : null;
  let t = String(raw ?? '').replace(/[€\s]/g, '').replace(/eur(os)?$/i, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0 || n > 1e8) return null;
  return Math.round(n * 100);
}

/** Busca la categoría que más se parece; si no, «Otros». */
export function matchCategory(kind, raw) {
  const list = CATEGORIES[kind] || CATEGORIES.gasto;
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return 'Otros';
  return list.find((c) => c.toLowerCase() === t)
    || list.find((c) => c.toLowerCase().startsWith(t) || t.startsWith(c.toLowerCase()))
    || list.find((c) => c.toLowerCase().split(/\s+/).some((w) => w.length > 3 && t.includes(w)))
    || 'Otros';
}

export const monthOf = (key) => key.slice(0, 7);

/** Totales de un mes ('YYYY-MM'): ingresos, gastos, balance y reparto por categoría. */
export function monthSummary(state, ym) {
  const list = (state.money || []).filter((m) => monthOf(m.date) === ym)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
  const sum = (kind) => list.filter((m) => m.kind === kind).reduce((a, m) => a + m.amount, 0);
  const byCat = (kind) => {
    const map = new Map();
    for (const m of list) if (m.kind === kind) map.set(m.category, (map.get(m.category) || 0) + m.amount);
    return [...map.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };
  const ingresos = sum('ingreso');
  const gastos = sum('gasto');
  return { ym, list, ingresos, gastos, balance: ingresos - gastos, cats: { gasto: byCat('gasto'), ingreso: byCat('ingreso') } };
}

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
