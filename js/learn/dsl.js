// Atajos para escribir lecciones. En las de opciones, la primera es la correcta (se barajan al mostrarse).
// Campos comunes: q (pregunta), body (texto extra), fig ([nombre, datos]), h (pista), why (explicación).
export const info = (md, fig) => ({ t: 'info', md, fig });
export const pick = (q, opts, why, x = {}) => ({ t: 'pick', q, opts, a: 0, why, ...x });
export const multi = (q, right, wrong, why, x = {}) => ({ t: 'multi', q, opts: [...right, ...wrong], a: right.map((_, i) => i), why, ...x });
export const num = (q, a, why, x = {}) => ({ t: 'num', q, a, why, ...x });
export const slide = (q, s, why, x = {}) => ({ t: 'slide', q, ...s, why, ...x });
export const order = (q, items, why, x = {}) => ({ t: 'order', q, items, why, ...x });
export const match = (q, pairs, why, x = {}) => ({ t: 'match', q, pairs, why, ...x });
export const sort = (q, groups, items, why, x = {}) => ({ t: 'sort', q, groups, items, why, ...x });
export const fill = (q, text, a, why, x = {}) => ({ t: 'fill', q, text, a, why, ...x });
export const cells = (q, r, c, a, why, x = {}) => ({ t: 'cells', q, r, c, a, why, ...x });
export const balance = (q, l, r, why, x = {}) => ({ t: 'balance', q, l: { x: l[0], n: l[1] }, r: { x: r[0], n: r[1] }, why, ...x });
export const switches = (q, inputs, expr, why, x = {}) => ({ t: 'switches', q, inputs, expr, why, ...x });
export const point = (q, plane, a, why, x = {}) => ({ t: 'point', q, plane, a, why, ...x });
export const bits = (q, n, a, why, x = {}) => ({ t: 'bits', q, n, a, why, ...x });
export const robot = (q, map, allow, max, sol, why, x = {}) => ({ t: 'robot', q, map, allow, max, sol, why, ...x });
export const roles = (q, people, why, x = {}) => ({ t: 'roles', q, who: people.map((p) => p[0]), quotes: people.map((p) => p[1]), says: people.map((p) => p[2]), why, ...x });
export const sim = (q, name, min = 1, x = {}) => ({ t: 'sim', q, sim: name, min, ...x });
export const game = (q, name, x = {}) => ({ t: 'game', q, game: name, ...x });
export const graph = (t, q, g, why, x = {}) => ({ t, q, ...g, why, ...x });

/** L(slug, nombre, qué aprendes, pasos, { gen }) */
export const L = (id, name, sub, steps, x = {}) => ({ id, name, sub, steps, ...x });
export const U = (name, ...lessons) => ({ name, lessons });
export function course(c, ...units) {
  return { ...c, units: units.map((u) => ({ ...u, lessons: u.lessons.map((l) => ({ ...l, id: `${c.id}/${l.id}`, course: c.id })) })) };
}
