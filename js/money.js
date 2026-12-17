// Finanzas: gastos, ingresos y patrimonio. Importes en céntimos.

export const MONEY_KINDS = ['gasto', 'ingreso', 'patrimonio'];

/** Categorías de partida; cada persona puede cambiarlas en Finanzas → Categorías. */
export const CATEGORIES = {
  gasto: ['Vivienda', 'Comida', 'Cafés y ocio', 'Transporte', 'Herramientas IA', 'Salud', 'Compras', 'Otros'],
  ingreso: ['Trabajo', 'Ventas', 'Inversiones', 'Regalos', 'Otros'],
  patrimonio: ['Cuentas', 'Efectivo', 'Inversiones', 'Cripto', 'Inmuebles', 'Vehículos', 'Otros'],
};

/** Paleta de las categorías, en el orden en que se reparten. */
export const CAT_COLORS = ['#FFC24A', '#FF9A73', '#7CC4FF', '#C9A2FF', '#6FE3DA', '#FF8FB8', '#D08A22', '#8FD67A', '#A39C93'];
export const OTHER = 'Otros';
export const CAT_MAX = 24;

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const EUR0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', maximumFractionDigits: 0 });

/** 240 → "2,40 €". Con sign, antepone + o −. short quita los céntimos en cifras grandes. */
export function fmtMoney(cents, sign = null, short = false) {
  const f = short && Math.abs(cents) >= 100000 ? EUR0 : EUR;
  const s = f.format(Math.abs(cents) / 100);
  if (sign === 'gasto') return `−${s}`;
  if (sign === 'ingreso') return `+${s}`;
  return cents < 0 ? `−${s}` : s;
}

/** "2,40", "2.40", "1.200,50", "3 €" → céntimos (entero > 0) o null. */
export function parseAmount(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 && raw <= 1e9 ? Math.round(raw * 100) : null;
  let t = String(raw ?? '').replace(/[€\s]/g, '').replace(/eur(os)?$/i, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0 || n > 1e9) return null;
  return Math.round(n * 100);
}

/** Categorías de un tipo: [{ name, color }], siempre con «Otros» al final. */
export function categories(state, kind) {
  const saved = state?.settings?.moneyCats?.[kind];
  const list = Array.isArray(saved) && saved.length
    ? saved.filter((c) => c && typeof c.name === 'string' && c.name.trim()).map((c, i) => ({ name: c.name.trim(), color: c.color || CAT_COLORS[i % CAT_COLORS.length] }))
    : CATEGORIES[kind].map((name, i) => ({ name, color: name === OTHER ? CAT_COLORS.at(-1) : CAT_COLORS[i % CAT_COLORS.length] }));
  const rest = list.filter((c) => c.name !== OTHER);
  return [...rest, list.find((c) => c.name === OTHER) || { name: OTHER, color: CAT_COLORS.at(-1) }];
}

export function catColor(state, kind, name) {
  return categories(state, kind).find((c) => c.name === name)?.color || CAT_COLORS.at(-1);
}

/** Busca la categoría que más se parece; si no, «Otros». names: lista de nombres (por defecto, las de partida). */
export function matchCategory(kind, raw, names = CATEGORIES[kind] || CATEGORIES.gasto) {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return OTHER;
  return names.find((c) => c.toLowerCase() === t)
    || names.find((c) => c.toLowerCase().startsWith(t) || t.startsWith(c.toLowerCase()))
    || names.find((c) => c.toLowerCase().split(/\s+/).some((w) => w.length > 3 && t.includes(w)))
    || OTHER;
}

/**
 * Guarda las categorías de un tipo. Cada fila: { name, color, old } (old = nombre anterior,
 * para renombrar). Lo que estaba en una categoría borrada pasa a «Otros».
 */
export function setCategories(state, kind, rows) {
  const seen = new Set();
  const list = [];
  for (const r of rows) {
    const name = String(r.name || '').trim().slice(0, 30);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    list.push({ name, color: r.color || CAT_COLORS[list.length % CAT_COLORS.length], old: r.old || null });
  }
  if (!seen.has(OTHER.toLowerCase())) list.push({ name: OTHER, color: CAT_COLORS.at(-1), old: OTHER });
  const rename = new Map(list.filter((c) => c.old).map((c) => [c.old, c.name]));
  const keep = new Set(list.map((c) => c.name));
  const move = (cat) => rename.get(cat) || (keep.has(cat) ? cat : OTHER);
  const money = kind === 'patrimonio' ? state.money : (state.money || []).map((m) => (m.kind === kind ? { ...m, category: move(m.category) } : m));
  const assets = kind === 'patrimonio' ? (state.assets || []).map((a) => (a.kind === 'activo' ? { ...a, category: move(a.category) } : a)) : state.assets;
  const moneyCats = { ...(state.settings.moneyCats || {}), [kind]: list.slice(0, CAT_MAX + 1).map(({ name, color }) => ({ name, color })) };
  return { ...state, money, assets, settings: { ...state.settings, moneyCats } };
}

export const monthOf = (key) => key.slice(0, 7);

/** Totales entre dos fechas (incluidas): ingresos, gastos, balance y reparto por categoría. */
export function periodSummary(state, from, to) {
  const list = (state.money || []).filter((m) => m.date >= from && m.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
  const sum = (kind) => list.filter((m) => m.kind === kind).reduce((a, m) => a + m.amount, 0);
  const byCat = (kind) => {
    const map = new Map();
    for (const m of list) if (m.kind === kind) map.set(m.category, (map.get(m.category) || 0) + m.amount);
    return [...map.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };
  const ingresos = sum('ingreso');
  const gastos = sum('gasto');
  return { from, to, list, ingresos, gastos, balance: ingresos - gastos, cats: { gasto: byCat('gasto'), ingreso: byCat('ingreso') } };
}

const lastDay = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

/** Totales de un mes ('YYYY-MM'). */
export function monthSummary(state, ym) {
  return { ym, ...periodSummary(state, `${ym}-01`, lastDay(ym)) };
}

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Patrimonio: activos menos deudas, con los activos repartidos por categoría. */
export function assetSummary(state) {
  const list = state.assets || [];
  const activos = list.filter((a) => a.kind !== 'deuda');
  const deudas = list.filter((a) => a.kind === 'deuda');
  const total = (xs) => xs.reduce((s, a) => s + a.value, 0);
  const map = new Map();
  for (const a of activos) map.set(a.category, (map.get(a.category) || 0) + a.value);
  const cats = [...map.entries()].map(([name, t]) => ({ name, total: t })).sort((a, b) => b.total - a.total);
  return { activos: total(activos), deudas: total(deudas), neto: total(activos) - total(deudas), cats, list };
}

/**
 * Diámetros de los círculos del panel: el área crece con el valor absoluto, el mayor
 * ocupa `max` y ninguno baja de `min` para que se pueda leer.
 */
export function bubbleSizes(values, max = 168, min = 116) {
  const top = Math.max(...values.map((v) => Math.abs(v)), 0);
  return values.map((v) => (top ? Math.max(min, Math.round(max * Math.sqrt(Math.abs(v) / top))) : min));
}
