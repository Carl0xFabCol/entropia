// Simuladores para explorar: no se corrigen, se tocan. Cada uno llama a ran(n) cuando la persona experimenta.
import { figure, fmt } from './figures.js';

const btns = (list) => `<div class="w-ops">${list.map(([k, t, primary]) => `<button type="button" class="btn sm ${primary ? 'primary' : ''}" data-b="${k}">${t}</button>`).join('')}</div>`;
const wire = (host, fns) => host.addEventListener('click', (e) => { const b = e.target.closest('[data-b]'); if (b && host.contains(b) && !b.disabled) fns[b.dataset.b]?.(b); });
const pct = (a, b) => (b ? `${fmt((a / b) * 100, 1)} %` : '–');

export const SIMS = {
  /** Lanzar monedas y ver la proporción acercarse al 50 %. */
  coins(host, s, { rand, ran }) {
    let n = 0; let h = 0; let last = ''; const hist = [];
    host.innerHTML = `<div class="w-live"></div><p class="w-out" aria-live="polite"></p>${btns([['1', 'Lanzar 1'], ['10', '10'], ['100', '100'], ['1000', '1000', 1]])}`;
    const paint = () => {
      const f = (x) => { const i = Math.min(hist.length - 1, Math.round((x / 100) * (hist.length - 1))); return hist[i]; };
      host.querySelector('.w-live').innerHTML = `${last ? figure(['coins', { seq: last }]) : ''}${figure(['plane', { x: [0, 100], y: [0, 100], sx: 200, sy: 25, h: 170, yl: '% caras', segs: [[0, 50, 100, 50, 'c2', 1]], fns: hist.length > 1 ? [{ f }] : [] }])}`;
      host.querySelector('.w-out').innerHTML = n ? `<b>${fmt(n, 0)}</b> lanzamientos · <b>${pct(h, n)}</b> caras` : 'Aún no has lanzado ninguna.';
    };
    const go = (k) => { let seq = ''; for (let i = 0; i < k; i++) { const c = rand.next() < 0.5; n++; if (c) h++; if (i >= k - 10) seq += c ? 'C' : 'X'; if (k <= 100 || i % 10 === 0) hist.push((h / n) * 100); } if (hist.length > 900) hist.splice(1, hist.length - 900); last = seq; paint(); ran(1); };
    wire(host, Object.fromEntries([1, 10, 100, 1000].map((k) => [k, () => go(k)])));
    paint();
  },

  /** Suma de dos dados. */
  dice2(host, s, { rand, ran }) {
    const c = Array(11).fill(0); let n = 0; let last = [3, 4];
    host.innerHTML = `<div class="w-live"></div><p class="w-out" aria-live="polite"></p>${btns([['1', 'Tirar'], ['20', '20 tiradas'], ['500', '500', 1]])}`;
    const paint = () => { host.querySelector('.w-live').innerHTML = figure(['dice', { vals: last }]) + figure(['hist', { vals: c, labels: c.map((_, i) => i + 2) }]); host.querySelector('.w-out').innerHTML = n ? `<b>${fmt(n, 0)}</b> tiradas · han salido 7 el <b>${pct(c[5], n)}</b>` : 'Tira los dados.'; };
    const go = (k) => { for (let i = 0; i < k; i++) { last = [rand.int(1, 6), rand.int(1, 6)]; c[last[0] + last[1] - 2]++; n++; } paint(); ran(1); };
    wire(host, { 1: () => go(1), 20: () => go(20), 500: () => go(500) });
    paint();
  },

  /** Máquina de Galton: muchas decisiones al azar dibujan una campana. */
  galton(host, s, { rand, ran }) {
    const rows = 10; const c = Array(rows + 1).fill(0); let n = 0;
    host.innerHTML = `<div class="w-live"></div><p class="w-out" aria-live="polite"></p>${btns([['1', 'Soltar 1'], ['50', '50 bolas'], ['1000', '1000', 1]])}`;
    const paint = (p) => {
      const els = [];
      for (let r = 0; r < rows; r++) for (let k = 0; k <= r; k++) els.push(['circle', 160 + (k - r / 2) * 27, 12 + r * 14, 2.5, 'l']);
      if (p) els.push(['path', `M160 0${p.map((x, r) => `L${160 + (x - (r + 1) / 2) * 27} ${19 + r * 14}`).join('')}`, 'c', 2.5]);
      host.querySelector('.w-live').innerHTML = figure(['draw', { h: 156, els }]) + figure(['hist', { vals: c, labels: c.map((_, i) => i) }]);
      host.querySelector('.w-out').innerHTML = `<b>${fmt(n, 0)}</b> bolas${n ? ` · en los tres huecos del centro: <b>${pct(c[4] + c[5] + c[6], n)}</b>` : ''}`;
    };
    const go = (k) => { let p; for (let i = 0; i < k; i++) { let x = 0; p = []; for (let r = 0; r < rows; r++) { if (rand.next() < 0.5) x++; p.push(x); } c[x]++; n++; } paint(p); ran(1); };
    wire(host, { 1: () => go(1), 50: () => go(50), 1000: () => go(1000) });
    paint();
  },

  /** Monty Hall jugable. */
  monty(host, s, { rand, ran }) {
    const t = { keep: [0, 0], change: [0, 0] }; let car; let sel; let open; let phase;
    const paint = (msg) => {
      host.innerHTML = `<div class="w-doors">${[0, 1, 2].map((i) => `<button type="button" data-b="d${i}" class="w-door ${sel === i ? 'sel' : ''} ${open === i || phase === 'end' ? 'open' : ''}" ${phase === 'end' || open === i ? 'disabled' : ''} aria-label="Puerta ${i + 1}">${open === i ? '🐐' : phase === 'end' ? (i === car ? '🚗' : '🐐') : i + 1}</button>`).join('')}</div>
      <p class="w-out" aria-live="polite">${msg}</p>${phase === 'end' ? btns([['again', 'Otra partida'], ['auto', 'Simular 200 de cada', 1]]) : ''}
      ${figure(['table', { head: ['Estrategia', 'Partidas', 'Ganadas'], rows: [['Quedarse', t.keep[0], pct(t.keep[1], t.keep[0])], ['Cambiar', t.change[0], pct(t.change[1], t.change[0])]] }])}`;
    };
    const start = () => { car = rand.int(0, 2); sel = null; open = null; phase = 'pick'; paint('Detrás de una puerta hay un coche. Elige una.'); };
    const door = (i) => () => {
      if (phase === 'pick') { sel = i; open = rand.pick([0, 1, 2].filter((d) => d !== sel && d !== car)); phase = 'switch'; paint(`Hay una cabra en la ${open + 1}. Toca otra vez tu puerta para quedarte, o la otra para cambiar.`); return; }
      const k = i === sel ? 'keep' : 'change'; const win = i === car; t[k][0]++; if (win) t[k][1]++; sel = i; phase = 'end'; paint(win ? '¡Coche! Has ganado.' : 'Cabra. Otra vez será.'); ran(1);
    };
    wire(host, { d0: door(0), d1: door(1), d2: door(2), again: start, auto: () => { for (let g = 0; g < 200; g++) { t.keep[0]++; if (rand.int(0, 2) === rand.int(0, 2)) t.keep[1]++; t.change[0]++; if (rand.int(0, 2) !== rand.int(0, 2)) t.change[1]++; } paint('Mira la diferencia entre las dos estrategias.'); ran(1); } });
    start();
  },

  /** Cumpleaños repetidos en un grupo. */
  birthday(host, s, { rand, ran }) {
    let n = 0; let hit = 0; const size = s.size || 23;
    host.innerHTML = `<div class="w-live"></div><p class="w-out" aria-live="polite"></p>${btns([['1', 'Un grupo'], ['200', '200 grupos', 1]])}`;
    const paint = (g) => {
      const dup = g ? g.map((d, i) => (g.indexOf(d) !== i || g.lastIndexOf(d) !== i ? i : -1)).filter((i) => i >= 0) : [];
      host.querySelector('.w-live').innerHTML = g ? `<div class="w-days">${g.map((d, i) => { const x = new Date(2023, 0, 1 + d); return `<span class="${dup.includes(i) ? 'hit' : ''}">${x.getDate()}/${x.getMonth() + 1}</span>`; }).join('')}</div>` : '';
      host.querySelector('.w-out').innerHTML = n ? `<b>${n}</b> grupos de ${size} · con coincidencia: <b>${pct(hit, n)}</b>` : `Grupos de ${size} personas al azar.`;
    };
    const go = (k) => { let g; for (let i = 0; i < k; i++) { g = Array.from({ length: size }, () => rand.int(0, 364)); n++; if (new Set(g).size < size) hit++; } paint(g); ran(1); };
    wire(host, { 1: () => go(1), 200: () => go(200) });
    paint();
  },

  /** Gas que se reparte solo: la entropía en directo. */
  gas(host, s, { rand, ran }) {
    const N = s.n || 60; let ps; let wall; let raf = null; let left = N; let t = 0;
    host.innerHTML = `<canvas class="w-canvas" width="640" height="280" role="img" aria-label="Caja con partículas en movimiento"></canvas><p class="w-out" aria-live="off"></p>${btns([['open', 'Quitar la pared', 1], ['reset', 'Empezar de nuevo']])}`;
    const cv = host.querySelector('canvas'); const g = cv.getContext('2d'); const style = getComputedStyle(host); const css = (k) => style.getPropertyValue(k).trim(); let last = 0;
    const reset = () => { wall = true; t = 0; ps = Array.from({ length: N }, () => { const a = rand.next() * 6.283; return { x: 20 + rand.next() * 280, y: 20 + rand.next() * 240, vx: Math.cos(a) * 3.2, vy: Math.sin(a) * 3.2 }; }); };
    const frame = (now) => {
      if (!host.isConnected) { raf = null; return; }
      t++; const k = Math.min(3, last ? (now - last) / 16.7 : 1); last = now; // misma velocidad a 60 que a 120 Hz
      for (const p of ps) {
        const px = p.x; p.x += p.vx * k; p.y += p.vy * k;
        if (p.x < 8 || p.x > 632) { p.vx *= -1; p.x = Math.max(8, Math.min(632, p.x)); }
        if (p.y < 8 || p.y > 272) { p.vy *= -1; p.y = Math.max(8, Math.min(272, p.y)); }
        if (wall && (px - 320) * (p.x - 320) <= 0) { p.vx *= -1; p.x = px; }
      }
      left = ps.filter((p) => p.x < 320).length;
      g.clearRect(0, 0, 640, 280); g.strokeStyle = css('--line-2'); g.lineWidth = 3; g.strokeRect(2, 2, 636, 276);
      g.beginPath(); g.setLineDash(wall ? [] : [6, 10]); g.moveTo(320, 2); g.lineTo(320, 278); g.stroke(); g.setLineDash([]);
      g.fillStyle = css('--c'); g.beginPath(); for (const p of ps) { g.moveTo(p.x + 7, p.y); g.arc(p.x, p.y, 7, 0, 7); } g.fill();
      if (t % 12 === 0) host.querySelector('.w-out').innerHTML = `Izquierda <b>${left}</b> · derecha <b>${N - left}</b>`;
      raf = requestAnimationFrame(frame);
    };
    wire(host, { open: () => { wall = false; ran(1); }, reset });
    reset(); requestAnimationFrame(frame);
  },

  /** Desintegración: cada paso, cada núcleo tiene un 50 % de desaparecer. */
  decay(host, s, { rand, ran }) {
    let alive; let hist;
    const reset = () => { alive = Array(200).fill(true); hist = [200]; paint(); };
    const paint = () => { const n = alive.filter(Boolean).length; host.innerHTML = `<div class="w-live">${figure(['grid', { r: 10, c: 20, on: alive.map((a, i) => (a ? i : -1)).filter((i) => i >= 0) }])}${figure(['hist', { vals: [...hist, ...Array(Math.max(0, 8 - hist.length)).fill(0)], labels: Array.from({ length: Math.max(8, hist.length) }, (_, i) => i) }])}</div><p class="w-out" aria-live="polite">Tras ${hist.length - 1} vidas medias quedan <b>${n}</b> núcleos</p>${btns([['go', 'Pasar una vida media', 1], ['reset', 'Reiniciar']])}`; };
    wire(host, { go: () => { alive = alive.map((a) => a && rand.next() < 0.5); hist.push(alive.filter(Boolean).length); paint(); ran(1); }, reset });
    reset();
  },

  /** Selección natural: polillas claras y oscuras sobre corteza oscura. */
  moths(host, s, { rand, ran }) {
    let pop; let gen; let hist;
    const reset = () => { pop = Array.from({ length: 100 }, (_, i) => i < 10); gen = 0; hist = [10]; paint(); };
    const paint = () => { const d = pop.filter(Boolean).length; host.innerHTML = `<div class="w-live">${figure(['dots', { n: 100, k2: 0, k: d, cols: 20 }])}${figure(['hist', { vals: [...hist, ...Array(Math.max(0, 10 - hist.length)).fill(0)], labels: Array.from({ length: Math.max(10, hist.length) }, (_, i) => i) }])}</div><p class="w-out" aria-live="polite">Generación ${gen}: <b>${d} %</b> de polillas oscuras</p>${btns([['go', 'Una generación', 1], ['reset', 'Reiniciar']])}`; };
    wire(host, { go: () => { const alive = pop.filter((dark) => rand.next() < (dark ? 0.8 : 0.45)); pop = Array.from({ length: 100 }, () => rand.pick(alive.length ? alive : [true])); gen++; hist.push(pop.filter(Boolean).length); paint(); ran(1); }, reset });
    reset();
  },

  /** Medias de muestras: cuanto mayor la muestra, menos bailan. */
  samples(host, s, { rand, ran }) {
    const c = { 5: Array(21).fill(0), 50: Array(21).fill(0) };
    const paint = () => { host.innerHTML = `<div class="w-live"><p class="w-note">Encuestas a 5 personas</p>${figure(['hist', { vals: c[5], labels: c[5].map((_, i) => (i % 5 ? '' : `${i * 5}%`)) }])}<p class="w-note">Encuestas a 50 personas</p>${figure(['hist', { vals: c[50], labels: c[50].map((_, i) => (i % 5 ? '' : `${i * 5}%`)) }])}</div>${btns([['go', 'Hacer 100 encuestas', 1]])}`; };
    wire(host, { go: () => { for (const n of [5, 50]) for (let k = 0; k < 100; k++) { let y = 0; for (let i = 0; i < n; i++) if (rand.next() < 0.6) y++; c[n][Math.round((y / n) * 20)]++; } paint(); ran(1); } });
    paint();
  },

  /** Descenso por la pendiente: elige el paso y baja al valle. */
  descent(host, s, { ran }) {
    const f = (x) => (x - 6.5) ** 2 / 5 + 0.6; const df = (x) => (2 * (x - 6.5)) / 5; let x; let trail; let rate = 1;
    const reset = () => { x = 1; trail = [1]; paint(); };
    const paint = () => {
      host.innerHTML = `<div class="w-live">${figure(['plane', { x: [0, 12], y: [0, 9], h: 220, noNums: true, xl: 'peso', yl: 'error', fns: [{ f }], segs: trail.slice(1).map((b, i) => [trail[i], f(trail[i]), b, f(b), 'c2']), pts: [{ x, y: Math.min(9, f(x)), c: 'c2', r: 8 }] }])}</div><p class="w-out" aria-live="polite">Error <b>${fmt(f(x))}</b> tras ${trail.length - 1} pasos</p>
      <label class="w-slider"><span><b>Tamaño del paso</b><output>${fmt(rate, 1)}</output></span><input type="range" min="0.2" max="5.4" step="0.2" value="${rate}" style="--at:${((rate - 0.2) / 5.2) * 100}%"></label>${btns([['go', 'Dar un paso', 1], ['reset', 'Volver arriba']])}`;
    };
    host.addEventListener('input', (e) => { rate = Number(e.target.value); e.target.style.setProperty('--at', `${((rate - 0.2) / 5.2) * 100}%`); host.querySelector('output').textContent = fmt(rate, 1); });
    wire(host, { go: () => { x = Math.max(-3, Math.min(16, x - rate * df(x))); trail.push(x); paint(); ran(1); }, reset });
    reset();
  },

  /** Un generador de texto de juguete: cuenta qué palabra sigue a cuál. */
  bigram(host, s, { rand, ran }) {
    const corpus = 'el gato duerme en la casa . el perro duerme en el sofá . la casa tiene un jardín . el gato mira la luna . la luna mira el jardín . un perro corre en el jardín . el gato corre en la casa .'.split(' ');
    const next = {}; corpus.forEach((w, i) => { if (i + 1 < corpus.length) (next[w] ||= []).push(corpus[i + 1]); }); let out = ['el'];
    const probs = (w) => { const l = next[w] || ['.']; const c = {}; l.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return Object.entries(c).map(([k, n]) => [k, Math.round((n / l.length) * 100)]).sort((a, b) => b[1] - a[1]).slice(0, 5); };
    const paint = () => { const w = out[out.length - 1]; host.innerHTML = `<p class="w-text">${out.join(' ')}<span class="caret"></span></p>${w === '.' ? '' : `<p class="w-note">Después de «${w}», en los textos aparece:</p>${figure(['bars', { data: probs(w), max: 110, unit: ' %', h: 150 }])}`}${btns([['go', w === '.' ? 'Otra frase' : 'Siguiente palabra', 1]])}`; };
    wire(host, { go: () => { const w = out[out.length - 1]; out = w === '.' ? [rand.pick(['el', 'la', 'un'])] : [...out, rand.pick(next[w] || ['.'])]; paint(); ran(1); } });
    paint();
  },
};
