// Movimiento: piezas que se deslizan hasta su nuevo sitio al repintar. Respeta «reducir movimiento».
export const reduced = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/**
 * Repinta host y anima cada pieza marcada con data-f desde donde estaba hasta donde queda.
 * Solo mueve transform, que no obliga a recalcular la página.
 */
export function flip(host, paint, ms = 220) {
  const old = reduced() ? null : new Map([...host.querySelectorAll('[data-f]')].map((e) => [e.dataset.f, e.getBoundingClientRect()]));
  paint();
  if (!old?.size) return;
  const moves = [...host.querySelectorAll('[data-f]')].map((e) => {
    const a = old.get(e.dataset.f);
    const b = a && e.getBoundingClientRect();
    return b && { e, x: a.left - b.left, y: a.top - b.top };
  });
  for (const m of moves) {
    if (m && (Math.abs(m.x) > 1 || Math.abs(m.y) > 1)) m.e.animate([{ transform: `translate(${m.x}px, ${m.y}px)` }, { transform: 'none' }], { duration: ms, easing: EASE });
  }
}

/** Desliza el robot de una casilla a la siguiente. from = { x, y, deg } de antes; devuelve lo de ahora. */
export function glide(host, from, ms) {
  const g = host.querySelector('.bot');
  const m = g?.getAttribute('transform').match(/translate\((\S+) (\S+)\) rotate\((\S+)\)/);
  if (!m) return null;
  const now = { x: Number(m[1]), y: Number(m[2]), deg: Number(m[3]) };
  if (from && !reduced()) {
    const turn = ((now.deg - from.deg + 540) % 360) - 180; // siempre por el lado corto
    const t = (p, deg) => ({ transform: `translate(${p.x}px, ${p.y}px) rotate(${deg}deg)` });
    if (turn || from.x !== now.x || from.y !== now.y) g.animate([t(from, now.deg - turn), t(now, now.deg)], { duration: ms, easing: 'ease-in-out' });
  }
  return now;
}
