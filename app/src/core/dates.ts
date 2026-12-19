// Fechas como cadenas locales 'YYYY-MM-DD': un día es el día del calendario de la persona, sin husos.
export type DayKey = string;

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const pad = (n: number) => String(n).padStart(2, '0');
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = (now = new Date()) => toKey(now);

export function addDays(key: DayKey, n: number): DayKey {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** Lunes = 0, domingo = 6. */
export const weekday = (key: DayKey) => (fromKey(key).getDay() + 6) % 7;

export function range(from: DayKey, to: DayKey): DayKey[] {
  const out: DayKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Lunes de la semana de un día. */
export const mondayOf = (key: DayKey) => addDays(key, -weekday(key));

/** "sábado 19 dic" */
export function shortLongDate(key: DayKey): string {
  const d = fromKey(key);
  return `${WEEKDAYS[weekday(key)]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}
