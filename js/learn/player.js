// Reproductor de sesiones: un problema por pantalla, comprobar, explicación y final con recompensas.
// Vive en su propia capa, así los cambios de datos de fondo no lo repintan.
import { figure } from './figures.js';
import { check, isGraded, solution, solutionText } from './checks.js';
import { mount } from './widgets.js';
import { md, inline, esc } from './text.js';
import { kelvin, kelvinSays } from './kelvin.js';
import { rng } from './rng.js';
import { describeStep, opener, offlineHint, wrongOpener } from './tutor.js';
import { answerText, diagnose, endComment, introFor, runComment, IDLE } from './coach.js';
import { problemXp } from './engine.js';
import { icons } from '../icons.js';

const CHEER = ['¡Eso es!', '¡Bien visto!', '¡Justo!', '¡Lo tienes!', '¡Exacto!'];
const NUDGE = ['Casi. Dale otra vuelta.', 'Todavía no, pero vas bien.', 'Eso no. Mira qué ha fallado.'];
const PARTIAL = 'entropia:leccion';
const IDLE_MS = 40e3;

const readPartial = () => { try { return JSON.parse(localStorage.getItem(PARTIAL)); } catch { return null; } };
/** Lección empezada y sin terminar, o null si no se ha pasado de la primera pantalla. */
export function savedSession(id) {
  const p = readPartial();
  return p && p.id === id && p.i > 0 ? p : null;
}

/**
 * session: { kind, id, title, sub, area, steps: [{ step, key }], exit, seed, repeat, first, lesson }
 * deps: { sfx, solved(n), finish(results, keys) → resumen, go(hash), covered(), panel: { get(), set(v) },
 *         ai: { ready(), ask(history, ctx, signal) }, connect(), reduced }
 */
export function openPlayer(root, session, deps) {
  const { steps, area, kind } = session;
  const strict = kind === 'check'; const { sfx } = deps;
  let i = 0; let results = []; let tries = 0; let helped = false; let phase = 'work'; let widget = null; let ended = false;
  let chat = []; let chatOpen = false; let painted = 0; let draft = ''; let hints = 1; let asking = null; let cheer = 0; let run = 0; let lastFoot = ''; let idle = 0; let nudged = 0; let hadAi = false;
  const gradedBefore = (n) => steps.slice(0, n).filter((x) => isGraded(x.step)).length;
  const saved = kind === 'lesson' ? savedSession(session.id) : null;
  if (saved && saved.i < steps.length && saved.results?.length === gradedBefore(saved.i)) { i = saved.i; results = saved.results; }
  const intro = introFor({ kind: session.kind, lesson: session.lesson, resumed: i > 0, first: session.first });

  root.innerHTML = `
    <div class="player" style="--c:${area.c};--c2:${area.c2};--deep:${area.deep}" role="dialog" aria-modal="true" aria-label="${esc(session.title)}">
      <header class="pl-top"><button type="button" class="icon-btn" data-p="exit" aria-label="Salir">${icons.close}</button>
        <div class="pl-bar" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="${steps.length}">${steps.length <= 12 ? steps.map(() => '<i></i>').join('') : '<i class="solo"></i>'}</div>
        <button type="button" class="pl-tutor" data-p="tutor" aria-label="Preguntar a Kelvin, el tutor" ${strict ? 'hidden' : ''}>${kelvin('hola', 46, true)}</button></header>
      <button type="button" class="pl-bubble" data-p="tutor" hidden></button>
      <main class="pl-main"></main>
      <footer class="pl-foot"></footer>
      <aside class="pl-chat" aria-label="Kelvin, tu tutor" hidden></aside>
      <div class="sr-only" role="status" data-live></div>
    </div>`;
  const box = root.firstElementChild; const main = box.querySelector('.pl-main'); const foot = box.querySelector('.pl-foot'); const side = box.querySelector('.pl-chat'); const bar = box.querySelector('.pl-bar'); const face = box.querySelector('.pl-tutor'); const bubble = box.querySelector('.pl-bubble');
  document.documentElement.classList.add('playing');
  const cur = () => steps[i].step;
  const settled = () => phase === 'right' || phase === 'shown';
  const forget = () => { if (readPartial()?.id === session.id) try { localStorage.removeItem(PARTIAL); } catch { /* nada */ } };
  /** Guarda por dónde vas. Si este problema ya está resuelto, se seguirá en el siguiente. */
  const persist = () => {
    if (kind !== 'lesson' || ended) return;
    const at = settled() && i + 1 < steps.length ? i + 1 : i;
    if (!at) { forget(); return; }
    try { localStorage.setItem(PARTIAL, JSON.stringify({ id: session.id, i: at, results: results.slice(0, gradedBefore(at)) })); } catch { /* sin espacio */ }
  };
  /** ¿Se abre con Kelvin al lado? */
  const beside = () => !strict && kind !== 'arcade' && docked() && !!deps.panel?.get();
  let greeted = false; // el saludo va una vez, encima del primer problema
  let feel = '';
  const mood = (m) => { if (m === feel) return; feel = m; face.innerHTML = kelvin(m, 46, true); };
  /** En pantallas anchas Kelvin se queda al lado; en el móvil sale cuando se le toca. */
  const docked = () => matchMedia('(min-width: 1100px)').matches;

  // ——— Bocadillo: Kelvin dice algo sin abrir la conversación ———
  let bubbleTimer = 0;
  function say(text, ms = 7000) {
    if (strict || chatOpen || !text) return;
    clearTimeout(bubbleTimer); bubble.textContent = text; bubble.hidden = false; box.querySelector('[data-live]').textContent = text;
    bubbleTimer = setTimeout(hush, ms);
  }
  function hush() { clearTimeout(bubbleTimer); bubble.hidden = true; }
  /** Si pasa un rato sin tocar nada, Kelvin se ofrece una vez por problema. */
  function watchIdle() {
    clearTimeout(idle);
    if (strict || ended || phase !== 'work' || !isGraded(cur()) || cur().t === 'game') return;
    idle = setTimeout(() => { if (!chatOpen && phase === 'work' && !document.hidden) { mood('piensa'); say(IDLE[nudged++ % IDLE.length], 9000); } }, IDLE_MS);
  }

  function progress() {
    bar.setAttribute('aria-valuenow', i);
    const cells = bar.querySelectorAll('i');
    if (cells.length === 1) { cells[0].style.setProperty('--w', `${(i / steps.length) * 100}%`); return; }
    let g = 0;
    cells.forEach((c, k) => {
      const over = k < i || (k === i && settled());
      const r = isGraded(steps[k].step) ? results[g++] : over ? 'first' : null;
      const cls = !over ? (k === i ? 'now' : '') : r === 'first' ? 'on' : r === 'helped' ? 'on half' : 'on low';
      if (c.className !== cls) c.className = cls;
    });
  }

  function show() {
    const s = cur(); tries = 0; helped = false; hints = 1; chat = []; painted = 0; phase = 'work'; asking?.abort(); asking = null; lastFoot = '';
    progress(); mood('hola'); hush();
    const wide = ['robot', 'game'].includes(s.t);
    // En una explicación ya habla él: el saludo espera al primer problema.
    const hello = !greeted && s.t !== 'info' && intro && !strict && !beside() ? kelvinSays('hola', inline(intro), { size: 52 }) : ''; if (s.t !== 'info' || i > 0) greeted = true;
    main.innerHTML = `<div class="pl-step ${s.t === 'info' ? 'info' : ''} ${wide ? 'wide' : ''}">${hello}
      ${s.t === 'info' ? `<div class="pl-tell">${kelvin('hola', 60, true)}<div class="k-bub"><div class="pl-md">${md(s.md)}</div></div></div>` : `<h2 class="pl-q" tabindex="-1">${inline(s.q)}</h2>${s.body ? `<div class="pl-md">${md(s.body)}</div>` : ''}`}
      ${s.fig ? `<div class="pl-fig">${figure(s.fig)}</div>` : ''}<div class="pl-widget"></div></div>`;
    main.scrollTop = 0;
    const host = main.querySelector('.pl-widget');
    widget = mount(host, s, { rand: rng(`${session.seed || session.id}:${i}`), sfx, submit: () => { if (phase === 'work' && widget?.ready()) onCheck(); }, change: () => { if (phase === 'wrong') { phase = 'work'; mood('hola'); paintFoot(); } else if (phase === 'work') paintFoot(); } });
    paintFoot();
    if (chatOpen && docked()) openChat(false); else closeChat();
    main.querySelector('.pl-q')?.focus({ preventScroll: true });
    watchIdle();
  }

  const btn = (act, label, cls = 'primary', dis = false) => `<button type="button" class="btn big ${cls}" data-p="${act}" ${dis ? 'disabled' : ''}>${label}</button>`;
  const xpTag = () => { const n = problemXp(kind, !(tries || helped), session.repeat); return n ? ` <span class="pl-xp">+${n} XP</span>` : ''; };
  function paintFoot(msg = '') {
    const s = cur(); let h = '';
    if (phase === 'work') {
      if (!isGraded(s)) h = `<div class="pl-acts">${btn('next', widget.ready() ? 'Continuar' : 'Prueba primero', 'primary', !widget.ready())}</div>`;
      else if (s.t === 'game') h = `<div class="pl-acts">${s.h && !strict ? '<button type="button" class="btn ghost" data-p="hint">Pista</button>' : ''}${kind === 'arcade' || kind === 'puzzle' ? '' : '<button type="button" class="btn ghost" data-p="skip">Saltar</button>'}</div>`;
      else h = `<div class="pl-acts">${s.h && !strict && kind !== 'practice' ? '<button type="button" class="btn ghost" data-p="hint">Pista</button>' : ''}${btn('check', 'Comprobar', 'primary', !widget.ready())}</div>`;
    } else if (phase === 'wrong') {
      h = `<div class="pl-say bad" role="status">${kelvin('ups', 52)}<p>${inline(msg || NUDGE[Math.min(tries, NUDGE.length) - 1])}</p></div><div class="pl-acts">${tries >= 2 ? '<button type="button" class="btn ghost" data-p="reveal">Ver la solución</button>' : '<button type="button" class="btn ghost" data-p="tutor">Pensarlo con Kelvin</button>'}${btn('retry', 'Otra vez')}</div>`;
    } else {
      const good = phase === 'right';
      h = `<div class="pl-say ${good ? 'good' : 'bad'}" role="status">${kelvin(good ? 'bien' : 'piensa', 52)}<p><b>${good ? runComment(run) || CHEER[cheer % CHEER.length] : msg || 'La solución es esta'}</b>${good ? xpTag() : `<br>${esc(solutionText(s))}`}</p></div>
        ${s.why ? `<details class="pl-why" ${good && !(tries || helped) ? '' : 'open'}><summary>¿Por qué?</summary><div>${md(s.why)}</div></details>` : ''}<div class="pl-acts">${strict || !s.why ? '' : '<button type="button" class="btn ghost" data-p="tutor">Preguntar</button>'}${btn('next', i === steps.length - 1 ? 'Terminar' : 'Continuar')}</div>`;
    }
    // Al mover un deslizador se avisa muchas veces por segundo: sin cambios no se toca la página.
    if (h === lastFoot) return;
    lastFoot = h; foot.className = `pl-foot ${phase}`; foot.innerHTML = h;
  }

  function settle(r) { results.push(r); run = r === 'first' ? run + 1 : 0; clearTimeout(idle); hush(); if (r !== 'shown') deps.solved?.(1); }
  function onCheck() {
    const s = cur(); const value = widget.get(); const r = check(s, value);
    if (r.ok) {
      widget.lock(true); settle(tries || helped ? 'helped' : 'first'); phase = 'right'; cheer++; sfx('ok'); mood('bien'); if (!deps.reduced()) burst(main); paintFoot(); progress(); persist(); follow();
    } else if (strict) {
      widget.lock(false); widget.unlock(); widget.set(solution(s)); widget.lock(true); settle('shown'); phase = 'shown'; sfx('no'); paintFoot('No era esa. La solución:'); progress();
    } else {
      const why = r.msg || diagnose(s, value) || '';
      tries++; phase = 'wrong'; sfx('no'); mood('ups'); hush(); widget.lock(false); main.firstElementChild.classList.add('shake'); setTimeout(() => main.firstElementChild?.classList.remove('shake'), 400); paintFoot(why);
      wrong = { why, answer: answerText(s, value) };
      if (['pick', 'num'].includes(s.t) === false) widget.unlock();
      follow();
    }
  }
  let wrong = { why: '', answer: '' };
  /** Con la conversación abierta, Kelvin comenta lo que acaba de pasar en el problema. */
  function follow() {
    if (!chatOpen || asking) return;
    chat.push({ role: 'assistant', text: greet() }); paintChat();
  }
  const greet = () => (settled() ? (tries || helped ? 'Ya está. ¿Qué parte quieres mirar más despacio?' : '¡Bien! Si quieres, dime por qué funciona con tus palabras.') : phase === 'wrong' ? wrongOpener(cur(), wrong.why, wrong.answer) : opener(cur()));
  function next() {
    asking?.abort(); i++; phase = 'work';
    if (i >= steps.length) { forget(); finish(); return; }
    persist(); show();
  }

  function finish() {
    ended = true; clearTimeout(idle); hush();
    const graded = steps.filter((x) => isGraded(x.step));
    const sum = deps.finish(results, graded.map((x) => x.key));
    const words = endComment({ kind, results, steps: graded.map((x) => x.step), passed: sum.passed });
    sfx('end'); bar.querySelectorAll('i').forEach((c) => { c.classList.add('on'); c.style.setProperty('--w', '100%'); }); face.hidden = true; closeChat();
    const right = results.filter((r) => r === 'first').length;
    main.innerHTML = `<div class="pl-end">
      <div class="end-hero">${kelvin(sum.passed ? 'genial' : 'piensa', 132, true)}</div>
      <h2>${esc(sum.title)}</h2>${words ? `<div class="k-bub up"><p>${inline(words)}</p></div>` : ''}${sum.text ? `<p class="lead">${inline(sum.text)}</p>` : ''}
      <div class="end-stats"><div><b data-count="${sum.xp}">0</b><span>XP</span></div>${results.length > 1 ? `<div><b>${right}/${results.length}</b><span>a la primera</span></div>` : ''}<div><b>${sum.streak.count}</b><span>${sum.streak.count === 1 ? 'día de racha' : 'días de racha'}</span></div></div>
      <div class="end-week" role="img" aria-label="Días aprendidos esta semana">${sum.week.map((d) => `<span class="${d.cls}"><i class="cell ${d.cell}"></i>${d.label}</span>`).join('')}</div>
      ${(sum.notes || []).map((n) => `<p class="end-note">${n.icon || ''}<span>${inline(n.text)}</span></p>`).join('')}
    </div>`;
    main.scrollTop = 0;
    foot.className = 'pl-foot'; foot.innerHTML = `<div class="pl-acts col">${sum.actions.map((a, k) => `<button type="button" class="btn big ${k ? 'ghost' : 'primary'}" data-to="${esc(a.go)}">${esc(a.label)}</button>`).join('')}</div>`;
    const c = main.querySelector('[data-count]'); const t0 = performance.now();
    if (deps.reduced()) c.textContent = sum.xp;
    else { const tick = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); c.textContent = Math.round(sum.xp * (1 - (1 - k) ** 3)); if (k < 1 && c.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); if (sum.passed) burst(main, 26); }
    foot.querySelector('.btn')?.focus({ preventScroll: true });
  }

  // ——— Tutor ———
  function closeChat() { chatOpen = false; side.hidden = true; box.classList.remove('with-chat'); }
  function openChat(focus = true) {
    chatOpen = true; side.hidden = false; box.classList.add('with-chat'); hush(); clearTimeout(idle);
    if (!chat.length) { if (i === 0 && phase === 'work' && intro) chat.push({ role: 'assistant', text: intro }); chat.push({ role: 'assistant', text: greet() }); }
    paintChat(); if (focus) side.querySelector('textarea, .chip')?.focus({ preventScroll: true });
  }
  const ideas = () => (settled() ? ['Explícamelo de otra forma', '¿Para qué sirve esto?', 'Ponme uno parecido'] : cur().t === 'info' ? ['Explícamelo de otra forma', 'Ponme un ejemplo', '¿Para qué sirve esto?'] : tries ? ['¿Qué falla en mi respuesta?', 'Dame una pista', 'Ponme un ejemplo parecido'] : ['¿Por dónde empiezo?', 'Dame una pista', 'Ponme un ejemplo parecido']);
  function paintChat() {
    const ai = deps.ai.ready(); hadAi = ai; const typing = side.contains(document.activeElement) && document.activeElement.matches('textarea');
    side.innerHTML = `<div class="ch-head">${kelvin(asking ? 'piensa' : phase === 'right' ? 'bien' : phase === 'wrong' ? 'ups' : 'hola', 48, true)}<div class="grow"><b>Kelvin</b><small>${asking ? 'Pensando…' : 'Está viendo este problema'}</small></div><button type="button" class="icon-btn sm" data-p="tutor-close" aria-label="Cerrar el tutor">${icons.close}</button></div>
      <div class="ch-msgs" aria-live="polite">${chat.map((m, k) => `<div class="msg ${m.role === 'user' ? 'user' : m.role === 'error' ? 'err' : 'bot'} ${k >= painted ? 'new' : ''}">${m.role === 'user' ? esc(m.text) : md(m.text)}</div>`).join('')}${asking ? '<div class="msg bot typing" aria-label="Pensando"><span></span><span></span><span></span></div>' : ''}</div>
      ${ai ? `<div class="chips">${ideas().map((t) => `<button type="button" class="chip" data-ask="${esc(t)}" ${asking ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>
        <form class="ch-form"><textarea rows="1" maxlength="1000" placeholder="Pregunta o cuéntale qué piensas…" aria-label="Mensaje para Kelvin">${esc(draft)}</textarea><button type="submit" class="send" aria-label="Enviar" ${asking ? 'disabled' : ''}>${icons.send}</button></form>`
    : `<div class="chips">${settled() && !cur().why ? '' : `<button type="button" class="chip" data-p="offline">${settled() ? 'Ver la explicación' : 'Dame otra pista'}</button>`}<button type="button" class="chip" data-p="connect">Conectar una IA para conversar</button></div>`}`;
    painted = chat.length;
    const m = side.querySelector('.ch-msgs'); m.scrollTop = m.scrollHeight;
    if (typing) { const t = side.querySelector('textarea'); t?.focus({ preventScroll: true }); t?.setSelectionRange(draft.length, draft.length); }
  }
  async function ask(text) {
    const t = String(text || '').trim(); if (!t || asking) return;
    if (!settled()) helped = isGraded(cur());
    draft = ''; chat = chat.filter((m) => m.role !== 'error'); chat.push({ role: 'user', text: t }); painted = chat.length - 1;
    const c = new AbortController(); asking = c; const at = i; paintChat();
    try {
      // La primera burbuja es del tutor, pero los proveedores exigen que empiece la persona y que se alternen.
      const history = []; for (const m of chat) { const last = history[history.length - 1]; if (last?.role === m.role) last.text += `\n\n${m.text}`; else history.push({ role: m.role, text: m.text }); }
      while (history[0]?.role !== 'user') history.shift();
      const answer = await deps.ai.ask(history, { lesson: session.title, course: session.sub, screen: describeStep(cur(), { value: widget.get(), tries, solved: settled() }) }, c.signal);
      if (at === i && !c.signal.aborted) chat.push({ role: 'assistant', text: answer });
    } catch (err) { if (err?.name !== 'AbortError' && at === i) chat.push({ role: 'error', text: err?.message || 'No he podido responder.' }); }
    if (asking === c) { asking = null; if (chatOpen) paintChat(); }
  }
  /** Siguiente pista escrita que no se haya dicho ya. */
  function pushHint() {
    let h; do h = offlineHint(cur(), hints++); while (!h.last && chat.some((m) => m.text.includes(h.text)));
    if (!chat.some((m) => m.text === h.text)) chat.push({ role: 'assistant', text: h.text });
  }
  function showHint() { helped = true; if (cur().h || !deps.ai.ready()) pushHint(); openChat(); }

  const acts = {
    exit: () => { persist(); deps.go(session.exit); }, check: onCheck, next, hint: showHint,
    tutor: () => { if (chatOpen) { side.querySelector('textarea, .chip')?.focus(); return; } if (docked()) deps.panel?.set(true); openChat(); },
    'tutor-close': () => { if (docked()) deps.panel?.set(false); closeChat(); face.focus({ preventScroll: true }); },
    retry: () => { phase = 'work'; widget.unlock(); mood('hola'); paintFoot(); watchIdle(); },
    reveal: () => { widget.unlock(); widget.set(solution(cur())); widget.lock(true); settle('shown'); phase = 'shown'; mood('piensa'); paintFoot(); progress(); persist(); follow(); },
    skip: () => { settle('shown'); next(); },
    offline: () => { if (settled()) { if (!chat.some((m) => m.text === cur().why)) chat.push({ role: 'assistant', text: cur().why }); } else { helped = isGraded(cur()); pushHint(); } paintChat(); },
    connect: () => { persist(); deps.connect(); },
  };
  // Los juegos y simuladores usan sus propios atributos (data-go, data-b…): aquí solo data-p, data-to y data-ask.
  const click = (e) => { const g = e.target.closest('[data-to]'); if (g) { deps.go(g.dataset.to); return; } const a = e.target.closest('[data-ask]'); if (a) { ask(a.dataset.ask); return; } const b = e.target.closest('[data-p]'); if (b && !b.disabled) acts[b.dataset.p]?.(); };
  const submit = (e) => { e.preventDefault(); if (e.target.matches('.ch-form')) ask(e.target.querySelector('textarea').value); };
  const input = (e) => {
    const r = e.target;
    if (r.type === 'range') r.style.setProperty('--at', `${((r.value - r.min) / (r.max - r.min || 1)) * 100}%`);
    if (r.matches('.ch-form textarea')) draft = r.value;
    watchIdle();
  };
  const key = (e) => {
    if (deps.covered?.()) return; // hay una hoja por encima (ajustes): las teclas son suyas
    if (e.target.matches('.ch-form textarea')) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(e.target.value); } else if (e.key === 'Escape') closeChat(); return; }
    if (e.key === 'Escape') { if (chatOpen) closeChat(); return; }
    if (e.key !== 'Enter' || ended || e.target.closest('button, summary, input[type=range]')) return;
    const p = foot.querySelector('.btn.primary:not(:disabled)'); if (p) { e.preventDefault(); p.click(); }
  };
  box.addEventListener('input', input); box.addEventListener('click', click); box.addEventListener('submit', submit); box.addEventListener('pointerdown', watchIdle); document.addEventListener('keydown', key);
  show();
  if (beside()) openChat(false);
  return {
    /** Tras conectar una clave desde aquí, la conversación pasa a ser con la IA. */
    refresh() { if (chatOpen && !ended && hadAi !== deps.ai.ready()) paintChat(); },
    close() { asking?.abort(); clearTimeout(idle); clearTimeout(bubbleTimer); document.removeEventListener('keydown', key); document.documentElement.classList.remove('playing'); root.innerHTML = ''; },
  };
}

/** Casillas que saltan al acertar. */
function burst(host, n = 12) {
  const b = document.createElement('div'); b.className = 'burst'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = Array.from({ length: n }, (_, k) => { const a = (k / n) * 6.283 + Math.random(); const d = 70 + Math.random() * 120; return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d - 40)}px;--r:${Math.round(Math.random() * 360)}deg;--d:${Math.round(Math.random() * 90)}ms;background:${k % 3 ? 'var(--c)' : 'var(--amber)'}"></i>`; }).join('');
  host.append(b); setTimeout(() => b.remove(), 1200);
}
