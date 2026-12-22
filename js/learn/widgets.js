// Piezas interactivas: cada tipo de problema se monta en su hueco y devuelve
// { get, set, lock, ready }. Todo se puede hacer con toques; arrastrar es un extra.
import { figure, planeScale, fmt, sideText } from './figures.js';
import { evalExpr } from './figures.js';
import { runRobot, progSize, bitsValue, optText } from './checks.js';
import { SIMS } from './sims.js';
import { GAMES } from './games.js';
import { md, inline, esc } from './text.js';
import { flip, glide } from './motion.js';

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const on = (host, sel, fn, type = 'click') => host.addEventListener(type, (e) => { const t = e.target.closest(sel); if (t && host.contains(t) && !t.disabled) fn(t, e); });
const optHtml = (o) => (typeof o === 'string' ? `<span>${inline(o)}</span>` : `${o.fig ? figure(o.fig) : ''}${o.t ? `<span>${inline(o.t)}</span>` : ''}`);
const NODE_COLORS = ['#FFC24A', '#7CC4FF', '#FF8FB8', '#8BE0B0'];

/** Orden al azar que no coincide con el correcto. */
function scramble(n, rand) {
  const base = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < 8; k++) { const s = rand.shuffle(base); if (n < 2 || s.some((v, i) => v !== i)) return s; }
  return base.reverse();
}

const W = {
  info: (host) => { host.remove(); return { get: () => true, set() {}, lock() {}, ready: () => true }; },

  pick(host, s, { change, rand }) {
    let v = null; let locked = false;
    const order = s.keep ? s.opts.map((_, i) => i) : rand.shuffle(s.opts.map((_, i) => i));
    const cards = s.opts.some((o) => typeof o !== 'string' && o.fig);
    host.innerHTML = `<div class="w-opts ${cards ? 'cards' : ''} ${!cards && s.opts.every((o) => optText(o).length < 13) ? 'short' : ''}" role="radiogroup" aria-label="Opciones">${order.map((i) => `<button type="button" class="w-opt" role="radio" aria-checked="false" data-i="${i}">${optHtml(s.opts[i])}</button>`).join('')}</div>`;
    const paint = () => host.querySelectorAll('.w-opt').forEach((b) => b.setAttribute('aria-checked', Number(b.dataset.i) === v));
    on(host, '.w-opt', (b) => { if (locked) return; v = Number(b.dataset.i); paint(); change(); });
    return {
      get: () => v, ready: () => v !== null,
      set: (x) => { v = x; paint(); },
      lock: (ok) => { locked = true; const b = host.querySelector(`[data-i="${v}"]`); b?.classList.add(ok ? 'good' : 'bad'); },
      unlock: () => { locked = false; host.querySelectorAll('.w-opt.bad').forEach((b) => { b.classList.remove('bad'); b.disabled = true; }); v = null; paint(); },
    };
  },

  multi(host, s, { change, rand }) {
    let v = []; let locked = false;
    host.innerHTML = `<p class="w-note">Marca todas las que correspondan</p><div class="w-opts">${rand.shuffle(s.opts.map((_, i) => i)).map((i) => `<button type="button" class="w-opt multi" role="checkbox" aria-checked="false" data-i="${i}"><i class="box" aria-hidden="true"></i>${optHtml(s.opts[i])}</button>`).join('')}</div>`;
    const paint = () => host.querySelectorAll('.w-opt').forEach((b) => b.setAttribute('aria-checked', v.includes(Number(b.dataset.i))));
    on(host, '.w-opt', (b) => { if (locked) return; const i = Number(b.dataset.i); v = v.includes(i) ? v.filter((x) => x !== i) : [...v, i]; paint(); change(); });
    return { get: () => v, ready: () => v.length > 0, set: (x) => { v = [...x]; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  num(host, s, { change, submit }) {
    host.innerHTML = `<label class="w-num"><span class="sr-only">Tu respuesta</span>${s.pre ? `<b>${inline(s.pre)}</b>` : ''}<input type="text" inputmode="${s.a < 0 || s.neg ? 'text' : 'decimal'}" autocomplete="off" maxlength="12" placeholder="?" aria-label="Tu respuesta">${s.unit ? `<b>${esc(s.unit)}</b>` : ''}</label>`;
    const i = host.querySelector('input');
    i.addEventListener('input', change);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
    return { get: () => i.value, ready: () => !!i.value.trim(), set: (x) => { i.value = x; }, lock: (ok) => { i.disabled = true; i.parentElement.classList.add(ok ? 'good' : 'bad'); }, unlock: () => { i.disabled = false; i.parentElement.classList.remove('bad'); i.select(); } };
  },

  slide(host, s, { change }) {
    const v = Object.fromEntries(s.vars.map((x) => [x.k, x.v ?? x.min])); let touched = false;
    host.innerHTML = `<div class="w-live"></div>${s.out ? '<div class="w-out" aria-live="polite"></div>' : ''}<div class="w-sliders">${s.vars.map((x) => `<label class="w-slider"><span><b>${inline(x.label || x.k)}</b><output></output></span><input type="range" min="${x.min}" max="${x.max}" step="${x.step || 1}" value="${v[x.k]}" data-k="${x.k}" aria-label="${esc(optText(x.label || x.k))}"></label>`).join('')}</div>`;
    const live = host.querySelector('.w-live'); const out = host.querySelector('.w-out');
    const paint = () => {
      live.innerHTML = figure(s.live(v));
      if (out) out.innerHTML = inline(s.out(v));
      s.vars.forEach((x) => { const inp = host.querySelector(`[data-k="${x.k}"]`); inp.value = v[x.k]; inp.style.setProperty('--at', `${((v[x.k] - x.min) / (x.max - x.min)) * 100}%`); inp.closest('label').querySelector('output').textContent = x.show ? x.show(v[x.k]) : `${fmt(v[x.k])}${x.unit || ''}`; });
    };
    // Al arrastrar llegan muchos avisos por fotograma: se dibuja una sola vez.
    let wait = 0; const soon = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; paint(); }); };
    host.addEventListener('input', (e) => { const k = e.target.dataset?.k; if (!k) return; v[k] = Number(e.target.value); touched = true; soon(); change(); });
    paint();
    return { get: () => ({ ...v }), ready: () => touched, set: (x) => { Object.assign(v, x); touched = true; paint(); }, lock: () => host.querySelectorAll('input').forEach((i) => { i.disabled = true; }), unlock: () => host.querySelectorAll('input').forEach((i) => { i.disabled = false; }) };
  },

  order(host, s, { change, rand }) {
    let v = scramble(s.items.length, rand).map((i) => s.items[i]); let locked = false; let sel = null; let moved = false;
    const paint = () => flip(host, () => { host.innerHTML = `${s.ends ? `<p class="w-ends"><span>${esc(s.ends[0])}</span></p>` : ''}<ol class="w-order">${v.map((t, i) => `<li><button type="button" class="w-item ${sel === i ? 'sel' : ''}" data-i="${i}" data-f="${esc(t)}" aria-pressed="${sel === i}"><i class="grip" aria-hidden="true"></i><span>${inline(t)}</span></button></li>`).join('')}</ol>${s.ends ? `<p class="w-ends"><span>${esc(s.ends[1])}</span></p>` : ''}<p class="w-note">Arrastra, o toca dos para intercambiarlas</p>`; });
    let drag = null;
    on(host, '.w-item', (b) => {
      if (locked || drag?.done) return;
      const i = Number(b.dataset.i);
      if (sel === null) sel = i;
      else { if (sel !== i) [v[sel], v[i]] = [v[i], v[sel]]; sel = null; moved = true; }
      paint(); change();
    });
    host.addEventListener('pointerdown', (e) => { const b = e.target.closest('.w-item'); drag = b && !locked ? { i: Number(b.dataset.i), y: e.clientY, id: e.pointerId, done: false } : null; });
    host.addEventListener('pointermove', (e) => {
      if (!drag || Math.abs(e.clientY - drag.y) < 8 && !drag.done) return;
      if (!drag.done) { drag.done = true; sel = drag.i; paint(); try { host.setPointerCapture(drag.id); } catch { /* sin captura */ } }
      const rows = [...host.querySelectorAll('.w-order li')];
      let to = rows.findIndex((r) => { const q = r.getBoundingClientRect(); return e.clientY < q.top + q.height / 2; });
      if (to < 0) to = rows.length - 1; else if (to > drag.i) to -= 1;
      if (to !== drag.i) { const [x] = v.splice(drag.i, 1); v.splice(to, 0, x); drag.i = to; sel = to; moved = true; paint(); }
    });
    const end = () => { if (drag?.done) { sel = null; paint(); change(); setTimeout(() => { drag = null; }, 0); } else drag = null; };
    host.addEventListener('pointerup', end); host.addEventListener('pointercancel', end);
    paint();
    return { get: () => v, ready: () => moved, set: (x) => { v = [...x]; sel = null; moved = true; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  match(host, s, { change, rand }) {
    const right = scramble(s.pairs.length, rand); let v = {}; let sel = null; let locked = false;
    const tag = (i) => { const k = Object.keys(v).map(Number).sort((a, b) => a - b).indexOf(i); return k < 0 ? '' : `<em style="--k:${i % 6}">${i + 1}</em>`; };
    const paint = () => {
      const back = Object.fromEntries(Object.entries(v).map(([a, b]) => [b, Number(a)]));
      host.innerHTML = `<div class="w-match"><div>${s.pairs.map((p, i) => `<button type="button" class="w-item ${sel === i ? 'sel' : ''} ${i in v ? 'set' : ''}" data-l="${i}" style="--k:${i % 6}"><span>${inline(p[0])}</span>${tag(i)}</button>`).join('')}</div><div>${right.map((j) => `<button type="button" class="w-item ${j in back ? 'set' : ''}" data-r="${j}" style="--k:${(back[j] ?? 0) % 6}"><span>${inline(s.pairs[j][1])}</span>${j in back ? `<em>${back[j] + 1}</em>` : ''}</button>`).join('')}</div></div><p class="w-note">Toca una de cada lado para unirlas</p>`;
    };
    on(host, '[data-l]', (b) => { if (locked) return; const i = Number(b.dataset.l); if (i in v) { delete v[i]; sel = i; } else sel = sel === i ? null : i; paint(); change(); });
    on(host, '[data-r]', (b) => { if (locked) return; const j = Number(b.dataset.r); const old = Object.keys(v).find((k) => v[k] === j); if (old !== undefined) delete v[old]; if (sel !== null) { v[sel] = j; sel = null; const rest = s.pairs.findIndex((_, i) => !(i in v)); if (rest >= 0) sel = rest; } paint(); change(); });
    paint();
    return { get: () => ({ ...v }), ready: () => Object.keys(v).length === s.pairs.length, set: (x) => { v = Object.fromEntries(x.map((j, i) => [i, j])); sel = null; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  sort(host, s, { change, rand }) {
    const v = s.items.map(() => null); const order = rand.shuffle(s.items.map((_, i) => i)); let sel = null; let locked = false;
    const chip = (i) => `<button type="button" class="w-chip ${sel === i ? 'sel' : ''}" data-i="${i}" data-f="${i}">${inline(s.items[i][0])}</button>`;
    const paint = () => flip(host, () => {
      const pool = order.filter((i) => v[i] === null);
      if (sel === null && pool.length) sel = pool[0];
      host.innerHTML = `<div class="w-pool">${pool.map(chip).join('') || '<span class="w-note">Todo colocado. Toca una para cambiarla.</span>'}</div><div class="w-bins" style="--n:${s.groups.length}">${s.groups.map((g, k) => `<div class="w-bin" data-g="${k}" role="button" tabindex="0" aria-label="Poner en ${esc(g)}"><strong>${inline(g)}</strong><div>${order.filter((i) => v[i] === k).map(chip).join('')}</div></div>`).join('')}</div>`;
    });
    on(host, '.w-chip', (b, e) => { if (locked) return; e.stopPropagation(); const i = Number(b.dataset.i); if (v[i] !== null) { v[i] = null; } sel = i; paint(); change(); });
    const put = (b) => { if (locked || sel === null) return; v[sel] = Number(b.dataset.g); sel = null; paint(); change(); };
    host.addEventListener('click', (e) => { if (e.target.closest('.w-chip')) return; const b = e.target.closest('.w-bin'); if (b) put(b); });
    host.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.w-bin')) { e.preventDefault(); e.stopPropagation(); put(e.target); } });
    paint();
    return { get: () => [...v], ready: () => v.every((x) => x !== null), set: (x) => { x.forEach((g, i) => { v[i] = g; }); sel = null; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  fill(host, s, { change, rand }) {
    const toks = rand.shuffle([...s.a, ...(s.extra || [])]); let v = s.a.map(() => null); let locked = false; let slot = 0;
    const paint = () => flip(host, () => {
      const parts = esc(s.text).split('___');
      const body = parts.map((p, k) => (k < parts.length - 1 ? `${p}<button type="button" class="w-slot ${v[k] === null ? 'void' : ''} ${slot === k ? 'sel' : ''}" data-s="${k}" ${v[k] === null ? '' : `data-f="${v[k]}"`} aria-label="Hueco ${k + 1}${v[k] !== null ? `: ${esc(toks[v[k]])}` : ': vacío'}">${v[k] === null ? '&nbsp;' : esc(toks[v[k]])}</button>` : p)).join('');
      host.innerHTML = `<div class="w-fill ${s.mono ? 'mono' : ''}">${body}</div><div class="w-pool">${toks.map((t, j) => `<button type="button" class="w-chip ${s.mono ? 'mono' : ''}" data-j="${j}" ${v.includes(j) ? 'disabled' : `data-f="${j}"`}>${esc(t)}</button>`).join('')}</div>`;
    });
    on(host, '[data-j]', (b) => { if (locked) return; if (v[slot] !== null || slot < 0) slot = v.indexOf(null); if (slot < 0) return; v[slot] = Number(b.dataset.j); slot = v.indexOf(null); paint(); change(); });
    on(host, '[data-s]', (b) => { if (locked) return; slot = Number(b.dataset.s); v[slot] = null; paint(); change(); });
    paint();
    return { get: () => v.map((j) => (j === null ? null : toks[j])), ready: () => v.every((x) => x !== null), set: (x) => { const used = []; v = x.map((t) => { const j = toks.findIndex((q, k) => q === t && !used.includes(k)); used.push(j); return j; }); slot = -1; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  cells(host, s, { change }) {
    let v = [...(s.start || [])]; let locked = false; let paintMode = null;
    host.innerHTML = `<div class="w-cells" style="--cols:${s.c}">${Array.from({ length: s.r * s.c }, (_, i) => `<button type="button" data-i="${i}" aria-pressed="false" aria-label="Casilla ${i + 1}">${s.labels?.[i] !== undefined ? esc(s.labels[i]) : ''}</button>`).join('')}</div>${s.count ? '<p class="w-out"></p>' : ''}`;
    const paint = () => { host.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', v.includes(Number(b.dataset.i)))); if (s.count) host.querySelector('.w-out').innerHTML = inline(s.count(v.length)); };
    const mark = (i, want) => { const has = v.includes(i); if (want === has) return; v = has ? v.filter((x) => x !== i) : [...v, i]; paint(); change(); };
    const turn = (b) => { const i = Number(b.dataset.i); mark(i, !v.includes(i)); };
    host.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || locked) return; e.preventDefault(); const i = Number(b.dataset.i); paintMode = !v.includes(i); mark(i, paintMode); });
    host.addEventListener('pointermove', (e) => { if (paintMode === null) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-i]'); if (b && host.contains(b)) mark(Number(b.dataset.i), paintMode); });
    const up = () => { paintMode = null; };
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up); host.addEventListener('pointerleave', up);
    host.addEventListener('click', (e) => { const b = e.detail === 0 && e.target.closest('[data-i]'); if (b && !locked) turn(b); }); // lectores de pantalla: clic sin puntero
    host.addEventListener('keydown', (e) => { const b = e.target.closest('[data-i]'); if (b && !locked && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); turn(b); } });
    paint();
    return { get: () => v, ready: () => v.length > 0, set: (x) => { v = [...x]; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  balance(host, s, { change }) {
    const start = { l: { ...s.l }, r: { ...s.r } }; let v = structuredClone(start); let hist = []; let locked = false;
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const paint = () => {
      const { l, r } = v; const g = [l.x, l.n, r.x, r.n].reduce(gcd); const nmin = Math.min(l.n, r.n);
      const steps = [1, 5, 10].filter((k) => k === 1 || nmin >= k);
      host.innerHTML = `<div class="w-live">${figure(['balance', v])}</div><p class="w-eq">${esc(sideText(l))} = ${esc(sideText(r))}</p>
        <div class="w-ops">${steps.map((k) => `<button type="button" class="btn sm" data-op="n" data-k="${k}" ${nmin < k ? 'disabled' : ''}>−${k} a cada lado</button>`).join('')}
        <button type="button" class="btn sm" data-op="x" ${Math.min(l.x, r.x) < 1 ? 'disabled' : ''}>−x a cada lado</button>
        <button type="button" class="btn sm" data-op="d" ${g < 2 ? 'disabled' : ''}>Dividir entre ${g < 2 ? '…' : g}</button>
        <button type="button" class="btn sm ghost" data-op="u" ${hist.length ? '' : 'disabled'}>Deshacer</button></div>`;
    };
    on(host, '[data-op]', (b) => {
      if (locked) return;
      if (b.dataset.op === 'u') v = hist.pop();
      else {
        hist.push(structuredClone(v)); const k = Number(b.dataset.k); const { l, r } = v;
        if (b.dataset.op === 'n') { l.n -= k; r.n -= k; } else if (b.dataset.op === 'x') { l.x--; r.x--; } else { const g = [l.x, l.n, r.x, r.n].reduce(gcd); for (const q of [l, r]) { q.x /= g; q.n /= g; } }
      }
      paint(); change();
    });
    paint();
    return { get: () => v, ready: () => hist.length > 0, set: (x) => { v = structuredClone(x); hist.push(start); paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  switches(host, s, { change }) {
    const v = Object.fromEntries(s.inputs.map((k) => [k, !!s.start?.[k]])); let locked = false; let touched = false;
    host.innerHTML = `<div class="w-live"></div><div class="w-switches">${s.inputs.map((k) => `<button type="button" role="switch" aria-checked="false" class="w-switch" data-k="${esc(k)}"><b>${esc(k)}</b><i aria-hidden="true"></i></button>`).join('')}</div>`;
    const paint = () => { host.querySelector('.w-live').innerHTML = figure(['circuit', { expr: s.expr, on: v }]); host.querySelectorAll('.w-switch').forEach((b) => b.setAttribute('aria-checked', v[b.dataset.k])); };
    on(host, '.w-switch', (b) => { if (locked) return; v[b.dataset.k] = !v[b.dataset.k]; touched = true; paint(); change(); });
    paint();
    return { get: () => ({ ...v }), ready: () => touched || evalExpr(s.expr, v) === (s.goal ?? true), set: (x) => { Object.assign(v, x); touched = true; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  path(host, s, { change }) { return routeWidget(host, s, change, { start: s.from }); },
  euler(host, s, { change }) { return routeWidget(host, s, change, { once: true }); },

  color(host, s, { change }) {
    let v = {}; let locked = false;
    const paint = () => { host.innerHTML = `<div class="w-graph">${figure(['graph', { nodes: s.nodes, edges: s.edges, colors: Object.fromEntries(Object.entries(v).map(([k, c]) => [k, NODE_COLORS[c]])) }])}${hits(s.nodes)}</div><p class="w-note">Toca un punto para cambiar su color. Vecinos unidos, colores distintos.</p>`; };
    on(host, '.w-hit', (b) => { if (locked) return; const id = b.dataset.id; const n = (v[id] ?? -1) + 1; if (n >= s.k) delete v[id]; else v[id] = n; paint(); change(); });
    paint();
    return { get: () => ({ ...v }), ready: () => s.nodes.every((n) => n.id in v), set: (x) => { v = { ...x }; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  robot(host, s, { change, sfx }) {
    let prog = []; let into = []; let locked = false; let timer = null;
    const NAMES = { F: 'Avanza', L: 'Gira a la izquierda', R: 'Gira a la derecha', rep: 'Repite', if: 'Si hay pared delante', while: 'Hasta la meta, repite' };
    const listAt = (p) => p.reduce((l, i) => l[i][l[i].length - 1], prog);
    const rows = (list, path) => list.map((b, i) => {
      const p = [...path, i]; const key = p.join('.');
      if (typeof b === 'string') return `<div class="w-block b-${b}"><button type="button" data-del="${key}" aria-label="Quitar ${NAMES[b]}">${NAMES[b]}</button></div>`;
      const active = into.join('.') === key;
      return `<div class="w-block b-${b[0]} ${active ? 'active' : ''}"><div class="w-bhead"><button type="button" data-into="${key}" aria-pressed="${active}">${NAMES[b[0]]}</button>${b[0] === 'rep' ? `<span class="w-step"><button type="button" data-rep="${key}" data-d="-1" aria-label="Menos">−</button><b>${b[1]}</b><button type="button" data-rep="${key}" data-d="1" aria-label="Más">+</button></span>` : ''}<button type="button" class="x" data-del="${key}" aria-label="Quitar ${NAMES[b[0]]}">×</button></div><div class="w-nest">${rows(b[b.length - 1], p) || '<span class="w-note">vacío</span>'}</div></div>`;
    }).join('');
    host.innerHTML = '<div class="w-live"></div><div class="w-code"></div>';
    const live = host.querySelector('.w-live'); const code = host.querySelector('.w-code');
    let spot = null; const show = (f = {}, slide = false) => { live.innerHTML = figure(['maze', { map: s.map, dir: 0, ...f }]); spot = glide(live, slide ? spot : null, 200); };
    const paint = () => {
      const n = progSize(prog);
      code.innerHTML = `<div class="w-prog">${rows(prog, []) || '<span class="w-note">Tu programa está vacío. Añade bloques.</span>'}</div>
        ${into.length ? '<button type="button" class="link-btn" data-out>Seguir fuera del bloque</button>' : ''}
        <div class="w-pool">${s.allow.map((a) => `<button type="button" class="w-chip b-${a}" data-add="${a}" ${n >= s.max + 4 ? 'disabled' : ''}>${NAMES[a]}</button>`).join('')}</div>
        <div class="w-ops"><button type="button" class="btn sm" data-run ${prog.length ? '' : 'disabled'}>▶ Probar</button><span class="w-note ${n > s.max ? 'over' : ''}">${n} de ${s.max} bloques</span></div>`;
    };
    const stop = () => { clearInterval(timer); timer = null; };
    const play = () => { stop(); const { trace } = runRobot(s.map, prog); let i = 0; show({ at: [trace[0].x, trace[0].y], dir: trace[0].d }); timer = setInterval(() => { i++; if (i >= trace.length || !host.isConnected) { stop(); return; } const t = trace[i]; if (t.crash) { live.classList.add('shake'); setTimeout(() => live.classList.remove('shake'), 400); sfx('no'); } else sfx('tick'); show({ at: [t.x, t.y], dir: t.d, got: t.got }, true); }, 220); };
    on(code, '[data-add]', (b) => { if (locked) return; const a = b.dataset.add; const item = a === 'rep' ? ['rep', 3, []] : ['if', 'while'].includes(a) ? [a, []] : a; const list = listAt(into); list.push(item); if (Array.isArray(item)) into = [...into, list.length - 1]; stop(); show(); paint(); change(); });
    on(code, '[data-del]', (b) => { if (locked) return; const p = b.dataset.del.split('.').map(Number); const i = p.pop(); listAt(p).splice(i, 1); into = []; stop(); show(); paint(); change(); });
    on(code, '[data-into]', (b) => { if (locked) return; const p = b.dataset.into.split('.').map(Number); into = into.join('.') === p.join('.') ? p.slice(0, -1) : p; paint(); });
    on(code, '[data-out]', () => { into = into.slice(0, -1); paint(); });
    on(code, '[data-rep]', (b) => { if (locked) return; const p = b.dataset.rep.split('.').map(Number); const i = p.pop(); const r = listAt(p)[i]; r[1] = Math.max(1, Math.min(12, r[1] + Number(b.dataset.d))); paint(); change(); });
    on(code, '[data-run]', play);
    show(); paint();
    return { get: () => structuredClone(prog), ready: () => prog.length > 0, set: (x) => { prog = structuredClone(x); into = []; paint(); play(); }, lock: () => { locked = true; if (!timer) play(); }, unlock: () => { locked = false; } };
  },

  roles(host, s, { change }) {
    const v = s.who.map(() => null); let locked = false; const lab = s.labels || ['Veraz', 'Mentiroso'];
    const paint = () => { host.innerHTML = `<div class="w-roles">${s.who.map((w, i) => `<div class="w-role ${v[i] === null ? '' : v[i] ? 'yes' : 'no'}"><div class="w-face" aria-hidden="true">${esc(w[0])}</div><div class="grow"><b>${esc(w)}</b><p>${s.quotes[i] === '…' ? "<em>No dice nada.</em>" : `«${inline(s.quotes[i])}»`}</p><div class="seg2" role="group" aria-label="${esc(w)} es">${[true, false].map((t) => `<button type="button" data-i="${i}" data-t="${t ? 1 : 0}" aria-pressed="${v[i] === t}">${esc(lab[t ? 0 : 1])}</button>`).join('')}</div></div></div>`).join('')}</div>`; };
    on(host, '[data-t]', (b) => { if (locked) return; v[Number(b.dataset.i)] = b.dataset.t === '1'; paint(); change(); });
    paint();
    return { get: () => [...v], ready: () => v.every((x) => x !== null), set: (x) => { x.forEach((t, i) => { v[i] = t; }); paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  point(host, s, { change }) {
    let v = null; let locked = false; let down = false; const p = s.plane; const sc = planeScale(p); const st = s.step || 1;
    const paint = () => { host.innerHTML = `<div class="w-plane" tabindex="0" role="application" aria-label="Plano: usa las flechas para mover el punto">${figure(['plane', { ...p, pts: [...(p.pts || []), ...(v ? [{ x: v.x, y: v.y, c: 'c', r: 9, label: `(${fmt(v.x)}; ${fmt(v.y)})` }] : [])] }])}</div><p class="w-note">Toca el plano para poner el punto</p>`; };
    const at = (e) => { const r = host.querySelector('svg').getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * sc.w; const py = ((e.clientY - r.top) / r.height) * sc.h; const q = (z, a, b) => Math.max(a, Math.min(b, Math.round(z / st) * st)); const n = { x: q(sc.ix(px), sc.x0, sc.x1), y: q(sc.iy(py), sc.y0, sc.y1) }; if (!v || n.x !== v.x || n.y !== v.y) { v = n; paint(); change(); } };
    host.addEventListener('pointerdown', (e) => { if (locked || !e.target.closest('.w-plane')) return; e.preventDefault(); down = true; try { host.setPointerCapture(e.pointerId); } catch { /* sin captura */ } at(e); });
    host.addEventListener('pointermove', (e) => { if (down && !locked) at(e); });
    const up = () => { down = false; };
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    host.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key]; if (!d || locked) return; e.preventDefault(); v = v || { x: 0, y: 0 }; v = { x: Math.max(sc.x0, Math.min(sc.x1, v.x + d[0])), y: Math.max(sc.y0, Math.min(sc.y1, v.y + d[1])) }; paint(); host.querySelector('.w-plane').focus(); change(); });
    paint();
    return { get: () => v, ready: () => !!v, set: (x) => { v = { ...x }; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  bits(host, s, { change }) {
    let v = Array(s.n).fill(0); let locked = false; let touched = false;
    const paint = () => { host.innerHTML = `<div class="w-bits">${v.map((b, i) => `<button type="button" data-i="${i}" aria-pressed="${!!b}" aria-label="Bit de valor ${2 ** (s.n - 1 - i)}"><small>${2 ** (s.n - 1 - i)}</small><b>${b}</b></button>`).join('')}</div><p class="w-out">Vale <b>${bitsValue(v)}</b></p>`; };
    on(host, '[data-i]', (b) => { if (locked) return; const i = Number(b.dataset.i); v[i] = v[i] ? 0 : 1; touched = true; paint(); change(); });
    paint();
    return { get: () => [...v], ready: () => touched, set: (x) => { v = [...x]; touched = true; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
  },

  sim(host, s, { change, rand }) {
    let runs = 0;
    SIMS[s.sim](host, s, { rand, ran: (n = 1) => { runs += n; change(); } });
    return { get: () => runs, ready: () => runs >= (s.min || 1), set() {}, lock() {}, unlock() {} };
  },

  game(host, s, { change, rand, sfx, submit }) {
    let won = false; const g = GAMES[s.game]; let cfg = s.cfg || g.make(s.level || 1, rand);
    const start = () => { host.innerHTML = '<div class="w-game"></div>'; g.play(host.firstElementChild, { cfg, rand, sfx, onWin: () => { if (won) return; won = true; change(); submit(); }, onLose: (msg) => { sfx('no'); host.append(el(`<div class="w-lost"><p>${esc(msg || 'Esta vez no.')}</p><button type="button" class="btn sm" data-again>Otra vez</button></div>`)); } }); };
    // Al perder se enseña la solución: la siguiente partida es igual de difícil, pero con otro secreto.
    on(host, '[data-again]', () => { if (g.again) cfg = g.again(cfg, rand); start(); });
    start();
    return { get: () => won, ready: () => won, set() {}, lock() {}, unlock() {} };
  },
};

const hits = (nodes) => nodes.map((n) => `<button type="button" class="w-hit" data-id="${esc(n.id)}" style="left:${((26 + n.x * 2.68) / 320) * 100}%;top:${((24 + n.y * 1.9) / 238) * 100}%" aria-label="Punto ${esc(n.label ?? n.id)}"></button>`).join('');

function routeWidget(host, s, change, { start = null, once = false }) {
  let v = start ? [start] : []; let locked = false;
  const edge = (a, b) => s.edges.find((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
  const count = (a, b) => v.slice(1).filter((x, i) => (v[i] === a && x === b) || (v[i] === b && x === a)).length;
  const cost = () => v.slice(1).reduce((n, b, i) => n + (edge(v[i], b)?.[2] ?? 1), 0);
  const paint = () => { host.innerHTML = `<div class="w-graph">${figure(['graph', { nodes: s.nodes, edges: s.edges, path: v }])}${hits(s.nodes)}</div><div class="w-ops"><span class="w-out">${v.length ? esc(v.join(' → ')) : 'Toca un punto para empezar'}${!once && v.length > 1 ? ` · coste <b>${cost()}</b>` : ''}${once ? ` · ${Math.max(0, v.length - 1)} de ${s.edges.length} líneas` : ''}</span><button type="button" class="btn sm ghost" data-undo ${v.length > (start ? 1 : 0) ? '' : 'disabled'}>Deshacer</button></div>`; };
  on(host, '.w-hit', (b) => {
    if (locked) return; const id = b.dataset.id; const last = v[v.length - 1];
    if (!v.length) v = [id];
    else if (id === last) return;
    else if (edge(last, id) && !(once && count(last, id))) v = [...v, id];
    else if (!once && v.includes(id)) v = v.slice(0, v.indexOf(id) + 1);
    paint(); change();
  });
  on(host, '[data-undo]', () => { if (locked) return; v = v.slice(0, -1); paint(); change(); });
  paint();
  return { get: () => [...v], ready: () => (once ? v.length - 1 === s.edges.length : v[v.length - 1] === s.to), set: (x) => { v = [...x]; paint(); }, lock: () => { locked = true; }, unlock: () => { locked = false; } };
}

export { md };
/** Monta un problema. ctx: { change, submit, rand, sfx } */
export function mount(host, step, ctx) {
  const w = W[step.t](host, step, ctx);
  return { unlock() {}, ...w };
}
export const WIDGET_KINDS = Object.keys(W);
