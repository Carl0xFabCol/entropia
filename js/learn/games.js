// Minijuegos: sirven sueltos (Juegos), dentro de una lección o como puzle del día.
// make(level, rand) crea una partida con solución; play(host, ctx) la pone en pantalla.
import { figure, fmt, evalExpr } from './figures.js';
import { colorGraph } from './checks.js';
import { esc, plural } from './text.js';
import { flip } from './motion.js';

const on = (host, sel, fn) => host.addEventListener('click', (e) => { const t = e.target.closest(sel); if (t && host.contains(t) && !t.disabled) fn(t); });
const COLORS = ['#FFC24A', '#7CC4FF', '#FF8FB8', '#8BE0B0', '#C9A2FF', '#FF9A73'];

/** Reloj de partida: se para solo si la pantalla cambia. */
function clock(host, secs, onEnd) {
  const bar = document.createElement('div'); bar.className = 'g-clock'; bar.innerHTML = '<i></i>'; host.prepend(bar);
  const t0 = performance.now(); let stop = false;
  const tick = () => { if (stop || !host.isConnected) return; const left = 1 - (performance.now() - t0) / (secs * 1000); bar.firstChild.style.transform = `scaleX(${Math.max(0, left)})`; if (left <= 0) { stop = true; onEnd(); } else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return () => { stop = true; };
}

/** Rondas de preguntas de opciones contra el reloj. ask() → { q, opts, a } */
function quiz(host, { total, need, secs, ask, sfx, onWin, onLose }) {
  let i = 0; let ok = 0; let cur; let busy = false; let over = false;
  host.innerHTML = '<div class="g-body"></div>'; const body = host.firstChild;
  const stop = clock(host, secs, () => { over = true; busy = true; onLose(`Se acabó el tiempo: ${ok} aciertos de ${need} necesarios.`); });
  const paint = () => { cur = ask(i); body.innerHTML = `<p class="g-count">${i + 1} de ${total} · ${ok} aciertos</p><p class="g-ask">${cur.q}</p><div class="w-opts short">${cur.opts.map((o, k) => `<button type="button" class="w-opt" data-k="${k}"><span>${esc(o)}</span></button>`).join('')}</div>`; };
  on(host, '[data-k]', (b) => {
    if (busy) return; const good = Number(b.dataset.k) === cur.a; if (good) ok++; sfx(good ? 'tick' : 'no'); b.classList.add(good ? 'good' : 'bad'); busy = true;
    if (!good) body.querySelector(`[data-k="${cur.a}"]`).classList.add('good');
    setTimeout(() => { if (over || !host.isConnected) return; busy = false; i++; if (i < total) { paint(); return; } stop(); busy = true; if (ok >= need) onWin(); else onLose(`${ok} aciertos. Necesitabas ${need}.`); }, good ? 260 : 900);
  });
  paint();
}
const options = (rand, right, pool, n = 4) => { const o = rand.shuffle([right, ...rand.shuffle(pool.filter((x) => x !== right)).slice(0, n - 1)]); return { opts: o.map(String), a: o.indexOf(right) }; };

export const ELEMENTS = [['H', 'Hidrógeno'], ['He', 'Helio'], ['Li', 'Litio'], ['C', 'Carbono'], ['N', 'Nitrógeno'], ['O', 'Oxígeno'], ['F', 'Flúor'], ['Ne', 'Neón'], ['Na', 'Sodio'], ['Mg', 'Magnesio'], ['Al', 'Aluminio'], ['Si', 'Silicio'], ['P', 'Fósforo'], ['S', 'Azufre'], ['Cl', 'Cloro'], ['Ar', 'Argón'], ['K', 'Potasio'], ['Ca', 'Calcio'], ['Ti', 'Titanio'], ['Fe', 'Hierro'], ['Ni', 'Níquel'], ['Cu', 'Cobre'], ['Zn', 'Zinc'], ['Br', 'Bromo'], ['Ag', 'Plata'], ['Sn', 'Estaño'], ['I', 'Yodo'], ['W', 'Wolframio'], ['Pt', 'Platino'], ['Au', 'Oro'], ['Hg', 'Mercurio'], ['Pb', 'Plomo'], ['U', 'Uranio']];
export const CAPITALS = [['Francia', 'París'], ['Italia', 'Roma'], ['Portugal', 'Lisboa'], ['Alemania', 'Berlín'], ['Grecia', 'Atenas'], ['Suecia', 'Estocolmo'], ['Noruega', 'Oslo'], ['Polonia', 'Varsovia'], ['Austria', 'Viena'], ['Hungría', 'Budapest'], ['Irlanda', 'Dublín'], ['Japón', 'Tokio'], ['Argentina', 'Buenos Aires'], ['Chile', 'Santiago'], ['Perú', 'Lima'], ['Colombia', 'Bogotá'], ['Uruguay', 'Montevideo'], ['Cuba', 'La Habana'], ['Egipto', 'El Cairo'], ['Kenia', 'Nairobi'], ['Canadá', 'Ottawa'], ['Australia', 'Canberra'], ['Turquía', 'Ankara'], ['Marruecos', 'Rabat'], ['Brasil', 'Brasilia'], ['India', 'Nueva Delhi'], ['Finlandia', 'Helsinki'], ['Croacia', 'Zagreb'], ['Vietnam', 'Hanói'], ['Etiopía', 'Adís Abeba'], ['Islandia', 'Reikiavik'], ['Rumanía', 'Bucarest'], ['Nueva Zelanda', 'Wellington'], ['Senegal', 'Dakar']];
/** Magnitudes para estimar: [pregunta, valor, unidad, mínimo 10^a, máximo 10^b, dato] */
export const ESTIMATES = [
  ['Distancia media de la Tierra a la Luna', 384400, 'km', 3, 8, 'Unas 30 Tierras puestas en fila.'],
  ['Latidos del corazón en un día', 100000, 'latidos', 2, 7, 'A unos 70 por minuto, durante 1440 minutos.'],
  ['Altura del Everest', 8849, 'm', 2, 6, 'La altura a la que vuelan los aviones ronda los 10 000 m.'],
  ['Velocidad de la luz', 300000, 'km/s', 2, 8, 'Tarda 8 minutos en llegar del Sol.'],
  ['Velocidad del sonido en el aire', 340, 'm/s', 0, 5, 'Por eso el trueno llega unos 3 segundos tarde por cada kilómetro.'],
  ['Segundos que hay en un año', 31500000, 's', 4, 10, 'Truco: casi π × 10⁷.'],
  ['Diámetro de la Tierra', 12742, 'km', 2, 7, 'La circunferencia ronda los 40 000 km.'],
  ['Neuronas de un cerebro humano', 86e9, 'neuronas', 6, 14, 'Parecido al número de estrellas de la Vía Láctea.'],
  ['Huesos de una persona adulta', 206, 'huesos', 0, 4, 'Al nacer hay más: algunos se fusionan.'],
  ['Peso de una ballena azul', 140000, 'kg', 2, 8, 'Es el animal más pesado que existe hoy.'],
  ['Años que hace que se extinguieron los dinosaurios no aviares', 66e6, 'años', 3, 10, 'Un asteroide cayó en Chicxulub, México.'],
  ['Edad de la Tierra', 4.54e9, 'años', 5, 12, 'Un tercio de la edad del universo.'],
  ['Temperatura de la superficie del Sol', 5500, '°C', 1, 7, 'El núcleo llega a 15 millones de grados.'],
  ['Personas que viven en el mundo', 8.2e9, 'personas', 6, 12, 'Se llegó a 8 000 millones en 2022.'],
  ['Grosor de un cabello humano', 70, 'micras', -1, 4, 'Unas 14 cabrían en un milímetro.'],
];

/** Laberintos del robot, de menos a más. sol = programa que los resuelve con `max` bloques. */
export const MAZES = [
  { map: ['S..G'], allow: ['F'], max: 3, sol: ['F', 'F', 'F'] },
  { map: ['S.#', '#.#', '#.G'], allow: ['F', 'L', 'R'], max: 6, sol: ['F', 'R', 'F', 'F', 'L', 'F'] },
  { map: ['S......G'], allow: ['F', 'rep'], max: 2, sol: [['rep', 7, ['F']]] },
  { map: ['S.##', '#..#', '##..', '###G'], allow: ['F', 'L', 'R', 'rep'], max: 5, sol: [['rep', 3, ['F', 'R', 'F', 'L']]] },
  { map: ['S..*', '.##.', '.##.', 'G..*'], allow: ['F', 'R', 'rep'], max: 4, sol: [['rep', 3, [['rep', 3, ['F']], 'R']]] },
  { map: ['###G', '##..', '#..#', 'S.##'], allow: ['F', 'L', 'R', 'rep', 'while'], max: 5, sol: [['while', ['F', 'L', 'F', 'R']]] },
  { map: ['S...', '###.', '###.', '###G'], allow: ['F', 'R', 'if', 'while'], max: 4, sol: [['while', [['if', ['R']], 'F']]] },
  { map: ['S....', '####.', 'G###.', '.###.', '.....'], allow: ['F', 'R', 'if', 'while'], max: 4, sol: [['while', [['if', ['R']], 'F']]] },
];

function planar(cols, rows, rand) {
  const id = (x, y) => String.fromCharCode(65 + y * cols + x); const nodes = []; const edges = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    nodes.push({ id: id(x, y), x: 6 + (x * 88) / Math.max(1, cols - 1) + rand.int(-4, 4), y: 6 + (y * 88) / Math.max(1, rows - 1) + rand.int(-4, 4) });
    if (x + 1 < cols) edges.push([id(x, y), id(x + 1, y)]);
    if (y + 1 < rows) edges.push([id(x, y), id(x, y + 1)]);
    if (x + 1 < cols && y + 1 < rows) edges.push(rand.next() < 0.5 ? [id(x, y), id(x + 1, y + 1)] : [id(x + 1, y), id(x, y + 1)]);
  }
  return { nodes, edges };
}

export function sudokuSolutions(g, n, bw, bh, limit = 2) {
  const cells = [...g]; let count = 0;
  const fits = (i, v) => { const r = Math.floor(i / n); const c = i % n; for (let k = 0; k < n; k++) { if (cells[r * n + k] === v || cells[k * n + c] === v) return false; } const r0 = r - (r % bh); const c0 = c - (c % bw); for (let a = 0; a < bh; a++) for (let b = 0; b < bw; b++) if (cells[(r0 + a) * n + c0 + b] === v) return false; return true; };
  const go = () => { const i = cells.indexOf(0); if (i < 0) { count++; return; } for (let v = 1; v <= n && count < limit; v++) if (fits(i, v)) { cells[i] = v; go(); cells[i] = 0; } };
  go();
  return count;
}

export const GAMES = {
  nim: {
    name: 'Nim', area: 'logica', skill: 'Estrategia', desc: 'Quita 1, 2 o 3 piedras. Quien se lleva la última gana. La máquina no falla.', time: '1 min',
    how: 'Piensa hacia atrás: ¿con cuántas piedras quieres dejar a la máquina?',
    make: (level, rand) => { let n = 6 + level * 2 + rand.int(0, 2); if (n % 4 === 0) n++; return { n, max: 3 }; },
    play(host, { cfg, sfx, onWin, onLose }) {
      let n = cfg.n; let msg = 'Empiezas tú.'; let busy = false; const M = cfg.max;
      host.innerHTML = `<div class="g-stones" role="img">${'<i></i>'.repeat(cfg.n)}</div><p class="w-out" aria-live="polite"></p><div class="w-ops">${Array.from({ length: M }, (_, i) => `<button type="button" class="btn sm" data-t="${i + 1}">Quitar ${i + 1}</button>`).join('')}</div>`;
      const stones = host.querySelector('.g-stones'); const out = host.querySelector('.w-out'); const btns = [...host.querySelectorAll('[data-t]')];
      const paint = () => { stones.setAttribute('aria-label', `${n} piedras`); [...stones.children].forEach((x, i) => x.classList.toggle('gone', i >= n)); out.innerHTML = `<b>${n}</b> · ${msg}`; btns.forEach((b, i) => { b.disabled = busy || n < i + 1; }); };
      on(host, '[data-t]', (b) => {
        n -= Number(b.dataset.t); sfx('tick');
        if (!n) { msg = 'Te llevas la última. ¡Ganas!'; busy = true; paint(); onWin(); return; }
        busy = true; msg = 'La máquina piensa…'; paint();
        setTimeout(() => { if (!host.isConnected) return; const k = n % (M + 1) || 1; n -= k; busy = false; msg = `La máquina quita ${k}.`; if (!n) { busy = true; msg = 'La máquina se lleva la última.'; paint(); onLose('La máquina se ha llevado la última piedra.'); } else paint(); }, 700);
      });
      paint();
    },
  },

  luces: {
    name: 'Luces fuera', area: 'matematicas', skill: 'Álgebra binaria', desc: 'Cada botón cambia su luz y las vecinas. Apágalas todas.', time: '2 min',
    how: 'El orden no importa y pulsar dos veces lo mismo no hace nada. Prueba a ir fila por fila.',
    make: (level, rand) => { const n = level < 3 ? 3 : level < 7 ? 4 : 5; const press = rand.shuffle(Array.from({ length: n * n }, (_, i) => i)).slice(0, Math.min(n * n, level + 1)); return { n, press }; },
    play(host, { cfg, sfx, onWin }) {
      const { n } = cfg; const lit = Array(n * n).fill(false); let moves = 0; let done = false;
      const flip = (i) => { const r = Math.floor(i / n); const c = i % n; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = r + a; const x = c + b; if (y >= 0 && x >= 0 && y < n && x < n) lit[y * n + x] = !lit[y * n + x]; } };
      cfg.press.forEach(flip); const start = [...lit];
      host.innerHTML = `<div class="g-lights" style="--n:${n}">${lit.map((_, i) => `<button type="button" data-i="${i}"></button>`).join('')}</div><div class="w-ops"><span class="w-out"></span><button type="button" class="btn sm ghost" data-reset>Reiniciar</button></div>`;
      const paint = () => { host.querySelectorAll('[data-i]').forEach((b, i) => { b.className = lit[i] ? 'on' : ''; b.setAttribute('aria-label', `Luz ${i + 1} ${lit[i] ? 'encendida' : 'apagada'}`); }); host.querySelector('.w-out').textContent = `${plural(moves, 'toque', 'toques')} · se puede en ${cfg.press.length}`; };
      on(host, '[data-i]', (b) => { if (done) return; flip(Number(b.dataset.i)); moves++; sfx('tick'); paint(); if (lit.every((v) => !v)) { done = true; onWin(); } });
      on(host, '[data-reset]', () => { if (done) return; start.forEach((v, i) => { lit[i] = v; }); moves = 0; paint(); });
      paint();
    },
  },

  codigo: {
    name: 'Código secreto', area: 'logica', skill: 'Deducción', desc: 'Adivina los colores ocultos. Punto lleno: un color en su sitio. Punto vacío: un color que está, pero en otro sitio.', time: '3 min',
    how: 'Cambia pocas cosas de un intento a otro: así sabrás qué ha provocado cada punto.',
    make: (level, rand) => { const len = level < 3 ? 3 : 4; const k = level < 5 ? 4 : level < 8 ? 5 : 6; return { code: Array.from({ length: len }, () => rand.int(0, k - 1)), k, tries: 8 }; },
    again: (cfg, rand) => ({ ...cfg, code: cfg.code.map(() => rand.int(0, cfg.k - 1)) }),
    play(host, { cfg, sfx, onWin, onLose }) {
      const past = []; let cur = []; let over = false; const L = cfg.code.length; const NAMES = ['ámbar', 'azul', 'rosa', 'verde', 'violeta', 'coral'];
      const peg = (c, x = '') => `<i class="g-peg ${c === undefined ? 'void' : ''}" style="${c === undefined ? '' : `background:${COLORS[c]}`}" ${x}></i>`;
      const paint = () => { host.innerHTML = `<div class="g-rows">${past.map((p) => `<div class="g-row">${p.g.map((c) => peg(c)).join('')}<span class="g-clues" aria-label="${p.s} en su sitio, ${p.w} en otro sitio">${'<b></b>'.repeat(p.s)}${'<u></u>'.repeat(p.w)}</span></div>`).join('')}${over ? '' : `<div class="g-row now">${Array.from({ length: L }, (_, i) => peg(cur[i])).join('')}<span class="w-note">${cfg.tries - past.length} intentos</span></div>`}</div>
        <div class="w-pool">${Array.from({ length: cfg.k }, (_, i) => `<button type="button" class="g-peg btnpeg" data-c="${i}" style="background:${COLORS[i]}" aria-label="Color ${NAMES[i]}"></button>`).join('')}</div>
        <div class="w-ops"><button type="button" class="btn sm ghost" data-back ${cur.length ? '' : 'disabled'}>Borrar</button><button type="button" class="btn sm primary" data-go ${cur.length === L ? '' : 'disabled'}>Probar</button></div>`; };
      on(host, '[data-c]', (b) => { if (over || cur.length >= L) return; cur.push(Number(b.dataset.c)); paint(); });
      on(host, '[data-back]', () => { cur.pop(); paint(); });
      on(host, '[data-go]', () => {
        const s = cur.filter((c, i) => c === cfg.code[i]).length; let all = 0;
        for (let c = 0; c < cfg.k; c++) all += Math.min(cur.filter((x) => x === c).length, cfg.code.filter((x) => x === c).length);
        past.push({ g: cur, s, w: all - s }); cur = []; sfx('tick');
        if (s === L) { over = true; paint(); onWin(); } else if (past.length >= cfg.tries) { over = true; past.push({ g: cfg.code, s: L, w: 0 }); paint(); onLose('El código era el de la última fila.'); } else paint();
      });
      paint();
    },
  },

  moneda: {
    name: 'Moneda falsa', area: 'ciencia', skill: 'Información', desc: 'Una moneda pesa más. Encuéntrala con muy pocas pesadas.', time: '2 min',
    how: 'Cada pesada tiene tres resultados posibles. Haz que los tres sean igual de probables.',
    make: (level, rand) => { const [n, w] = level < 2 ? [3, 1] : level < 4 ? [9, 2] : [12, 3]; const m = level >= 6 ? 27 : n; return { n: m, w: level >= 6 ? 3 : w, bad: rand.int(0, m - 1) }; },
    again: (cfg, rand) => ({ ...cfg, bad: rand.int(0, cfg.n - 1) }),
    play(host, { cfg, sfx, onWin, onLose }) {
      const side = Array(cfg.n).fill(0); let left = cfg.w; const log = []; let guess = false; let over = false;
      const paint = () => { host.innerHTML = `<div class="g-scale"><div><small>Izquierda</small>${side.map((s, i) => (s === 1 ? `<b>${i + 1}</b>` : '')).join('')}</div><div><small>Derecha</small>${side.map((s, i) => (s === 2 ? `<b>${i + 1}</b>` : '')).join('')}</div></div>
        <div class="g-coins">${side.map((s, i) => `<button type="button" data-i="${i}" class="s${s}" aria-label="Moneda ${i + 1}">${i + 1}</button>`).join('')}</div>
        <p class="w-note">${guess ? 'Toca la moneda falsa.' : 'Toca una moneda: izquierda, derecha o fuera.'}</p>${log.map((l) => `<p class="w-log">${l}</p>`).join('')}
        <div class="w-ops"><button type="button" class="btn sm" data-w ${left && !guess && side.some((s) => s === 1) && side.some((s) => s === 2) ? '' : 'disabled'}>Pesar (quedan ${left})</button><button type="button" class="btn sm ${guess ? 'primary' : ''}" data-g>${guess ? 'Seguir pesando' : 'Ya sé cuál es'}</button></div>`; };
      on(host, '[data-i]', (b) => { if (over) return; const i = Number(b.dataset.i); if (guess) { over = true; if (i === cfg.bad) onWin(); else onLose(`Era la ${cfg.bad + 1}.`); return; } side[i] = (side[i] + 1) % 3; paint(); });
      on(host, '[data-w]', () => { const a = side.filter((s) => s === 1).length; const b = side.filter((s) => s === 2).length; const heavy = side[cfg.bad]; const L = side.map((s, i) => (s === 1 ? i + 1 : 0)).filter(Boolean).join(' '); const R = side.map((s, i) => (s === 2 ? i + 1 : 0)).filter(Boolean).join(' '); const wa = a * 10 + (heavy === 1 ? 1 : 0); const wb = b * 10 + (heavy === 2 ? 1 : 0); log.push(`<b>${L}</b> ${wa > wb ? 'pesan más que' : wa < wb ? 'pesan menos que' : 'pesan igual que'} <b>${R}</b>`); left--; sfx('tick'); if (!left) guess = true; paint(); });
      on(host, '[data-g]', () => { guess = !left || !guess; paint(); });
      paint();
    },
  },

  hanoi: {
    name: 'Torres de Hanói', area: 'programacion', skill: 'Recursión', desc: 'Lleva la torre a la derecha sin poner un disco grande sobre uno pequeño.', time: '3 min',
    how: 'Para mover 3 discos, primero hay que saber mover 2. Con n discos bastan 2ⁿ − 1 movimientos.',
    make: (level) => ({ n: Math.min(6, 2 + level) }),
    play(host, { cfg, sfx, onWin }) {
      const p = [Array.from({ length: cfg.n }, (_, i) => cfg.n - i), [], []]; let sel = null; let moves = 0; let done = false;
      const paint = () => flip(host, () => { host.innerHTML = `<div class="g-hanoi">${p.map((t, i) => `<button type="button" data-tower="${i}" class="${sel === i ? 'sel' : ''}" aria-label="Torre ${i + 1}: ${t.length ? `discos ${t.join(', ')}` : 'vacía'}">${t.map((d, k) => `<i data-f="${d}" style="width:${24 + (d / cfg.n) * 74}%;background:${COLORS[(d - 1) % 6]};${sel === i && k === t.length - 1 ? 'transform:translateY(-14px)' : ''}"></i>`).join('')}</button>`).join('')}</div><p class="w-out">${plural(moves, 'movimiento', 'movimientos')} · el mínimo es ${2 ** cfg.n - 1}</p>`; });
      on(host, '[data-tower]', (b) => { if (done) return; const i = Number(b.dataset.tower); if (sel === null) { if (p[i].length) sel = i; } else { const d = p[sel][p[sel].length - 1]; const top = p[i][p[i].length - 1]; if (i !== sel && (!top || top > d)) { p[sel].pop(); p[i].push(d); moves++; sfx('tick'); } else if (i !== sel) sfx('no'); sel = null; } paint(); if (p[2].length === cfg.n) { done = true; onWin(); } });
      paint();
    },
  },

  robot: {
    name: 'Robot', area: 'programacion', skill: 'Programar', desc: 'Escribe el programa más corto que lleve al robot a la meta.', time: '3 min', step: true,
    how: 'Busca lo que se repite y mételo en un bucle.',
    make: (level) => { const m = MAZES[Math.min(MAZES.length, level) - 1]; return { step: { t: 'robot', q: 'Lleva el robot hasta la meta.', ...m, why: 'Lo que se repite va dentro del bucle.' } }; },
  },

  circuito: {
    name: 'Circuitos', area: 'programacion', skill: 'Puertas lógicas', desc: 'Enciende la luz moviendo los interruptores.', time: '1 min',
    how: 'Empieza por la salida y ve hacia atrás: ¿qué necesita cada puerta?',
    make: (level, rand) => {
      const names = ['A', 'B', 'C', 'D', 'E'].slice(0, Math.min(5, 2 + Math.floor(level / 2)));
      for (let tries = 0; ; tries++) {
        const nodes = rand.shuffle(names).map((n) => (rand.next() < 0.35 ? ['not', n] : n));
        while (nodes.length > 1) { const a = nodes.shift(); const b = nodes.shift(); const op = rand.pick(level < 3 ? ['and', 'or'] : ['and', 'or', 'xor', 'nand']); nodes.push([op, a, b]); }
        let ok = 0; for (let m = 0; m < 2 ** names.length; m++) if (evalExpr(nodes[0], Object.fromEntries(names.map((k, i) => [k, !!(m & (1 << i))])))) ok++;
        const off = !evalExpr(nodes[0], {});
        if ((off && ok > 0 && ok <= Math.max(1, 2 ** names.length / 4)) || (tries > 200 && off && ok)) return { expr: nodes[0], names };
      }
    },
    play(host, { cfg, sfx, onWin }) {
      const v = Object.fromEntries(cfg.names.map((k) => [k, false])); let done = false;
      host.innerHTML = `<div class="w-live"></div><div class="w-switches">${cfg.names.map((k) => `<button type="button" role="switch" class="w-switch" data-k="${k}"><b>${k}</b><i aria-hidden="true"></i></button>`).join('')}</div>`;
      const paint = () => { host.firstChild.innerHTML = figure(['circuit', { expr: cfg.expr, on: v }]); host.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-checked', v[b.dataset.k])); };
      on(host, '[data-k]', (b) => { if (done) return; v[b.dataset.k] = !v[b.dataset.k]; sfx('tick'); paint(); if (evalExpr(cfg.expr, v)) { done = true; onWin(); } });
      paint();
    },
  },

  mapa: {
    name: 'Colorea el grafo', area: 'logica', skill: 'Grafos', desc: 'Pinta los puntos sin que dos unidos compartan color.', time: '2 min', step: true,
    how: 'Empieza por el punto con más vecinos.',
    make: (level, rand) => { const [c, r] = level < 3 ? [3, 2] : level < 6 ? [3, 3] : [4, 3]; for (;;) { const g = planar(c, r, rand); for (const k of [3, 4]) if (colorGraph({ ...g, k })) return { step: { t: 'color', q: `Colorea los puntos con ${k} colores.`, ...g, k, why: 'Todo mapa plano se puede pintar con 4 colores: es un teorema demostrado en 1976 con ayuda de un ordenador.' } }; } },
  },

  sudoku: {
    name: 'Mini sudoku', area: 'logica', skill: 'Deducción', desc: 'Filas, columnas y cajas sin repetir. Pequeño, pero con lógica completa.', time: '3 min',
    how: 'Busca la fila, columna o caja a la que le falte menos.',
    make: (level, rand) => {
      const n = level < 4 ? 4 : 6; const bw = n === 4 ? 2 : 3; const bh = 2; const perm = rand.shuffle(Array.from({ length: n }, (_, i) => i + 1));
      const full = Array.from({ length: n * n }, (_, i) => { const r = Math.floor(i / n); const c = i % n; return perm[(bw * (r % bh) + Math.floor(r / bh) + c) % n]; });
      const g = [...full]; let out = Math.min(n === 4 ? 10 : 22, (n === 4 ? 6 : 12) + level);
      for (const i of rand.shuffle(full.map((_, k) => k))) { if (!out) break; const v = g[i]; g[i] = 0; if (sudokuSolutions(g, n, bw, bh) === 1) out--; else g[i] = v; }
      return { n, bw, bh, g, full };
    },
    play(host, { cfg, sfx, onWin }) {
      const { n, bw, bh } = cfg; const v = [...cfg.g]; let sel = v.indexOf(0); let done = false;
      const bad = (i) => v[i] && v.some((x, j) => j !== i && x === v[i] && (Math.floor(j / n) === Math.floor(i / n) || j % n === i % n || (Math.floor(j / n / bh) === Math.floor(i / n / bh) && Math.floor((j % n) / bw) === Math.floor((i % n) / bw))));
      const paint = () => { host.innerHTML = `<div class="g-sudoku" style="--n:${n}">${v.map((x, i) => `<button type="button" data-i="${i}" class="${cfg.g[i] ? 'fix' : ''} ${sel === i ? 'sel' : ''} ${bad(i) ? 'bad' : ''} ${(i % n) % bw === bw - 1 && i % n !== n - 1 ? 'br' : ''} ${Math.floor(i / n) % bh === bh - 1 && Math.floor(i / n) !== n - 1 ? 'bb' : ''}" aria-label="Fila ${Math.floor(i / n) + 1}, columna ${(i % n) + 1}: ${x || 'vacía'}">${x || ''}</button>`).join('')}</div><div class="w-ops">${Array.from({ length: n }, (_, i) => `<button type="button" class="btn sm" data-v="${i + 1}">${i + 1}</button>`).join('')}<button type="button" class="btn sm ghost" data-v="0">Borrar</button></div>`; };
      on(host, '[data-i]', (b) => { const i = Number(b.dataset.i); if (!cfg.g[i] && !done) { sel = i; paint(); } });
      on(host, '[data-v]', (b) => { if (done || sel < 0 || cfg.g[sel]) return; v[sel] = Number(b.dataset.v); sfx('tick'); paint(); if (v.every((x, i) => x && !bad(i))) { done = true; onWin(); } });
      paint();
    },
  },

  calculo: {
    name: 'Cálculo mental', area: 'matematicas', skill: 'Agilidad', desc: 'Diez operaciones contra el reloj.', time: '1 min',
    how: 'Busca el atajo: 19 × 6 es 20 × 6 menos 6.',
    make: (level) => ({ level }),
    play(host, { cfg, rand, ...ctx }) {
      const L = cfg.level;
      quiz(host, { ...ctx, total: 10, need: 8, secs: Math.max(30, 64 - L * 3), ask: () => {
        const kind = rand.pick(L < 2 ? ['+', '-'] : L < 5 ? ['+', '-', '×'] : ['+', '-', '×', '%']); let q; let a;
        if (kind === '+') { const x = rand.int(6, 20 + L * 12); const y = rand.int(6, 20 + L * 12); q = `${x} + ${y}`; a = x + y; } else if (kind === '-') { const y = rand.int(5, 15 + L * 9); a = rand.int(4, 20 + L * 9); q = `${a + y} − ${y}`; } else if (kind === '×') { const x = rand.int(3, 7 + L); const y = rand.int(3, 9 + Math.floor(L / 2)); q = `${x} × ${y}`; a = x * y; } else { const p = rand.pick([10, 20, 25, 50, 5]); const b = rand.int(2, 12) * 20; q = `${p} % de ${b}`; a = (p * b) / 100; }
        const near = [a + 1, a - 1, a + 10, a - 10, a + 2, a - 2, a + 5].filter((x) => x > 0);
        return { q: `<b class="g-big">${q}</b>`, ...options(rand, a, near) };
      } });
    },
  },

  binario: {
    name: 'Binario', area: 'programacion', skill: 'Sistema binario', desc: 'Forma cada número encendiendo bits antes de que acabe el tiempo.', time: '1 min',
    how: 'Empieza por el bit más grande que quepa y resta.',
    make: (level, rand) => { const bits = Math.min(8, 3 + Math.floor((level + 1) / 2)); const t = new Set(); while (t.size < 5) t.add(rand.int(2, 2 ** bits - 1)); return { bits, targets: [...t], secs: 70 }; },
    play(host, { cfg, sfx, onWin, onLose }) {
      let k = 0; let v = Array(cfg.bits).fill(0); let over = false; host.innerHTML = '<div class="g-body"></div>'; const body = host.firstChild;
      const val = () => v.reduce((n, b) => n * 2 + b, 0);
      const paint = () => { body.innerHTML = `<p class="g-count">${k + 1} de ${cfg.targets.length}</p><p class="g-ask"><b class="g-big">${cfg.targets[k]}</b></p><div class="w-bits">${v.map((b, i) => `<button type="button" data-i="${i}" aria-pressed="${!!b}" aria-label="Bit de valor ${2 ** (cfg.bits - 1 - i)}"><small>${2 ** (cfg.bits - 1 - i)}</small><b>${b}</b></button>`).join('')}</div><p class="w-out">Llevas <b>${val()}</b></p>`; };
      const stop = clock(host, cfg.secs, () => { over = true; onLose(`Se acabó el tiempo en el número ${k + 1}.`); });
      on(host, '[data-i]', (b) => { if (over) return; const i = Number(b.dataset.i); v[i] ^= 1; sfx('tick'); if (val() === cfg.targets[k]) { k++; v = Array(cfg.bits).fill(0); if (k === cfg.targets.length) { over = true; stop(); onWin(); return; } } paint(); });
      paint();
    },
  },

  busca: {
    name: 'Más o menos', area: 'programacion', skill: 'Búsqueda binaria', desc: 'Encuentra el número secreto con los intentos justos.', time: '1 min',
    how: 'Pregunta siempre por la mitad: cada respuesta descarta la mitad de lo que queda.',
    make: (level, rand) => { const max = [30, 60, 100, 250, 500, 1000, 5000, 10000][Math.min(7, level - 1)]; return { max, n: rand.int(1, max), tries: Math.ceil(Math.log2(max + 1)) }; },
    again: (cfg, rand) => ({ ...cfg, n: rand.int(1, cfg.max) }),
    play(host, { cfg, sfx, onWin, onLose }) {
      let lo = 1; let hi = cfg.max; let left = cfg.tries; let g = Math.round(cfg.max * 0.3); const log = []; let over = false;
      const paint = () => { const at = (x) => ((x - 1) / Math.max(1, cfg.max - 1)) * 100; host.innerHTML = `<div class="g-range"><i style="left:${at(lo)}%;right:${100 - at(hi)}%"></i></div><p class="w-out" aria-live="polite">Está entre <b>${fmt(lo)}</b> y <b>${fmt(hi)}</b> · ${left} intentos</p>${log.length ? `<p class="w-log">${log[log.length - 1]}</p>` : ''}
        <label class="w-slider"><span><b>Tu número</b><output>${fmt(g)}</output></span><input type="range" min="${lo}" max="${hi}" value="${g}" style="--at:${((g - lo) / Math.max(1, hi - lo)) * 100}%" aria-label="Tu número"></label><div class="w-ops"><button type="button" class="btn sm" data-d="-1" aria-label="Uno menos">−1</button><button type="button" class="btn sm" data-d="1" aria-label="Uno más">+1</button><button type="button" class="btn sm primary" data-go>Probar ${fmt(g)}</button></div>`; };
      host.addEventListener('input', (e) => { g = Number(e.target.value); host.querySelector('output').textContent = fmt(g); host.querySelector('[data-go]').textContent = `Probar ${fmt(g)}`; });
      on(host, '[data-d]', (b) => { g = Math.max(lo, Math.min(hi, g + Number(b.dataset.d))); paint(); });
      on(host, '[data-go]', () => { if (over) return; left--; sfx('tick'); if (g === cfg.n) { over = true; onWin(); return; } if (g < cfg.n) { log.push(`Es mayor que ${fmt(g)}.`); lo = g + 1; } else { log.push(`Es menor que ${fmt(g)}.`); hi = g - 1; } g = Math.max(lo, Math.min(hi, g)); if (!left) { over = true; onLose(`Era el ${fmt(cfg.n)}. Partiendo por la mitad siempre bastan ${cfg.tries} intentos.`); return; } paint(); });
      paint();
    },
  },

  estima: {
    name: '¿Cuánto es?', area: 'ciencia', skill: 'Estimación', desc: 'Acierta el orden de magnitud de cinco cosas del mundo.', time: '2 min',
    how: 'No hace falta el número exacto: cuenta quedarse a menos de 3 veces de distancia.',
    make: (level, rand) => ({ items: rand.shuffle(ESTIMATES).slice(0, 5), need: Math.min(5, 2 + Math.ceil(level / 3)) }),
    again: (cfg, rand) => ({ ...cfg, items: rand.shuffle(ESTIMATES.filter((x) => !cfg.items.includes(x))).slice(0, 5) }),
    play(host, { cfg, sfx, onWin, onLose }) {
      let i = 0; let ok = 0; let shown = false; let e = 0; const val = () => { const r = 10 ** e; const p = 10 ** Math.floor(Math.log10(r)); return Math.round(r / p) * p; };
      const big = (n) => (n >= 1e9 ? `${fmt(n / 1e6, 0)} millones` : n >= 1e6 ? `${fmt(n / 1e6, 1)} millones` : fmt(n));
      const paint = () => { const [q, a, u, lo, hi, note] = cfg.items[i]; host.innerHTML = `<p class="g-count">${i + 1} de 5 · ${ok} aciertos (hacen falta ${cfg.need})</p><p class="g-ask">${esc(q)}</p><p class="w-out"><b class="g-big">${big(val())}</b> ${esc(u)}</p><label class="w-slider"><input type="range" min="${lo}" max="${hi}" step="0.05" value="${e}" style="--at:${((e - lo) / (hi - lo)) * 100}%" ${shown ? 'disabled' : ''} aria-label="Tu estimación"></label>${shown ? `<p class="w-log">Son unos <b>${big(a)}</b> ${esc(u)}. ${esc(note)}</p>` : ''}<div class="w-ops"><button type="button" class="btn sm primary" data-go>${shown ? 'Seguir' : 'Es esto'}</button></div>`; };
      const load = () => { const [, , , lo, hi] = cfg.items[i]; e = (lo + hi) / 2 + 0.6; shown = false; paint(); };
      host.addEventListener('input', (ev) => { e = Number(ev.target.value); host.querySelector('.g-big').textContent = big(val()); });
      on(host, '[data-go]', () => { if (!shown) { const r = val() / cfg.items[i][1]; const good = r <= 3 && r >= 1 / 3; if (good) ok++; sfx(good ? 'tick' : 'no'); shown = true; paint(); return; } i++; if (i < 5) { load(); return; } if (ok >= cfg.need) onWin(); else onLose(`${ok} aciertos de ${cfg.need} necesarios.`); });
      load();
    },
  },

  elementos: {
    name: 'Elementos', area: 'ciencia', skill: 'Tabla periódica', desc: 'Símbolos y nombres de la tabla periódica, a contrarreloj.', time: '1 min',
    how: 'Muchos símbolos raros vienen del latín: Au de aurum, Fe de ferrum.',
    make: (level) => ({ level }),
    play(host, { cfg, rand, ...ctx }) { const pool = rand.shuffle(ELEMENTS.slice(0, Math.min(ELEMENTS.length, 12 + cfg.level * 4))); quiz(host, { ...ctx, total: 10, need: 8, secs: Math.max(35, 62 - cfg.level * 3), ask: (i) => { const [s, n] = pool[i]; return i % 2 ? { q: `¿Símbolo de <b>${n}</b>?`, ...options(rand, s, pool.map((x) => x[0])) } : { q: `<b class="g-big">${s}</b>`, ...options(rand, n, pool.map((x) => x[1])) }; } }); },
  },

  capitales: {
    name: 'Capitales', area: 'vida', skill: 'Geografía', desc: 'Diez capitales del mundo antes de que se acabe el tiempo.', time: '1 min',
    how: 'Ojo con las que no son la ciudad más grande: Ankara, Canberra, Ottawa.',
    make: (level) => ({ level }),
    play(host, { cfg, rand, ...ctx }) { const pool = rand.shuffle(CAPITALS.slice(0, Math.min(CAPITALS.length, 14 + cfg.level * 4))); quiz(host, { ...ctx, total: 10, need: 8, secs: Math.max(35, 62 - cfg.level * 3), ask: (i) => { const [c, k] = pool[i]; return { q: `Capital de <b>${c}</b>`, ...options(rand, k, pool.map((x) => x[1])) }; } }); },
  },
};

export const GAME_IDS = Object.keys(GAMES);
/** Juegos que pueden salir como puzle del día (sin reloj y con solución). */
export const DAILY = ['luces', 'codigo', 'nim', 'sudoku', 'circuito', 'mapa', 'moneda', 'hanoi', 'robot'];
