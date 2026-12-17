// Utilidades de fechas. Todas las fechas de la app son cadenas locales 'YYYY-MM-DD'
// para que un día sea siempre el día del calendario de la persona, sin husos horarios.

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const WEEKDAY_INITIALS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const pad = (n) => String(n).padStart(2, '0');

export function toKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey(now = new Date()) {
  return toKey(now);
}

export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

/** Día de la semana con el lunes como 0 y el domingo como 6. */
export function weekday(key) {
  return (fromKey(key).getDay() + 6) % 7;
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

export function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "jueves, 17 de diciembre" */
export function longDate(key) {
  const d = fromKey(key);
  return `${WEEKDAYS[weekday(key)]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

/** "17 dic" */
export function shortDate(key) {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** Lista de claves desde `from` hasta `to`, ambas incluidas. */
export function range(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}
