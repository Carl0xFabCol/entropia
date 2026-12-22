// Reglas de los problemas: cómo se comprueba cada tipo, cuál es su solución y si está bien formado.
// Sin DOM: lo usan el reproductor, los tests del contenido y las lecciones que crea la IA.
import { evalExpr } from './figures.js';

export const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** «3,5», «1/2», «-4», «1.200» o «25 %» a número. null si no se entiende. */
export function parseNum(raw) {
  let s = String(raw ?? '').trim().replace(/[€%°\s]/g, '').replace('−', '-');
  if (!s) return null;
  const f = s.match(/^(-?\d+)\/(\d+)$/);
  if (f) return Number(f[2]) ? Number(f[1]) / Number(f[2]) : null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

// ——— Robot ———
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const progSize = (p) => p.reduce((n, b) => n + 1 + (Array.isArray(b) ? progSize(b[b.length - 1]) : 0), 0);

/**
 * Ejecuta un programa: 'F' avanza, 'L' y 'R' giran, ['rep', n, […]], ['if', […]] (si hay pared delante)
 * y ['while', […]] (hasta llegar a la meta). Devuelve los pasos para animarlo.
 */
export function runRobot(map, prog, maxSteps = 200) {
  let x = 0; let y = 0; let d = 0;
  map.forEach((r, j) => { const i = r.indexOf('S'); if (i >= 0) { x = i; y = j; } });
  const gems = map.join('').split('*').length - 1;
  const got = [];
  const trace = [{ x, y, d, got: [] }];
  const at = (i, j) => map[j]?.[i] ?? '#';
  const state = { crash: false, tooLong: false };
  const atGoal = () => at(x, y) === 'G';
  const run = (list) => {
    for (const b of list) {
      if (state.crash || state.tooLong) return;
      if (trace.length > maxSteps) { state.tooLong = true; return; }
      if (b === 'L') { d = (d + 3) % 4; trace.push({ x, y, d, got: [...got] }); }
      else if (b === 'R') { d = (d + 1) % 4; trace.push({ x, y, d, got: [...got] }); }
      else if (b === 'F') {
        const nx = x + DIRS[d][0]; const ny = y + DIRS[d][1];
        if (at(nx, ny) === '#') { state.crash = true; trace.push({ x, y, d, got: [...got], crash: true }); return; }
        x = nx; y = ny;
        if (at(x, y) === '*' && !got.includes(`${x},${y}`)) got.push(`${x},${y}`);
        trace.push({ x, y, d, got: [...got] });
      } else if (b[0] === 'rep') for (let i = 0; i < b[1]; i++) run(b[2]);
      else if (b[0] === 'if') { if (at(x + DIRS[d][0], y + DIRS[d][1]) === '#') run(b[1]); }
      else if (b[0] === 'while') {
        let guard = 0;
        while (!atGoal() && !state.crash && !state.tooLong && guard++ < 100) { const before = trace.length; run(b[1]); if (trace.length === before) { state.tooLong = true; break; } }
      }
    }
  };
  run(prog);
  return { trace, crash: state.crash, tooLong: state.tooLong, goal: atGoal(), gems: got.length, allGems: got.length === gems, ok: !state.crash && !state.tooLong && atGoal() && got.length === gems };
}

// ——— Grafos ———
const joined = (edges, a, b) => edges.find((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
export function pathCost(step, route) {
  let n = 0;
  for (let i = 1; i < route.length; i++) { const e = joined(step.edges, route[i - 1], route[i]); if (!e) return Infinity; n += e[2] ?? 1; }
  return n;
}
export function shortest(step) {
  const dist = { [step.from]: 0 }; const prev = {}; const open = new Set(step.nodes.map((n) => n.id));
  while (open.size) {
    const u = [...open].sort((a, b) => (dist[a] ?? Infinity) - (dist[b] ?? Infinity))[0];
    open.delete(u);
    if (dist[u] === undefined) break;
    for (const e of step.edges) {
      const v = e[0] === u ? e[1] : e[1] === u ? e[0] : null;
      if (v && dist[u] + (e[2] ?? 1) < (dist[v] ?? Infinity)) { dist[v] = dist[u] + (e[2] ?? 1); prev[v] = u; }
    }
  }
  const route = [step.to];
  while (route[0] !== step.from && prev[route[0]]) route.unshift(prev[route[0]]);
  return { cost: dist[step.to], route };
}
export const usesAllEdges = (step, route) => {
  const left = step.edges.map((e) => [e[0], e[1]].sort().join('~'));
  for (let i = 1; i < route.length; i++) { const k = left.indexOf([route[i - 1], route[i]].sort().join('~')); if (k < 0) return false; left.splice(k, 1); }
  return !left.length;
};
export function eulerRoute(step) {
  const go = (route) => {
    if (route.length === step.edges.length + 1) return usesAllEdges(step, route) ? route : null;
    const used = route.slice(1).map((b, i) => [route[i], b].sort().join('~'));
    for (const e of step.edges) {
      const u = route[route.length - 1]; const v = e[0] === u ? e[1] : e[1] === u ? e[0] : null;
      if (!v || used.includes([u, v].sort().join('~'))) continue;
      const r = go([...route, v]);
      if (r) return r;
    }
    return null;
  };
  for (const n of step.nodes) { const r = go([n.id]); if (r) return r; }
  return null;
}
export function colorGraph(step) {
  const ids = step.nodes.map((n) => n.id); const out = {};
  const go = (i) => {
    if (i === ids.length) return true;
    for (let c = 0; c < step.k; c++) {
      if (step.edges.some((e) => (e[0] === ids[i] && out[e[1]] === c) || (e[1] === ids[i] && out[e[0]] === c))) continue;
      out[ids[i]] = c;
      if (go(i + 1)) return true;
      delete out[ids[i]];
    }
    return false;
  };
  return go(0) ? out : null;
}

// ——— Veraces y mentirosos ———
/** says[i](r): lo que afirma la persona i, con r = quién dice la verdad. Todas las soluciones posibles. */
export function rolesSolutions(step) {
  const n = step.says.length; const out = [];
  for (let m = 0; m < 2 ** n; m++) {
    const r = Array.from({ length: n }, (_, i) => !!(m & (1 << i)));
    if (step.says.every((f, i) => f(r) === r[i])) out.push(r);
  }
  return out;
}

const switchesSolution = (step) => {
  const ks = step.inputs;
  for (let m = 0; m < 2 ** ks.length; m++) { const v = Object.fromEntries(ks.map((k, i) => [k, !!(m & (1 << i))])); if (evalExpr(step.expr, v) === (step.goal ?? true)) return v; }
  return null;
};

// ——— Tipos ———
const near = (a, b, tol) => Math.abs(a - b) <= tol + 1e-9;

/**
 * Cada tipo: check(step, value) → true/false o { ok, msg }; solution(step) → valor correcto;
 * text(step) → respuesta en palabras. Los de tipo libre (info, sim) no se corrigen.
 */
export const KINDS = {
  info: { free: true, check: () => true, solution: () => null, text: () => '' },
  sim: { free: true, check: (s, v) => (v || 0) >= (s.min || 1), solution: (s) => s.min || 1, text: () => '' },
  pick: { check: (s, v) => ({ ok: v === s.a, msg: v === s.a ? '' : s.fb?.[v] }), solution: (s) => s.a, text: (s) => optText(s.opts[s.a]) },
  multi: { check: (s, v) => eq([...(v || [])].sort(), [...s.a].sort()), solution: (s) => s.a, text: (s) => s.a.map((i) => optText(s.opts[i])).join(', ') },
  num: {
    check: (s, v) => { const n = parseNum(v); return n === null ? { ok: false, msg: 'Escribe un número.' } : { ok: near(n, s.a, s.tol || 0), msg: s.fb?.(n) }; },
    solution: (s) => String(Math.round(s.a * 1000) / 1000).replace('.', ','),
    text: (s) => `${String(Math.round(s.a * 1000) / 1000).replace('.', ',')}${s.unit ? ` ${s.unit}` : ''}`,
  },
  slide: { check: (s, v) => !!s.goal(v), solution: (s) => s.sol, text: (s) => s.vars.map((x) => `${x.label || x.k} = ${String(Math.round(s.sol[x.k] * 100) / 100).replace('.', ',')}${x.unit || ''}`).join(', ') },
  order: { check: (s, v) => eq(v, s.items), solution: (s) => s.items, text: (s) => s.items.join(' → ') },
  match: { check: (s, v) => s.pairs.every((p, i) => v?.[i] !== undefined && s.pairs[v[i]][1] === p[1]), solution: (s) => s.pairs.map((_, i) => i), text: (s) => s.pairs.map((p) => `${p[0]} – ${p[1]}`).join('; ') },
  sort: { check: (s, v) => s.items.every((it, i) => v?.[i] === it[1]), solution: (s) => s.items.map((i) => i[1]), text: (s) => s.groups.map((g, k) => `${g}: ${s.items.filter((i) => i[1] === k).map((i) => i[0]).join(', ')}`).join('. ') },
  fill: { check: (s, v) => [s.a, ...(s.alts || [])].some((a) => eq(a, v)), solution: (s) => s.a, text: (s) => { let i = 0; return s.text.replace(/___/g, () => s.a[i++]); } },
  cells: { check: (s, v) => (Array.isArray(s.a) ? eq([...v].sort((a, b) => a - b), [...s.a].sort((a, b) => a - b)) : v.length === s.a), solution: (s) => (Array.isArray(s.a) ? s.a : Array.from({ length: s.a }, (_, i) => i)), text: (s) => (Array.isArray(s.a) ? 'las casillas marcadas' : `${s.a} casillas`) },
  balance: {
    check: (s, v) => !!v && ((v.l.x === 1 && !v.l.n && !v.r.x) || (v.r.x === 1 && !v.r.n && !v.l.x)),
    solution: (s) => ({ l: { x: 1, n: 0 }, r: { x: 0, n: (s.r.n - s.l.n) / (s.l.x - s.r.x) } }),
    text: (s) => `x = ${(s.r.n - s.l.n) / (s.l.x - s.r.x)}`,
  },
  switches: { check: (s, v) => evalExpr(s.expr, v) === (s.goal ?? true), solution: switchesSolution, text: (s) => Object.entries(switchesSolution(s)).map(([k, on]) => `${k} ${on ? 'encendido' : 'apagado'}`).join(', ') },
  path: {
    check: (s, v) => {
      if (!v || v[0] !== s.from || v[v.length - 1] !== s.to) return { ok: false, msg: `La ruta tiene que ir de ${s.from} a ${s.to}.` };
      const c = pathCost(s, v); const b = shortest(s).cost;
      return { ok: c <= b, msg: c > b ? `Tu ruta cuesta ${c}. Hay una más barata.` : '' };
    },
    solution: (s) => shortest(s).route, text: (s) => `${shortest(s).route.join(' → ')} (coste ${shortest(s).cost})`,
  },
  euler: { check: (s, v) => !!v && usesAllEdges(s, v), solution: eulerRoute, text: (s) => eulerRoute(s).join(' → ') },
  color: { check: (s, v) => s.nodes.every((n) => v?.[n.id] !== undefined) && s.edges.every((e) => v[e[0]] !== v[e[1]]), solution: colorGraph, text: (s) => `con ${s.k} colores basta` },
  robot: {
    check: (s, v) => {
      const r = runRobot(s.map, v || []);
      const msg = r.crash ? 'El robot ha chocado con una pared.' : r.tooLong ? 'El programa no termina nunca.' : !r.goal ? 'El robot no ha llegado a la meta.' : !r.allGems ? 'Faltan gemas por recoger.' : progSize(v) > s.max ? `Funciona, pero usa ${progSize(v)} bloques y el máximo es ${s.max}.` : '';
      return { ok: !msg, msg };
    },
    solution: (s) => s.sol, text: (s) => `se puede con ${progSize(s.sol)} bloques`,
  },
  roles: { check: (s, v) => eq(v, rolesSolutions(s)[0]), solution: (s) => rolesSolutions(s)[0], text: (s) => rolesSolutions(s)[0].map((t, i) => `${s.who[i]}: ${t ? (s.labels?.[0] || 'veraz') : (s.labels?.[1] || 'mentiroso')}`).join(', ') },
  point: { check: (s, v) => !!v && (s.ok ? s.ok(v.x, v.y) : near(v.x, s.a[0], 0) && near(v.y, s.a[1], 0)), solution: (s) => ({ x: s.a[0], y: s.a[1] }), text: (s) => `(${s.a.map((n) => String(n).replace('.', ',')).join('; ')})` },
  bits: { check: (s, v) => bitsValue(v) === s.a, solution: (s) => Array.from({ length: s.n }, (_, i) => (s.a >> (s.n - 1 - i)) & 1), text: (s) => s.a.toString(2).padStart(s.n, '0') },
  game: { check: (s, v) => v === true, solution: () => true, text: () => '' },
};
export const bitsValue = (v) => (v || []).reduce((n, b) => n * 2 + (b ? 1 : 0), 0);
export const optText = (o) => (typeof o === 'string' ? o.replace(/`|[*][*]/g, '') : o?.t || (o?.fig ? 'la figura marcada' : ''));

export function check(step, value) {
  const r = KINDS[step.t].check(step, value);
  return typeof r === 'object' ? { ok: !!r.ok, msg: r.msg || '' } : { ok: !!r, msg: '' };
}
export const isGraded = (step) => !KINDS[step.t].free;
export const solution = (step) => KINDS[step.t].solution(step);
export const solutionText = (step) => KINDS[step.t].text(step);

/** Problemas de forma de un paso; lista vacía si está bien. */
export function problemsIn(step) {
  const e = [];
  if (!step || !KINDS[step.t]) return [`tipo desconocido: ${step?.t}`];
  if (step.t === 'info') { if (!step.md) e.push('info sin texto'); return e; }
  if (!step.q) e.push('sin pregunta');
  if (isGraded(step) && step.t !== 'game' && !step.why) e.push('sin explicación');
  if (['pick', 'multi'].includes(step.t)) {
    if (!Array.isArray(step.opts) || step.opts.length < 2) e.push('pocas opciones');
    else if (new Set(step.opts.map((o) => (typeof o === 'string' ? o : JSON.stringify([o.t, o.fig], (k, v) => (typeof v === 'function' ? String(v) : v))))).size !== step.opts.length) e.push('opciones repetidas');
  }
  if (step.t === 'num' && !Number.isFinite(step.a)) e.push('respuesta no numérica');
  if (step.t === 'fill' && (step.text.split('___').length - 1) !== step.a.length) e.push('huecos y respuestas no cuadran');
  if (step.t === 'roles' && rolesSolutions(step).length !== 1) e.push(`tiene ${rolesSolutions(step).length} soluciones`);
  if (step.t === 'path' && !Number.isFinite(shortest(step).cost)) e.push('no hay camino');
  if (step.t === 'balance') { const x = (step.r.n - step.l.n) / (step.l.x - step.r.x); if (!Number.isInteger(x) || x <= 0) e.push('x no es un entero positivo'); }
  if (e.length || !isGraded(step)) return e;
  const sol = solution(step);
  if (sol === null || sol === undefined) e.push('sin solución');
  else if (!check(step, sol).ok) e.push('su propia solución no pasa');
  return e;
}
