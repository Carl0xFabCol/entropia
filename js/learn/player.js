// Reproductor de sesiones: un problema por pantalla, comprobar, explicación y final con recompensas.
// Vive en su propia capa, así los cambios de datos de fondo no lo repintan.
import { figure } from './figures.js';
import { check, isGraded, solution, solutionText } from './checks.js';
import { mount } from './widgets.js';
import { md, inline, esc } from './text.js';
import { kelvin } from './kelvin.js';
import { rng } from './rng.js';
import { describeStep, opener, offlineHint } from './tutor.js';
import { XP } from './engine.js';
import { icons } from '../icons.js';

const CHEER = ['¡Eso es!', '¡Bien visto!', '¡Justo!', '¡Lo tienes!', '¡Exacto!'];
const NUDGE = ['Casi. Dale otra vuelta.', 'Todavía no, pero vas bien.', 'Eso no. Mira qué ha fallado.'];
const PARTIAL = 'entropia:leccion';

export function savedSession(id) {
  try { const p = JSON.parse(localStorage.getItem(PARTIAL)); return p && p.id === id ? p : null; } catch { return null; }
}

/**
 * session: { kind, id, title, sub, area, steps: [{ step, key }], exit, seed }
 * deps: { sfx, solved(n), finish(results, keys) → resumen, go(hash), ai: { ready(), ask(history, ctx, signal) }, reduced }
 */
export function openPlayer(root, session, deps) {
  const { steps, area, kind } = session;
  const strict = kind === 'check'; const { sfx } = deps;
  let i = 0; let results = []; let tries = 0; let helped = false; let phase = 'work'; let widget = null; let ended = false;
  let chat = []; let chatOpen = false; let hints = 0; let asking = null; let cheer = 0;
  const saved = kind === 'lesson' ? savedSession(session.id) : null;
  if (saved && saved.i > 0 && saved.i < steps.length) { i = saved.i; results = saved.results || []; }
  const gradedBefore = (n) => steps.slice(0, n).filter((x) => isGraded(x.step)).length;
  if (results.length !== gradedBefore(i)) { i = 0; results = []; }

  root.innerHTML = `
    <div class="player" style="--c:${area.c};--c2:${area.c2};--deep:${area.deep}" role="dialog" aria-modal="true" aria-label="${esc(session.title)}">
      <header class="pl-top"><button type="button" class="icon-btn" data-p="exit" aria-label="Salir">${icons.close}</button>
        <div class="pl-bar" role="progressbar" aria-label="Avance" aria-valuemin="0" aria-valuemax="${steps.length}">${steps.length <= 12 ? steps.map(() => '<i></i>').join('') : '<i class="solo"></i>'}</div>
        <button type="button" class="pl-tutor" data-p="tutor" aria-label="Preguntar a Kelvin, el tutor" ${strict ? 'hidden' : ''}>${kelvin('hola', 38)}</button></header>
      <main class="pl-main"></main>
      <footer class="pl-foot"></footer>
      <aside class="pl-chat" hidden></aside>
    </div>`;
  const box = root.firstElementChild; const main = box.querySelector('.pl-main'); const foot = box.querySelector('.pl-foot'); const side = box.querySelector('.pl-chat'); const bar = box.querySelector('.pl-bar'); const face = box.querySelector('.pl-tutor');
  document.documentElement.classList.add('playing');
  const cur = () => steps[i].step;
  const persist = () => { if (kind === 'lesson') try { localStorage.setItem(PARTIAL, JSON.stringify({ id: session.id, i, results })); } catch { /* sin espacio */ } };
  const forget = () => { if (kind === 'lesson') try { localStorage.removeItem(PARTIAL); } catch { /* nada */ } };
  const mood = (m) => { face.innerHTML = kelvin(m, 38); };

  function progress() {
    bar.setAttribute('aria-valuenow', i);
    const cells = bar.querySelectorAll('i');
    if (cells.length === 1) { cells[0].style.setProperty('--w', `${(i / steps.length) * 100}%`); return; }
    let g = 0;
    cells.forEach((c, k) => { const r = isGraded(steps[k].step) ? results[g++] : k < i ? 'first' : null; c.className = k === i ? 'now' : k < i ? (r === 'first' ? 'on' : r === 'helped' ? 'on half' : 'on low') : ''; });
  }

  function show() {
    const s = cur(); tries = 0; helped = false; hints = 0; chat = []; phase = 'work'; asking?.abort(); asking = null;
    progress(); mood('hola'); closeChat();
    const wide = ['robot', 'game'].includes(s.t);
    main.innerHTML = `<div class="pl-step ${s.t === 'info' ? 'info' : ''} ${wide ? 'wide' : ''}">
      ${s.t === 'info' ? `<div class="pl-md">${md(s.md)}</div>` : `<h2 class="pl-q" tabindex="-1">${inline(s.q)}</h2>${s.body ? `<div class="pl-md">${md(s.body)}</div>` : ''}`}
      ${s.fig ? `<div class="pl-fig">${figure(s.fig)}</div>` : ''}<div class="pl-widget"></div></div>`;
    main.scrollTop = 0;
    const host = main.querySelector('.pl-widget');
    widget = mount(host, s, { rand: rng(`${session.seed || session.id}:${i}`), sfx, submit: () => { if (phase === 'work' && widget?.ready()) onCheck(); }, change: () => { if (phase === 'wrong') { phase = 'work'; paintFoot(); } else if (phase === 'work') paintFoot(); } });
    paintFoot();
    main.querySelector('.pl-q')?.focus({ preventScroll: true });
  }

  const btn = (act, label, cls = 'primary', dis = false) => `<button type="button" class="btn big ${cls}" data-p="${act}" ${dis ? 'disabled' : ''}>${label}</button>`;
  function paintFoot(msg = '') {
    const s = cur(); foot.className = `pl-foot ${phase}`; let h = '';
    if (phase === 'work') {
      if (!isGraded(s)) h = `<div class="pl-acts">${btn('next', widget.ready() ? 'Continuar' : 'Prueba primero', 'primary', !widget.ready())}</div>`;
      else if (s.t === 'game') h = `<div class="pl-acts"><button type="button" class="btn ghost" data-p="hint">Pista</button>${kind === 'lesson' && tries >= 0 ? '<button type="button" class="btn ghost" data-p="skip">Saltar</button>' : ''}</div>`;
      else h = `<div class="pl-acts">${s.h && !strict && kind !== 'practice' ? '<button type="button" class="btn ghost" data-p="hint">Pista</button>' : ''}${btn('check', 'Comprobar', 'primary', !widget.ready())}</div>`;
    } else if (phase === 'wrong') {
      h = `<div class="pl-say bad" role="status">${kelvin('ups', 40)}<p>${inline(msg || NUDGE[Math.min(tries, NUDGE.length) - 1])}</p></div><div class="pl-acts">${tries >= 2 ? '<button type="button" class="btn ghost" data-p="reveal">Ver la solución</button>' : strict ? '' : '<button type="button" class="btn ghost" data-p="tutor">Pedir ayuda</button>'}${btn('retry', 'Otra vez')}</div>`;
    } else {
      const good = phase === 'right';
      h = `<div class="pl-say ${good ? 'good' : 'bad'}" role="status">${kelvin(good ? 'bien' : 'piensa', 40)}<p><b>${good ? CHEER[cheer % CHEER.length] : msg || 'La solución es esta'}</b>${good && kind !== 'puzzle' && kind !== 'arcade' ? ` <span class="pl-xp">${tries || helped ? `+${kind === 'lesson' || kind === 'custom' ? XP.helped : XP.review}` : `+${kind === 'lesson' || kind === 'custom' ? XP.first : XP.practice}`} XP</span>` : ''}${good ? '' : `<br>${esc(solutionText(s))}`}</p></div>
        ${s.why ? `<details class="pl-why" ${good && !(tries || helped) ? '' : 'open'}><summary>¿Por qué?</summary><div>${md(s.why)}</div></details>` : ''}<div class="pl-acts">${strict || !s.why ? '' : '<button type="button" class="btn ghost" data-p="tutor">Preguntar</button>'}${btn('next', i === steps.length - 1 ? 'Terminar' : 'Continuar')}</div>`;
    }
    foot.innerHTML = h;
  }

  function settle(r) { results.push(r); if (r !== 'shown') deps.solved?.(1); }
  function onCheck() {
    const s = cur(); const r = check(s, widget.get());
    if (r.ok) {
      widget.lock(true); settle(tries || helped ? 'helped' : 'first'); phase = 'right'; cheer++; sfx('ok'); mood('bien'); if (!deps.reduced()) burst(main); paintFoot(); progress();
    } else if (strict) {
      widget.lock(false); widget.unlock(); widget.set(solution(s)); widget.lock(true); settle('shown'); phase = 'shown'; sfx('no'); paintFoot('No era esa. La solución:'); progress();
    } else {
      tries++; phase = 'wrong'; sfx('no'); mood('ups'); widget.lock(false); main.firstElementChild.classList.add('shake'); setTimeout(() => main.firstElementChild?.classList.remove('shake'), 400); paintFoot(r.msg);
      if (['pick', 'num'].includes(s.t) === false) widget.unlock();
    }
  }
  function next() {
    asking?.abort(); i++;
    if (i >= steps.length) { forget(); finish(); return; }
    persist(); show();
  }

  function finish() {
    ended = true; const sum = deps.finish(results, steps.filter((x) => isGraded(x.step)).map((x) => x.key));
    sfx('end'); bar.querySelectorAll('i').forEach((c) => c.classList.add('on')); face.hidden = true; closeChat();
    const right = results.filter((r) => r === 'first').length;
    main.innerHTML = `<div class="pl-end">
      <div class="end-hero">${kelvin(sum.passed ? 'genial' : 'piensa', 132)}</div>
      <h2>${esc(sum.title)}</h2>${sum.text ? `<p class="lead">${inline(sum.text)}</p>` : ''}
      <div class="end-stats"><div><b data-count="${sum.xp}">0</b><span>XP</span></div>${results.length > 1 ? `<div><b>${right}/${results.length}</b><span>a la primera</span></div>` : ''}<div><b>${sum.streak.count}</b><span>${sum.streak.count === 1 ? 'día de racha' : 'días de racha'}</span></div></div>
      <div class="end-week" aria-label="Días aprendidos esta semana">${sum.week.map((d) => `<span class="${d.cls}"><i class="cell ${d.cell}"></i>${d.label}</span>`).join('')}</div>
      ${(sum.notes || []).map((n) => `<p class="end-note">${n.icon || ''}<span>${inline(n.text)}</span></p>`).join('')}
    </div>`;
    main.scrollTop = 0;
    foot.className = 'pl-foot'; foot.innerHTML = `<div class="pl-acts col">${sum.actions.map((a, k) => `<button type="button" class="btn big ${k ? 'ghost' : 'primary'}" data-go="${esc(a.go)}">${esc(a.label)}</button>`).join('')}</div>`;
    const c = main.querySelector('[data-count]'); const t0 = performance.now();
    if (deps.reduced()) c.textContent = sum.xp;
    else { const tick = (t) => { const k = Math.min(1, (t - t0) / 900); c.textContent = Math.round(sum.xp * (1 - (1 - k) ** 3)); if (k < 1 && c.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); burst(main, 26); }
    foot.querySelector('.btn')?.focus({ preventScroll: true });
  }

  // ——— Tutor ———
  function closeChat() { chatOpen = false; side.hidden = true; box.classList.remove('with-chat'); }
  function openChat() {
    chatOpen = true; side.hidden = false; box.classList.add('with-chat');
    if (!chat.length) chat.push({ role: 'assistant', text: phase === 'right' || phase === 'shown' ? '¿Qué parte de la explicación quieres mirar más despacio?' : opener(cur()) });
    paintChat(); side.querySelector('textarea, .chip')?.focus({ preventScroll: true });
  }
  function paintChat() {
    const ai = deps.ai.ready(); const s = cur();
    side.innerHTML = `<div class="ch-head">${kelvin(asking ? 'piensa' : 'hola', 34)}<b>Kelvin</b><button type="button" class="icon-btn sm" data-p="tutor-close" aria-label="Cerrar el tutor">${icons.close}</button></div>
      <div class="ch-msgs" aria-live="polite">${chat.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : m.role === 'error' ? 'err' : 'bot'}">${m.role === 'user' ? esc(m.text) : md(m.text)}</div>`).join('')}${asking ? '<div class="msg bot typing" aria-label="Pensando"><span></span><span></span><span></span></div>' : ''}</div>
      ${ai ? `<div class="chips">${(phase === 'work' || phase === 'wrong' ? ['¿Por dónde empiezo?', 'Dame una pista', 'Ponme un ejemplo parecido'] : ['Explícamelo de otra forma', '¿Para qué sirve esto?']).map((t) => `<button type="button" class="chip" data-ask="${esc(t)}" ${asking ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>
        <form class="ch-form"><textarea rows="1" maxlength="1000" placeholder="Pregunta o cuéntale qué piensas…" aria-label="Mensaje para Kelvin"></textarea><button type="submit" class="send" aria-label="Enviar" ${asking ? 'disabled' : ''}>${icons.send}</button></form>`
    : `<div class="chips"><button type="button" class="chip" data-p="offline">${phase === 'right' || phase === 'shown' ? 'Ver la explicación' : 'Dame otra pista'}</button><button type="button" class="chip" data-p="connect">Conectar una IA para conversar</button></div>`}`;
    const m = side.querySelector('.ch-msgs'); m.scrollTop = m.scrollHeight; if (s.t === 'info') helped = false;
  }
  async function ask(text) {
    const t = String(text || '').trim(); if (!t || asking) return;
    if (phase === 'work' || phase === 'wrong') helped = isGraded(cur());
    chat = chat.filter((m) => m.role !== 'error'); chat.push({ role: 'user', text: t });
    const c = new AbortController(); asking = c; const at = i; paintChat();
    try {
      const solved = phase === 'right' || phase === 'shown';
      // La primera burbuja es del tutor, pero los proveedores exigen que empiece la persona.
      const history = chat.map((m) => ({ role: m.role, text: m.text })); while (history[0]?.role !== 'user') history.shift();
      const answer = await deps.ai.ask(history, { lesson: session.title, course: session.sub, screen: describeStep(cur(), { value: widget.get(), tries, solved }) }, c.signal);
      if (at === i && !c.signal.aborted) chat.push({ role: 'assistant', text: answer });
    } catch (err) { if (err?.name !== 'AbortError' && at === i) chat.push({ role: 'error', text: err?.message || 'No he podido responder.' }); }
    if (asking === c) { asking = null; if (chatOpen) paintChat(); }
  }
  function showHint() { helped = true; if (deps.ai.ready() && !cur().h) { openChat(); return; } const h = cur().h ? { text: cur().h } : offlineHint(cur(), hints++); if (!chat.length || chat[chat.length - 1].text !== h.text) chat.push({ role: 'assistant', text: h.text }); openChat(); }

  function exit() { if (!ended) persist(); deps.go(session.exit); }
  const acts = {
    exit, check: onCheck, next, tutor: () => (chatOpen ? closeChat() : openChat()), 'tutor-close': closeChat, hint: showHint,
    retry: () => { phase = 'work'; widget.unlock(); mood('hola'); paintFoot(); },
    reveal: () => { widget.unlock(); widget.set(solution(cur())); widget.lock(true); settle('shown'); phase = 'shown'; mood('piensa'); paintFoot(); progress(); },
    skip: () => { settle('shown'); next(); },
    offline: () => { if (phase === 'right' || phase === 'shown') chat.push({ role: 'assistant', text: cur().why }); else { helped = isGraded(cur()); hints++; const h = offlineHint(cur(), hints); if (chat[chat.length - 1]?.text !== h.text) chat.push({ role: 'assistant', text: h.text }); } paintChat(); },
    connect: () => { persist(); deps.connect(); },
  };
  const click = (e) => { const g = e.target.closest('[data-go]'); if (g) { deps.go(g.dataset.go); return; } const a = e.target.closest('[data-ask]'); if (a) { ask(a.dataset.ask); return; } const b = e.target.closest('[data-p]'); if (b && !b.disabled) acts[b.dataset.p]?.(); };
  const submit = (e) => { e.preventDefault(); if (e.target.matches('.ch-form')) { const t = e.target.querySelector('textarea'); ask(t.value); } };
  const key = (e) => {
    if (e.target.matches('.ch-form textarea')) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(e.target.value); } return; }
    if (e.key === 'Escape') { if (chatOpen) closeChat(); return; }
    if (e.key !== 'Enter' || ended || e.target.closest('button, summary, input[type=range]')) return;
    const p = foot.querySelector('.btn.primary:not(:disabled)'); if (p) { e.preventDefault(); p.click(); }
  };
  box.addEventListener('input', (e) => { const r = e.target; if (r.type === 'range') r.style.setProperty('--at', `${((r.value - r.min) / (r.max - r.min || 1)) * 100}%`); });
  box.addEventListener('click', click); box.addEventListener('submit', submit); document.addEventListener('keydown', key);
  show();
  return { close() { asking?.abort(); document.removeEventListener('keydown', key); document.documentElement.classList.remove('playing'); root.innerHTML = ''; } };
}

/** Casillas que saltan al acertar. */
function burst(host, n = 12) {
  const b = document.createElement('div'); b.className = 'burst'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = Array.from({ length: n }, (_, k) => { const a = (k / n) * 6.283 + Math.random(); const d = 70 + Math.random() * 120; return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d - 40)}px;--r:${Math.round(Math.random() * 360)}deg;--d:${Math.round(Math.random() * 90)}ms;background:${k % 3 ? 'var(--c)' : 'var(--amber)'}"></i>`; }).join('');
  host.append(b); setTimeout(() => b.remove(), 1200);
}
