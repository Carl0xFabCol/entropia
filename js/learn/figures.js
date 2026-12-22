// Figuras de las lecciones en SVG. Son funciones puras: [nombre, datos] → texto SVG,
// así una misma figura sirve quieta en una explicación o viva detrás de un deslizador.
const C = 'var(--c)';
const C2 = 'var(--c2)';
const T = 'var(--text)';
const M = 'var(--muted)';
const L = 'var(--line-2)';
const S = 'var(--surface-2)';
const BG = 'var(--surface)';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r1 = (n) => Math.round(n * 10) / 10;
export const fmt = (n, d = 2) => {
  const x = Math.round(n * 10 ** d) / 10 ** d;
  return (Object.is(x, -0) ? 0 : x).toLocaleString('es-ES', { maximumFractionDigits: d, useGrouping: Math.abs(x) >= 10000 });
};

const svg = (w, h, body, label = '') => `<svg class="fig" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label || 'Figura')}">${body}</svg>`;
const line = (x1, y1, x2, y2, c = L, w = 2, x = '') => `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${x}/>`;
const rect = (x, y, w, h, f = S, r = 4, s = 'none', x2 = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, w))}" height="${r1(Math.max(0, h))}" rx="${r}" fill="${f}" stroke="${s}" stroke-width="2" ${x2}/>`;
const circ = (x, y, r, f = C, s = 'none', w = 2, x2 = '') => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}" stroke="${s}" stroke-width="${w}" ${x2}/>`;
const text = (x, y, t, o = {}) => `<text x="${r1(x)}" y="${r1(y)}" fill="${o.c || T}" font-size="${o.s || 14}" font-weight="${o.w || 500}" text-anchor="${o.a || 'middle'}" dominant-baseline="${o.b || 'middle'}" ${o.x || ''}>${esc(t)}</text>`;
const poly = (pts, f = 'none', s = C, w = 2.5) => `<polygon points="${pts.map((p) => p.map(r1).join(',')).join(' ')}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`;
const path = (d, s = C, w = 2.5, f = 'none', x = '') => `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const soft = (c, p = 22) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
const COL = { c: C, c2: C2, t: T, m: M, l: L, s: S, bg: BG, soft: soft(C), soft2: soft(C2), none: 'none', ok: 'var(--ok)', bad: 'var(--bad)' };
const col = (k, d = C) => (k === undefined ? d : COL[k] || k);
const sector = (cx, cy, r, a0, a1) => {
  if (a1 - a0 >= 359.99) return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy - r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0); const [x1, y1] = p(a1);
  return `M${cx} ${cy}L${r1(x0)} ${r1(y0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${r1(x1)} ${r1(y1)}Z`;
};

/** Texto de una expresión lógica: ['and','A',['not','B']] → «A y no B». */
export function exprText(e) {
  if (typeof e === 'string') return e;
  const [op, ...a] = e;
  if (op === 'not') return `no ${typeof a[0] === 'string' ? a[0] : `(${exprText(a[0])})`}`;
  const w = { and: ' y ', or: ' o ', xor: ' o bien ', nand: ' nand ', nor: ' nor ' }[op];
  return a.map((x) => (typeof x === 'string' || x[0] === 'not' ? exprText(x) : `(${exprText(x)})`)).join(w);
}
export function evalExpr(e, v) {
  if (typeof e === 'string') return !!v[e];
  const [op, ...a] = e;
  const x = a.map((q) => evalExpr(q, v));
  if (op === 'not') return !x[0];
  if (op === 'and') return x.every(Boolean);
  if (op === 'or') return x.some(Boolean);
  if (op === 'xor') return x.filter(Boolean).length % 2 === 1;
  if (op === 'nand') return !x.every(Boolean);
  if (op === 'nor') return !x.some(Boolean);
  return false;
}

/** Escalas del plano: devuelve funciones de coordenadas a píxeles. */
export function planeScale(p) {
  const w = p.w || 320; const h = p.h || 260; const pad = 22;
  const [x0, x1] = p.x || [-5, 5]; const [y0, y1] = p.y || [-4, 4];
  return {
    w, h, x0, x1, y0, y1,
    X: (x) => pad + ((x - x0) / (x1 - x0)) * (w - 2 * pad),
    Y: (y) => h - pad - ((y - y0) / (y1 - y0)) * (h - 2 * pad),
    ix: (px) => x0 + ((px - pad) / (w - 2 * pad)) * (x1 - x0),
    iy: (py) => y0 + ((h - pad - py) / (h - 2 * pad)) * (y1 - y0),
  };
}
const niceStep = (span) => [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => span / s <= 11) || span / 10;

export const FIGS = {
  /** Dibujo libre: { w, h, els: [['line',x1,y1,x2,y2,color,grosor], ['circle',x,y,r,relleno,trazo], ['text',x,y,t,color,tamaño], …] } */
  draw({ w = 320, h = 200, els = [] }) {
    return svg(w, h, els.map((e) => {
      const [k, ...a] = e;
      if (k === 'line') return line(a[0], a[1], a[2], a[3], col(a[4], L), a[5] || 2.5);
      if (k === 'dash') return line(a[0], a[1], a[2], a[3], col(a[4], M), a[5] || 2, 'stroke-dasharray="5 5"');
      if (k === 'circle') return circ(a[0], a[1], a[2], col(a[3]), col(a[4], 'none'));
      if (k === 'rect') return rect(a[0], a[1], a[2], a[3], col(a[4], S), a[6] ?? 6, col(a[5], 'none'));
      if (k === 'text') return text(a[0], a[1], a[2], { c: col(a[3], T), s: a[4] || 14, w: a[5] || 600 });
      if (k === 'poly') return poly(a[0], col(a[1], 'none'), col(a[2]));
      if (k === 'path') return path(a[0], col(a[1]), a[2] || 2.5, col(a[3], 'none'));
      if (k === 'arrow') {
        const [x1, y1, x2, y2] = a; const an = Math.atan2(y2 - y1, x2 - x1); const c = col(a[4]);
        const p = (d) => `${r1(x2 - 10 * Math.cos(an + d))} ${r1(y2 - 10 * Math.sin(an + d))}`;
        return line(x1, y1, x2, y2, c, a[5] || 3) + path(`M${p(0.5)}L${r1(x2)} ${r1(y2)}L${p(-0.5)}`, c, a[5] || 3);
      }
      return '';
    }).join(''));
  },

  /** Barras de fracciones: rows [{ n, d, label }] */
  bar({ rows }) {
    const H = 44; const gap = 14; const w = 320;
    return svg(w, rows.length * (H + gap) + 4, rows.map((r, i) => {
      const x0 = r.label ? 54 : 4; const W = w - x0 - 4; const y = i * (H + gap) + 4;
      const c = col(r.c);
      let s = r.label ? text(26, y + H / 2, r.label, { s: 16, w: 700 }) : '';
      for (let k = 0; k < r.d; k++) s += rect(x0 + (k * W) / r.d + 1, y, W / r.d - 2, H, k < r.n ? c : S, 5);
      return s;
    }).join(''), rows.map((r) => `${r.n} de ${r.d}`).join('; '));
  },

  pie({ n, d, c }) {
    let s = '';
    for (let k = 0; k < d; k++) s += path(sector(100, 100, 88, 90 - ((k + 1) * 360) / d, 90 - (k * 360) / d), BG, 3, k < n ? col(c) : S);
    return svg(200, 200, s, `${n} de ${d} porciones`);
  },

  /** Cuadrícula de celdas: on = índices o cantidad; on2 en el segundo color. */
  grid({ r, c, on = [], on2 = [], size = 0 }) {
    const z = size || Math.min(40, 300 / c); const w = Math.max(320, c * z);
    const x0 = (w - c * z) / 2;
    const isOn = (i) => (Array.isArray(on) ? on.includes(i) : i < on);
    let s = '';
    for (let i = 0; i < r * c; i++) s += rect(x0 + (i % c) * z + 1.5, Math.floor(i / c) * z + 1.5, z - 3, z - 3, isOn(i) ? C : on2.includes(i) ? C2 : S, 4);
    return svg(w, r * z, s, `Cuadrícula de ${r} por ${c}`);
  },

  /** Puntos en filas: k destacados de n. */
  dots({ n, k = 0, k2 = 0, cols = 10 }) {
    const z = 320 / cols; const rows = Math.ceil(n / cols); let s = '';
    for (let i = 0; i < n; i++) s += circ((i % cols) * z + z / 2, Math.floor(i / cols) * z + z / 2, z * 0.34, i < k ? C : i < k + k2 ? C2 : S);
    return svg(320, rows * z, s, `${k} destacados de ${n}`);
  },

  /** Recta numérica: marks [{ v, label, c }], hops [[a, b]] */
  axis({ min, max, step = 1, marks = [], hops = [], labels = 1 }) {
    const X = (v) => 20 + ((v - min) / (max - min)) * 280; const y = hops.length ? 74 : 44;
    let s = line(12, y, 308, y, M, 2);
    const n = Math.round((max - min) / step);
    for (let i = 0; i <= n; i++) {
      const v = min + i * step;
      s += line(X(v), y - 5, X(v), y + 5, M, 2);
      if (i % labels === 0) s += text(X(v), y + 20, fmt(v), { s: 12, c: M });
    }
    for (const [a, b] of hops) { const m = (X(a) + X(b)) / 2; s += path(`M${r1(X(a))} ${y - 8}Q${r1(m)} ${y - 54} ${r1(X(b))} ${y - 8}`, C, 2.5) + circ(X(b), y - 8, 3.5); }
    for (const m of marks) s += circ(X(m.v), y, 8, col(m.c)) + (m.label ? text(X(m.v), y - 20, m.label, { s: 14, w: 700 }) : '');
    return svg(320, y + 34, s, 'Recta numérica');
  },

  /** Plano: fns [{ f, c, dash }], pts [{ x, y, label, c, open }], segs [[x1,y1,x2,y2,c,dash]], rects (área), fill { f, a, b } */
  plane(p) {
    const { w, h, x0, x1, y0, y1, X, Y } = planeScale(p);
    let s = '';
    const sx = p.sx || niceStep(x1 - x0); const sy = p.sy || niceStep(y1 - y0);
    for (let v = Math.ceil(x0 / sx) * sx; v <= x1 + 1e-9; v += sx) s += line(X(v), Y(y0), X(v), Y(y1), 'var(--line)', 1) + (Math.abs(v) > 1e-9 && !p.noNums ? text(X(v), Y(Math.max(y0, Math.min(0, y1))) + 11, fmt(v), { s: 10, c: M }) : '');
    for (let v = Math.ceil(y0 / sy) * sy; v <= y1 + 1e-9; v += sy) s += line(X(x0), Y(v), X(x1), Y(v), 'var(--line)', 1) + (Math.abs(v) > 1e-9 && !p.noNums ? text(X(Math.max(x0, Math.min(0, x1))) - 5, Y(v), fmt(v), { s: 10, c: M, a: 'end' }) : '');
    if (y0 <= 0 && y1 >= 0) s += line(X(x0), Y(0), X(x1), Y(0), M, 2);
    if (x0 <= 0 && x1 >= 0) s += line(X(0), Y(y0), X(0), Y(y1), M, 2);
    const cl = (y) => Math.max(y0 - (y1 - y0), Math.min(y1 + (y1 - y0), y));
    const trace = (f, a = x0, b = x1) => {
      let d = ''; let pen = false;
      for (let i = 0; i <= 120; i++) {
        const x = a + ((b - a) * i) / 120; const y = f(x);
        if (!Number.isFinite(y)) { pen = false; continue; }
        d += `${pen ? 'L' : 'M'}${r1(X(x))} ${r1(Y(cl(y)))}`; pen = true;
      }
      return d;
    };
    const id = `cp${Math.abs(Math.round((x0 * 7 + x1 * 13 + y0 * 17 + y1 * 19) * 10))}w${w}`;
    let g = '';
    if (p.fill) g += path(`${trace(p.fill.f, p.fill.a, p.fill.b)}L${r1(X(p.fill.b))} ${r1(Y(0))}L${r1(X(p.fill.a))} ${r1(Y(0))}Z`, 'none', 0, soft(C, 30));
    for (const q of p.rects || []) g += rect(X(q[0]), Y(Math.max(q[1], q[3])), X(q[2]) - X(q[0]), Math.abs(Y(q[1]) - Y(q[3])), soft(C, 30), 0, C);
    for (const q of p.fns || []) g += path(trace(q.f, q.a, q.b), col(q.c), 3, 'none', q.dash ? 'stroke-dasharray="6 6"' : '');
    for (const q of p.segs || []) g += line(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), col(q[4]), 3, q[5] ? 'stroke-dasharray="6 6"' : '');
    if (p.poly) g += poly(p.poly.map(([a, b]) => [X(a), Y(b)]), soft(C), C);
    s += `<clipPath id="${id}"><rect x="${X(x0)}" y="${Y(y1)}" width="${X(x1) - X(x0)}" height="${Y(y0) - Y(y1)}"/></clipPath><g clip-path="url(#${id})">${g}</g>`;
    for (const q of p.pts || []) s += circ(X(q.x), Y(q.y), q.r || 6, q.open ? BG : col(q.c, T), col(q.c, T)) + (q.label ? text(X(q.x) + 9, Y(q.y) - 12, q.label, { s: 13, w: 700, a: X(q.x) > w - 60 ? 'end' : 'start' }) : '');
    if (p.xl) s += text(w - 6, Y(Math.max(y0, Math.min(0, y1))) - 9, p.xl, { s: 11, c: M, a: 'end' });
    if (p.yl) s += text(X(Math.max(x0, Math.min(0, x1))) + 6, 10, p.yl, { s: 11, c: M, a: 'start' });
    return svg(w, h, s, 'Plano de coordenadas');
  },

  /** Balanza: l y r = { x, n }; se inclina si se da el valor de x. */
  balance({ l, r, x = null }) {
    const lw = x === null ? 0 : l.x * x + l.n; const rw = x === null ? 0 : r.x * x + r.n;
    const tilt = Math.max(-9, Math.min(9, (rw - lw) * 1.4));
    const dy = tilt * 2;
    const pan = (cx, side, off) => {
      const y = 108 + off;
      const items = [...Array(side.x).fill('x'), ...Array(Math.min(side.n, 20)).fill('1')];
      let s = path(`M${cx - 62} ${y}Q${cx} ${y + 26} ${cx + 62} ${y}Z`, M, 2, S);
      s += line(cx, 46 + off, cx - 58, y, L, 1.5) + line(cx, 46 + off, cx + 58, y, L, 1.5);
      let px = -54; let row = 0;
      for (const it of items) {
        const wd = it === 'x' ? 26 : 13;
        if (px + wd > 56) { px = -54; row++; }
        const yy = y - (row + 1) * 28 + 2;
        s += it === 'x' ? rect(cx + px, yy, 24, 24, C, 5) + text(cx + px + 12, yy + 13, 'x', { c: '#0E0D0C', s: 15, w: 700 }) : circ(cx + px + 6, yy + 18, 5.5, C2);
        px += wd;
      }
      return s;
    };
    return svg(320, 168, `${path('M160 34L160 146M128 150L192 150', M, 5)}${line(80, 46 + -dy, 240, 46 + dy, T, 5)}${circ(160, 46, 7, T)}${pan(80, l, -dy)}${pan(240, r, dy)}`, `Balanza: ${sideText(l)} a la izquierda, ${sideText(r)} a la derecha`);
  },

  /** Barras verticales: data [[etiqueta, valor, color]], mean opcional. */
  bars({ data, max, mean, unit = '', h = 190, zero = 0 }) {
    const top = max || Math.max(...data.map((d) => d[1])) * 1.1 || 1; const bw = 300 / data.length;
    const Y = (v) => h - 26 - ((v - zero) / (top - zero)) * (h - 50);
    let s = line(8, h - 26, 312, h - 26, M, 2);
    data.forEach(([label, v, c], i) => {
      const x = 10 + i * bw;
      s += rect(x + bw * 0.14, Y(v), bw * 0.72, Y(zero) - Y(v), col(c), 5) + text(x + bw / 2, h - 11, label, { s: data.length > 7 ? 10 : 12, c: M }) + text(x + bw / 2, Y(v) - 10, `${fmt(v)}${unit}`, { s: 12, w: 700 });
    });
    if (mean !== undefined) s += line(8, Y(mean), 312, Y(mean), T, 2, 'stroke-dasharray="6 5"');
    return svg(320, h, s, data.map((d) => `${d[0]}: ${fmt(d[1])}${unit}`).join(', '));
  },

  /** Nube de puntos sobre una recta, para medias y medianas. */
  points({ min, max, vals, marks = [] }) {
    const X = (v) => 20 + ((v - min) / (max - min)) * 280; const seen = {};
    let s = line(12, 110, 308, 110, M, 2);
    for (const v of vals) { const k = Math.round(X(v)); seen[k] = (seen[k] || 0) + 1; s += circ(X(v), 110 - 11 - (seen[k] - 1) * 17, 7.5, C); }
    const st = niceStep(max - min);
    for (let v = Math.ceil(min / st) * st; v <= max + 1e-9; v += st) s += text(X(v), 127, fmt(v), { s: 11, c: M });
    marks.forEach((m, i) => { s += line(X(m.v), 110, X(m.v), 24 + i * 18, col(m.c, T), 2.5) + text(X(m.v), 14 + i * 18, m.label, { s: 12, w: 700, c: col(m.c, T) }); });
    return svg(320, 138, s, `Valores: ${vals.map((v) => fmt(v)).join(', ')}`);
  },

  /** Fila de casillas de un vector: hl destacadas, dim apagadas. */
  array({ vals, hl = [], hl2 = [], dim = [], idx = false }) {
    const z = Math.min(44, 312 / vals.length); const x0 = (320 - z * vals.length) / 2;
    return svg(320, z + (idx ? 24 : 6), vals.map((v, i) => rect(x0 + i * z + 2, 2, z - 4, z - 2, hl.includes(i) ? C : hl2.includes(i) ? C2 : S, 6, 'none', dim.includes(i) ? 'opacity="0.3"' : '')
      + text(x0 + i * z + z / 2, z / 2 + 2, v, { s: Math.min(16, z * 0.42), w: 700, c: hl.includes(i) || hl2.includes(i) ? '#0E0D0C' : T, x: dim.includes(i) ? 'opacity="0.4"' : '' })
      + (idx ? text(x0 + i * z + z / 2, z + 14, i, { s: 11, c: M }) : '')).join(''), `Lista: ${vals.join(', ')}`);
  },

  /** Conjuntos: show 'a' | 'b' | 'and' | 'or' | 'xor' | 'none' */
  venn({ a, b, show = 'none', na, nb, nab, out }) {
    const A = 'M160 50a62 62 0 1 0 0 100a62 62 0 0 1 0 -100Z'; const B = 'M160 50a62 62 0 1 1 0 100a62 62 0 0 0 0 -100Z'; const I = 'M160 50a62 62 0 0 1 0 100a62 62 0 0 1 0 -100Z';
    const f = (on) => (on ? soft(C, 55) : 'transparent');
    return svg(320, 200, path(A, C, 2.5, f(['a', 'or', 'xor'].includes(show))) + path(B, C2, 2.5, f(['b', 'or', 'xor'].includes(show))) + path(I, L, 1.5, f(['and', 'or', 'a+', 'b+'].includes(show)))
      + text(86, 22, a, { s: 14, w: 700, c: C }) + text(234, 22, b, { s: 14, w: 700, c: C2 })
      + (na !== undefined ? text(94, 100, na, { s: 18, w: 700 }) : '') + (nb !== undefined ? text(226, 100, nb, { s: 18, w: 700 }) : '') + (nab !== undefined ? text(160, 100, nab, { s: 18, w: 700 }) : '')
      + (out !== undefined ? text(296, 186, out, { s: 16, w: 700, c: M }) : ''), `Diagrama de ${a} y ${b}`);
  },

  /** Circuito dibujado desde una expresión lógica. on = valores de las entradas. */
  circuit({ expr, on = {} }) {
    const leaves = []; const walk = (e, d) => {
      if (typeof e === 'string') { const n = { leaf: e, d, y: 34 + leaves.length * 52 }; leaves.push(n); return n; }
      const kids = e.slice(1).map((k) => walk(k, d + 1));
      return { op: e[0], kids, d, y: kids.reduce((s, k) => s + k.y, 0) / kids.length, v: evalExpr(e, on) };
    };
    const root = walk(expr, 0);
    const depth = (n) => (n.kids ? 1 + Math.max(...n.kids.map(depth)) : 0);
    const D = depth(root); const H = leaves.length * 52 + 16;
    const X = (n) => (n.leaf ? 28 : 238 - n.d * Math.min(84, 186 / Math.max(1, D)));
    const names = { and: 'Y', or: 'O', not: 'NO', xor: 'XO', nand: 'NY', nor: 'NO·O' };
    const val = (n) => (n.leaf ? !!on[n.leaf] : n.v);
    let wires = ''; let boxes = '';
    const draw = (n) => {
      const x = X(n);
      if (n.leaf) { boxes += circ(x, n.y, 17, val(n) ? C : S, val(n) ? C : L) + text(x, n.y + 1, n.leaf, { s: 14, w: 700, c: val(n) ? '#0E0D0C' : T }); return; }
      for (const k of n.kids) { const kx = X(k) + (k.leaf ? 17 : 22); const mx = x - 34; wires += path(`M${kx} ${r1(k.y)}H${Math.max(kx + 4, mx)}V${r1(n.y + (k.y - n.y) * 0.18)}H${x - 20}`, val(k) ? C : L, 3); draw(k); }
      boxes += rect(x - 22, n.y - 18, 44, 36, BG, 9, val(n) ? C : M) + text(x, n.y + 1, names[n.op], { s: n.op === 'nor' ? 10 : 14, w: 700, c: val(n) ? C : T });
    };
    draw(root);
    const out = val(root); const rx = X(root) + (root.leaf ? 17 : 22);
    wires += line(rx, root.y, 288, root.y, out ? C : L, 3);
    boxes += (out ? circ(298, root.y, 20, soft(C, 30)) : '') + circ(298, root.y, 12, out ? C : S, out ? C : L);
    return svg(320, H, wires + boxes, `Circuito: ${exprText(expr)}. La luz está ${out ? 'encendida' : 'apagada'}`);
  },

  /** Grafo: nodes [{ id, x, y }] en 0..100, edges [[a, b, peso]] */
  graph({ nodes, edges, path: route = [], colors = {}, hot = [] }) {
    const by = Object.fromEntries(nodes.map((n) => [n.id, n])); const X = (n) => 26 + n.x * 2.68; const Y = (n) => 24 + n.y * 1.9;
    const used = new Set(route.slice(1).flatMap((b, i) => [`${route[i]}-${b}`, `${b}-${route[i]}`]));
    let s = '';
    for (const [a, b, w] of edges) {
      const on = used.has(`${a}-${b}`) || hot.some((h) => (h[0] === a && h[1] === b) || (h[0] === b && h[1] === a));
      const mx = (X(by[a]) + X(by[b])) / 2; const my = (Y(by[a]) + Y(by[b])) / 2;
      s += line(X(by[a]), Y(by[a]), X(by[b]), Y(by[b]), on ? C : L, on ? 5 : 3);
      if (w !== undefined) s += circ(mx, my, 11, BG, 'none') + text(mx, my + 1, w, { s: 13, w: 700, c: on ? C : M });
    }
    for (const n of nodes) { const on = route.includes(n.id); const f = colors[n.id] || (on ? C : S); s += circ(X(n), Y(n), 18, f, on ? C : L) + text(X(n), Y(n) + 1, n.label ?? n.id, { s: 14, w: 700, c: colors[n.id] || on ? '#0E0D0C' : T }); }
    return svg(320, 238, s, 'Grafo');
  },

  code({ src }) { return `<pre class="fig-code"><code>${esc(src).replace(/\b(for|in|if|else|elif|while|def|return|and|or|not|range|print|len|True|False)\b/g, '<b>$1</b>').replace(/(#.*)$/gm, '<i>$1</i>')}</code></pre>`; },

  table({ head, rows, hl }) {
    return `<div class="fig-table"><table>${head ? `<thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((r, i) => `<tr class="${hl === i ? 'hl' : ''}">${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  },

  big({ t, sub }) { return `<div class="fig-big"><strong>${esc(t)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`; },

  coins({ seq }) {
    const z = Math.min(46, 312 / seq.length); const x0 = (320 - z * seq.length) / 2;
    return svg(320, z + 4, [...seq].map((c, i) => circ(x0 + i * z + z / 2, z / 2 + 2, z / 2 - 3, c === 'C' ? C : c === '?' ? 'none' : S, c === 'C' ? C : M) + text(x0 + i * z + z / 2, z / 2 + 3, c === '?' ? '?' : c, { s: z * 0.4, w: 700, c: c === 'C' ? '#0E0D0C' : T })).join(''), `Monedas: ${seq}`);
  },

  dice({ vals }) {
    const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] };
    const x0 = (320 - vals.length * 72) / 2;
    return svg(320, 70, vals.map((v, i) => rect(x0 + i * 72 + 6, 5, 60, 60, C, 12) + (P[v] || []).map(([a, b]) => circ(x0 + i * 72 + 20 + a * 16, 19 + b * 16, 5.5, '#0E0D0C')).join('')).join(''), `Dados: ${vals.join(' y ')}`);
  },

  /** Caja con partículas: k a la izquierda de n, con pared opcional. */
  gas({ n, left, wall = false, hot = 0 }) {
    let s = rect(10, 6, 300, 128, S, 10, L); let a = 0; let b = 0;
    for (let i = 0; i < n; i++) {
      const isL = i < left; const k = isL ? a++ : b++;
      const x = (isL ? 26 : 176) + ((k * 47) % 118); const y = 24 + ((k * 61 + (isL ? 0 : 19)) % 96);
      s += circ(x, y, 6, (hot ? isL : false) ? 'var(--bad)' : hot ? C2 : C);
    }
    s += line(160, 8, 160, 132, wall ? T : L, wall ? 4 : 1.5, wall ? '' : 'stroke-dasharray="4 6"');
    return svg(320, 140, s, `${left} partículas a la izquierda y ${n - left} a la derecha`);
  },

  /** Histograma con el hueco k destacado. */
  hist({ vals, hl = [], labels }) {
    const m = Math.max(...vals, 1); const bw = 304 / vals.length; let s = line(8, 126, 312, 126, M, 2);
    vals.forEach((v, i) => { const h = (v / m) * 108; s += rect(8 + i * bw + 1, 126 - h, bw - 2, h, hl.includes(i) ? C2 : C, 2) + (labels ? text(8 + i * bw + bw / 2, 139, labels[i] ?? '', { s: 10, c: M }) : ''); });
    return svg(320, 148, s, `Histograma: ${vals.map((v) => fmt(v)).join(', ')}`);
  },

  /** Tiro: rampa o proyectil. */
  shot({ v, ang, g = 9.8, target, max = 60 }) {
    const a = (ang * Math.PI) / 180; const k = 296 / max; const R = (v * v * Math.sin(2 * a)) / g; let d = '';
    const tf = (2 * v * Math.sin(a)) / g;
    for (let i = 0; i <= 40; i++) { const t = (tf * i) / 40; d += `${i ? 'L' : 'M'}${r1(12 + v * Math.cos(a) * t * k)} ${r1(160 - (v * Math.sin(a) * t - (g * t * t) / 2) * k)}`; }
    let s = line(4, 160, 316, 160, M, 3) + path(d, C, 3, 'none', 'stroke-dasharray="1 7"') + circ(Math.min(314, 12 + R * k), 160, 6, C);
    s += line(12, 160, 12 + 34 * Math.cos(a), 160 - 34 * Math.sin(a), T, 7);
    if (target !== undefined) s += rect(12 + target * k - 9, 146, 18, 14, C2, 3) + text(12 + target * k, 176, `${target} m`, { s: 12, c: M });
    return svg(320, 188, s, `Tiro a ${ang} grados que llega a ${fmt(R, 0)} metros`);
  },

  /** Fuerzas sobre una caja: { l, r } en newtons. */
  forces({ l = 0, r = 0, up = 0, down = 0, label = '' }) {
    const k = 2.2; const arrow = (x1, y1, x2, y2, c) => FIGS.draw({ els: [['arrow', x1, y1, x2, y2, c, 4]] }).replace(/^<svg[^>]*>|<\/svg>$/g, '');
    let s = line(10, 136, 310, 136, M, 3) + rect(128, 72, 64, 62, S, 8, L) + text(160, 104, label, { s: 14, w: 700 });
    if (r) s += arrow(194, 102, 200 + r * k, 102, 'c') + text(200 + (r * k) / 2, 86, `${r} N`, { s: 13, w: 700, c: C });
    if (l) s += arrow(126, 102, 120 - l * k, 102, 'c2') + text(120 - (l * k) / 2, 86, `${l} N`, { s: 13, w: 700, c: C2 });
    if (up) s += arrow(160, 70, 160, 66 - up * 1.1, 'c2') + text(188, 60 - up * 0.5, `${up} N`, { s: 13, w: 700, c: C2 });
    if (down) s += arrow(160, 136, 160, 140 + down * 1.1, 'c') + text(188, 150 + down * 0.5, `${down} N`, { s: 13, w: 700, c: C });
    return svg(320, down ? 190 : 150, s, `Fuerzas: ${l} N a la izquierda y ${r} N a la derecha`);
  },

  /** Átomo de Bohr: p protones, n neutrones, e electrones por capas. */
  atom({ p, n = 0, e, name = '' }) {
    const cap = [2, 8, 8, 18]; let left = e ?? p; let s = '';
    const shells = []; for (const c of cap) { if (left <= 0) break; shells.push(Math.min(left, c)); left -= c; }
    shells.forEach((k, i) => { const R = 40 + i * 24; s += circ(120, 110, R, 'none', L, 1.5); for (let j = 0; j < k; j++) { const a = (j / k) * 2 * Math.PI - Math.PI / 2; s += circ(120 + R * Math.cos(a), 110 + R * Math.sin(a), 5.5, C2); } });
    s += circ(120, 110, 25, soft(C, 40), C) + text(120, 104, `${p} p⁺`, { s: 12, w: 700 }) + text(120, 119, `${n} n`, { s: 12, w: 700 });
    if (name) s += text(262, 60, name, { s: 30, w: 700, c: C });
    s += text(262, 96, `${p} protones`, { s: 12, c: M }) + text(262, 114, `${n} neutrones`, { s: 12, c: M }) + text(262, 132, `${e ?? p} electrones`, { s: 12, c: M });
    return svg(320, 220, s, `Átomo con ${p} protones, ${n} neutrones y ${e ?? p} electrones`);
  },

  punnett({ a, b, hide = false }) {
    const g = (x, y) => [x, y].sort((m, n) => (m.toUpperCase() === n.toUpperCase() ? (m < n ? -1 : 1) : m.localeCompare(n))).join('');
    let s = '';
    [0, 1].forEach((i) => { s += text(130 + i * 70, 22, a[i], { s: 20, w: 700, c: C }) + text(72, 74 + i * 70, b[i], { s: 20, w: 700, c: C2 }); });
    [0, 1].forEach((i) => [0, 1].forEach((j) => { const t = g(a[i], b[j]); const dom = /[A-ZÁÉ]/.test(t); s += rect(97 + i * 70, 41 + j * 70, 66, 66, hide ? S : dom ? soft(C, 40) : S, 8, L) + text(130 + i * 70, 75 + j * 70, hide ? '?' : t, { s: 20, w: 700 }); }));
    return svg(320, 184, s, `Cruce de ${a} con ${b}`);
  },

  /** Fase de la Luna: ang = grados recorridos desde la luna nueva. */
  moon({ ang, orbit = true }) {
    const a = ((ang % 360) + 360) % 360; const R = 40; const lit = (1 - Math.cos((a * Math.PI) / 180)) / 2; const wax = a <= 180;
    const k = R * Math.cos((a * Math.PI) / 180); const cx = orbit ? 250 : 160;
    const right = `M${cx} ${100 - R}A${R} ${R} 0 0 1 ${cx} ${100 + R}A${r1(Math.abs(k))} ${R} 0 0 ${k > 0 ? 0 : 1} ${cx} ${100 - R}Z`;
    let s = circ(cx, 100, R, '#2B2824', L) + `<g ${wax ? '' : `transform="rotate(180 ${cx} 100)"`}>${lit > 0.005 ? path(right, 'none', 0, '#F4EBD6') : ''}</g>`;
    if (orbit) {
      const ox = 100; const rad = ((180 + a) * Math.PI) / 180; const mx = ox + 58 * Math.cos(rad); const my = 100 - 58 * Math.sin(rad);
      s += circ(ox, 100, 58, 'none', L, 1.5) + circ(ox, 100, 15, C2) + text(ox, 128, 'Tierra', { s: 11, c: M });
      s += circ(mx, my, 9, '#3a3631', L) + path(`M${r1(mx)} ${r1(my - 9)}A9 9 0 0 0 ${r1(mx)} ${r1(my + 9)}Z`, 'none', 0, '#F4EBD6');
      for (const y of [70, 100, 130]) s += path(`M4 ${y}H22M17 ${y - 4}L22 ${y}L17 ${y + 4}`, 'var(--amber)', 2.5);
      s += text(14, 48, 'Sol', { s: 11, c: M }) + text(250, 160, 'Vista desde la Tierra', { s: 11, c: M });
    }
    return svg(320, 200, s, `Luna iluminada al ${Math.round(lit * 100)} %`);
  },

  /** Red de capas: layers = [2, 3, 1]; vals opcional por capa. */
  net({ layers, vals = [], hl = [] }) {
    const X = (i) => 34 + (i * 252) / Math.max(1, layers.length - 1); const Y = (i, k) => 100 + (k - (layers[i] - 1) / 2) * Math.min(48, 180 / layers[i]);
    let s = '';
    layers.slice(1).forEach((n, i) => { for (let a = 0; a < layers[i]; a++) for (let b = 0; b < n; b++) s += line(X(i), Y(i, a), X(i + 1), Y(i + 1, b), hl.includes(i) ? C : L, 1.5); });
    layers.forEach((n, i) => { for (let k = 0; k < n; k++) { const v = vals[i]?.[k]; s += circ(X(i), Y(i, k), 16, i === 0 ? S : i === layers.length - 1 ? C : soft(C, 45), i === 0 ? L : C) + (v !== undefined ? text(X(i), Y(i, k) + 1, v, { s: 11, w: 700, c: i === layers.length - 1 ? '#0E0D0C' : T }) : ''); } });
    return svg(320, 200, s, `Red con capas de ${layers.join(', ')} neuronas`);
  },

  /** Una neurona: entradas × pesos + sesgo, y si se activa. */
  neuron({ x, w, b = 0 }) {
    const z = x.reduce((n, v, i) => n + v * w[i], 0) + b; const on = z > 0; const H = 60 + x.length * 46; let s = '';
    x.forEach((v, i) => { const y = 34 + i * 46 + (x.length === 1 ? 20 : 0); s += line(42, y, 176, H / 2, w[i] >= 0 ? C : 'var(--bad)', Math.max(1, Math.min(9, Math.abs(w[i]) * 2.2))) + circ(28, y, 16, S, L) + text(28, y + 1, fmt(v), { s: 13, w: 700 }) + text(94, y + (H / 2 - y) * 0.36 - 12, `×${fmt(w[i], 1)}`, { s: 12, c: M }); });
    s += circ(196, H / 2, 32, on ? C : S, on ? C : L) + text(196, H / 2 - 5, fmt(z, 1), { s: 16, w: 700, c: on ? '#0E0D0C' : T }) + text(196, H / 2 + 12, `sesgo ${fmt(b, 1)}`, { s: 9, c: on ? '#0E0D0C' : M });
    s += line(230, H / 2, 262, H / 2, on ? C : L, 3) + text(290, H / 2, on ? 'Sí' : 'No', { s: 18, w: 700, c: on ? C : M });
    return svg(320, H, s, `Neurona con resultado ${fmt(z, 1)}`);
  },

  /** Puntos de dos clases y una frontera y = m x + b. */
  classes({ a, b, m, n }) {
    const pts = [...a.map(([x, y]) => ({ x, y, c: 'c' })), ...b.map(([x, y]) => ({ x, y, c: 'c2' }))];
    return FIGS.plane({ x: [0, 10], y: [0, 10], h: 250, noNums: true, pts, fns: m === undefined ? [] : [{ f: (x) => m * x + n, c: 't' }] });
  },

  /** Crecimiento compuesto frente a simple. */
  growth({ p = 1000, r, years, add = 0, simple = false }) {
    const f = (t) => p * (1 + r) ** t + (r ? add * (((1 + r) ** t - 1) / r) : add * t); const top = f(years) * 1.1;
    return FIGS.plane({ x: [0, years], y: [0, top], h: 230, xl: 'años', yl: '€', fns: [{ f }, ...(simple ? [{ f: (t) => p * (1 + r * t) + add * t, c: 'c2', dash: 1 }] : [])], pts: [{ x: years, y: f(years), label: `${fmt(f(years), 0)} €` }] });
  },

  /** Ángulo o sector de un círculo. */
  angle({ deg, r = 78 }) {
    const a = (deg * Math.PI) / 180;
    return svg(320, 190, circ(160, 95, r, 'none', L, 2) + path(sector(160, 95, r, 0, deg), C, 2.5, soft(C, 35)) + line(160, 95, 160 + r, 95, T, 3) + line(160, 95, 160 + r * Math.cos(a), 95 - r * Math.sin(a), T, 3) + text(160 + 42 * Math.cos(a / 2), 95 - 42 * Math.sin(a / 2), `${fmt(deg, 0)}°`, { s: 14, w: 700 }), `Ángulo de ${deg} grados`);
  },

  /** Triángulo rectángulo con cuadrados en los lados. */
  pyth({ a, b, squares = true, q = '' }) {
    const k = Math.min(16, 112 / (a + b)); const A = a * k; const B = b * k; const x0 = squares ? 60 + A : 120; const y0 = squares ? A + B + 6 : 24 + A; const h = Math.hypot(a, b);
    const P = [[x0, y0], [x0 + B, y0], [x0, y0 - A]]; let s = '';
    if (squares) s += poly([[x0, y0], [x0 + B, y0], [x0 + B, y0 + B], [x0, y0 + B]], soft(C2, 30), C2, 2) + poly([[x0, y0], [x0, y0 - A], [x0 - A, y0 - A], [x0 - A, y0]], soft(C2, 30), C2, 2) + poly([[x0 + B, y0], [x0, y0 - A], [x0 + A, y0 - A - B], [x0 + A + B, y0 - B]], soft(C, 30), C, 2);
    s += poly(P, S, T, 3);
    const lab = (x, y, t) => text(x, y, t, { s: 14, w: 700 });
    s += squares ? lab(x0 + B / 2, y0 + B / 2, fmt(b * b)) + lab(x0 - A / 2, y0 - A / 2, fmt(a * a)) + lab(x0 + (A + B) / 2, y0 - (A + B) / 2, q || fmt(h * h)) : lab(x0 + B / 2, y0 + 16, fmt(b)) + lab(x0 - 14, y0 - A / 2, fmt(a)) + lab(x0 + B / 2 + 16, y0 - A / 2 - 10, q || fmt(h));
    const H = y0 + (squares ? B : 20) + 8;
    return svg(320, Math.max(150, H), s, `Triángulo rectángulo de catetos ${a} y ${b}`);
  },

  /** Laberinto del robot, con la posición tras cada paso. */
  maze({ map, at = null, dir = 0, got = [] }) {
    const R = map.length; const K = map[0].length; const z = Math.min(46, 312 / K); const x0 = (320 - K * z) / 2; let s = '';
    let pos = at;
    map.forEach((row, y) => [...row].forEach((ch, x) => {
      const px = x0 + x * z; const py = y * z;
      s += rect(px + 1.5, py + 1.5, z - 3, z - 3, ch === '#' ? L : S, 5);
      if (ch === 'G') s += circ(px + z / 2, py + z / 2, z * 0.28, 'none', C, 3) + circ(px + z / 2, py + z / 2, z * 0.1, C);
      if (ch === '*' && !got.includes(`${x},${y}`)) s += poly([[px + z / 2, py + z * 0.26], [px + z * 0.7, py + z / 2], [px + z / 2, py + z * 0.74], [px + z * 0.3, py + z / 2]], C2, C2, 1);
      if (ch === 'S' && !pos) pos = [x, y];
    }));
    if (pos) { const cx = x0 + pos[0] * z + z / 2; const cy = pos[1] * z + z / 2; const q = z * 0.3; s += `<g class="bot" transform="translate(${r1(cx)} ${r1(cy)}) rotate(${dir * 90})">${rect(-q, -q, 2 * q, 2 * q, 'var(--amber)', 6)}${path(`M${r1(q * 0.15)} ${r1(-q * 0.45)}L${r1(q * 0.65)} 0L${r1(q * 0.15)} ${r1(q * 0.45)}`, '#0E0D0C', 3)}</g>`; }
    return svg(320, R * z, s, 'Tablero del robot');
  },

  wave({ amp = 1, freq = 2, phase = 0, second }) {
    const tr = (a, f, ph = 0) => { let d = ''; for (let i = 0; i <= 160; i++) d += `${i ? 'L' : 'M'}${i * 2} ${r1(70 - Math.sin((i / 160) * f * 2 * Math.PI + ph) * a * 50)}`; return d; };
    return svg(320, 140, line(0, 70, 320, 70, L, 1.5) + (second ? path(tr(second.amp, second.freq, second.phase), C2, 2.5) : '') + path(tr(amp, freq, phase), C, 3), 'Onda');
  },
};

export function sideText({ x, n }) {
  const a = x ? `${x === 1 ? '' : x}x` : '';
  return a && n ? `${a} + ${n}` : a || String(n);
}

/** Dibuja una figura descrita como [nombre, datos]. */
export function figure(spec) {
  if (!spec) return '';
  const [name, props = {}] = spec;
  return FIGS[name] ? FIGS[name](props) : '';
}
