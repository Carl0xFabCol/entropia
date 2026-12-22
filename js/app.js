// Armazón de Entropía: estado, navegación, hojas, ajustes y reparto de acciones.
// Las pantallas de aprender están en learn/ui.js y el chat, en chat.js.
import { todayKey, longDate } from './dates.js';
import { load, save, clearAll, emptyState } from './store.js';
import { icons } from './icons.js';
import * as reminders from './reminders.js';
import { createLearn } from './learn/ui.js';
import { learnContext, activeDay } from './learn/engine.js';
import { esc } from './learn/text.js';
import { li } from './learn/icons.js';
import { kelvin } from './learn/kelvin.js';
import { reduced } from './learn/motion.js';
import { initChat, viewIa, chatActions, chatForms, chatSheets, chatAi, aiSection, afterChatRender, reloadChat, resetChat, chatBusy, disarmChat } from './chat.js';

const VERSION = '2.1.0';
let state = load();
let today = todayKey();
const ui = { sheet: null, confirmWipe: false, installEvent: null };
const app = document.getElementById('app');
const sheetRoot = document.getElementById('sheet');

const scheduleReminder = () => reminders.schedule(state.settings.reminder, () => ({ key: today, done: activeDay(state.learn, today) }));

function commit(next) {
  state = next;
  if (!save(state)) toast('No queda espacio en el dispositivo: esto no se ha guardado.');
  render();
  scheduleReminder();
}

function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 2800);
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

// La barra de abajo vive fuera de las pantallas: así no se repinta y la marca se desliza de una a otra.
const TABS = [['aprender', 'Aprender', li.home], ['cursos', 'Cursos', li.book], ['ia', 'Kelvin', kelvin('hola', 38)], ['tu', 'Tú', li.user]];
const navEl = document.createElement('nav');
navEl.className = 'tabs';
navEl.setAttribute('aria-label', 'Secciones');
navEl.hidden = true;
navEl.innerHTML = `<div class="inner"><i class="tab-mark" aria-hidden="true"></i>${TABS.map(([id, label, icon]) => `<a href="#${id}" class="tab-${id}">${icon}${label}</a>`).join('')}</div>`;
app.after(navEl);
let tab = null;
/** Cada pantalla dice qué pestaña le corresponde; se aplica al pintar. */
const nav = (current) => { tab = current; return ''; };
function paintNav() {
  navEl.hidden = !tab;
  if (!tab) return;
  navEl.style.setProperty('--tab', TABS.findIndex(([id]) => id === tab));
  navEl.querySelectorAll('a').forEach((a, i) => { if (TABS[i][0] === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

// ——— Aprender y chat ———
function openAiSettings() {
  openSheet({ type: 'settings' });
  document.getElementById('ajustes-ia')?.scrollIntoView();
}

const learn = createLearn({
  state: () => state,
  today: () => today,
  commit,
  render: () => render(),
  nav,
  toast,
  openSheet: (s) => openSheet(s),
  openSettings: openAiSettings,
  hello: () => `${greeting()} · ${longDate(today)}`,
  gear: () => `<button type="button" class="icon-btn" data-act="settings" aria-label="Ajustes">${icons.gear}</button>`,
  finishOnboarding: async ({ learn: l, reminder }) => {
    if (reminder) await reminders.askPermission();
    commit({ ...state, learn: l, settings: { ...state.settings, reminder: reminder || state.settings.reminder } });
  },
  ai: chatAi,
  covered: () => !!ui.sheet,
});

initChat({
  render: () => render(),
  renderSheet: () => renderSheet(),
  openSheet: (s) => openSheet(s),
  closeSheet: () => closeSheet(),
  sheet: () => ui.sheet?.type,
  route: () => route(),
  nav,
  toast,
  busy: () => !state.learn.start || learn.busy(),
  progress: () => learnContext(state.learn, today, learn.courses),
  courses: () => learn.courses.map((c) => c.name),
  ideas: () => learn.ideas(),
});

// ——— Hojas ———
function sheetSettings() {
  const s = state.settings;
  const perm = reminders.permission();
  const iosHint = /iphone|ipad/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches;
  return `
  <h2 id="sheet-title">Ajustes</h2>
  <div>
    <div class="setting"><label for="s-theme">Tema claro</label>
      <input id="s-theme" type="checkbox" role="switch" class="switch" ${s.theme === 'light' ? 'checked' : ''}></div>
    <div class="setting"><label for="s-rem">Recordatorio diario</label>
      <input id="s-rem" type="time" class="input" value="${esc(s.reminder || '')}"></div>
  </div>
  <p class="hint">${perm === 'unsupported' ? 'Este navegador no permite avisos.' : perm === 'denied' ? 'Los avisos están bloqueados en el navegador; actívalos en sus ajustes del sitio.' : 'Deja la hora vacía para desactivarlo. Los avisos llegan mientras la app sigue abierta o en segundo plano.'}</p>
  ${aiSection()}
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Este dispositivo</h3>
    <p class="hint">Tu progreso se guarda solo aquí, en este navegador.</p>
    ${ui.installEvent ? '<button type="button" class="btn block" data-act="install">Instalar Entropía</button>' : ''}
    ${iosHint ? '<p class="hint">Para instalarla en iPhone: botón Compartir y luego «Añadir a pantalla de inicio».</p>' : ''}
    <button type="button" class="btn danger block" data-act="wipe">${ui.confirmWipe ? 'Toca otra vez para borrar todo' : 'Borrar todos los datos'}</button>
    <p class="hint">Borra tu progreso, las claves, las conversaciones y lo que quede de versiones anteriores de Entropía.</p>
    <p class="hint" style="text-align:center">Entropía ${VERSION}</p>
  </div>`;
}

const sheets = { settings: sheetSettings, ...chatSheets, ...learn.sheets };

function renderSheet() {
  const s = ui.sheet;
  if (!s) return;
  const wasOpen = !!sheetRoot.firstElementChild;
  // Al repintar una hoja abierta se conserva dónde estaba el scroll.
  const top = sheetRoot.querySelector('.sheet')?.scrollTop || 0;
  sheetRoot.innerHTML = `
    <div class="sheet-backdrop ${wasOpen ? 'still' : ''}" data-act="close-sheet">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="grab" aria-hidden="true"></div>${sheets[s.type](s)}
      </div>
    </div>`;
  if (wasOpen) sheetRoot.querySelector('.sheet').scrollTop = top;
  else sheetRoot.querySelector('input:not([type=hidden]), button')?.focus({ preventScroll: true });
}

let opener = null;
/** Con una hoja abierta, lo de detrás no recibe foco ni toques. */
const coverRest = (on) => { for (const el of document.body.children) if (el !== sheetRoot && !el.matches('.toast, script')) el.inert = on; };

function openSheet(sheet) {
  if (!ui.sheet) opener = document.activeElement;
  ui.sheet = sheet;
  ui.confirmWipe = false;
  sheetRoot.innerHTML = '';
  renderSheet();
  coverRest(true);
}

function closeSheet() {
  if (!ui.sheet) return;
  ui.sheet = null;
  ui.confirmWipe = false;
  disarmChat();
  coverRest(false);
  const el = sheetRoot.firstElementChild;
  if (reduced()) el.remove();
  else { el.classList.remove('still'); el.classList.add('closing'); el.inert = true; setTimeout(() => el.remove(), 200); }
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}

// La hoja se puede bajar con el dedo desde el tirador.
sheetRoot.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.grab')) return;
  const el = sheetRoot.querySelector('.sheet'); const y0 = e.clientY; const t0 = performance.now(); let dy = 0;
  e.target.setPointerCapture(e.pointerId);
  const move = (m) => { dy = Math.max(0, m.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
  const end = () => {
    e.target.removeEventListener('pointermove', move);
    if (dy > 110 || (dy > 24 && dy / (performance.now() - t0) > 0.6)) { closeSheet(); return; }
    el.style.transform = '';
    if (dy && !reduced()) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  e.target.addEventListener('pointermove', move);
  e.target.addEventListener('pointerup', end, { once: true });
  e.target.addEventListener('pointercancel', end, { once: true });
});

// ——— Render ———
const views = { ...learn.views, ia: viewIa };
const titles = { ...learn.titles, ia: 'Kelvin' };

function route() {
  const r = location.hash.replace(/^#\/?/, '').split('/')[0];
  return r !== 'welcome' && Object.hasOwn(views, r) ? r : 'aprender';
}

/** Cómo volver a encontrar un botón o enlace después de repintar. */
function selectorOf(el) {
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (el.dataset.act) return ['act', 'id', 'k', 'v'].filter((k) => k in el.dataset).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  return el.getAttribute('href') ? `a[href="${CSS.escape(el.getAttribute('href'))}"]` : null;
}

const RAILS = '.rail, .chips.scroll, .go-row';
let shownKey = null;
let shownHtml = '';
/**
 * Pone una pantalla. Si es la misma, conserva el foco y lo desplazado en los carriles, y si además
 * no ha cambiado nada, no toca la página. Solo al cambiar de pantalla hay animación de entrada.
 */
function paint(html, key) {
  const same = key === shownKey;
  if (same && html === shownHtml) return false;
  const active = same && app.contains(document.activeElement) && document.activeElement.id !== 'ai-input' ? document.activeElement : null;
  const sel = active && selectorOf(active);
  const rails = same ? [...app.querySelectorAll(RAILS)].map((e) => e.scrollLeft) : [];
  app.classList.toggle('enter', !same);
  app.innerHTML = html;
  if (rails.some(Boolean)) app.querySelectorAll(RAILS).forEach((e, i) => { if (rails[i]) e.scrollLeft = rails[i]; });
  if (sel) app.querySelector(sel)?.focus({ preventScroll: true });
  shownKey = key;
  shownHtml = html;
  return true;
}

function render() {
  const light = state.settings.theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#F7F4EF' : '#0E0D0C');
  // Con una lección abierta solo se repinta lo que va por encima; el reproductor lleva su propia pantalla.
  const playing = learn.sync();
  tab = null;
  if (playing) { if (shownKey !== 'jugando') paint('', 'jugando'); afterChatRender(false); }
  else if (!state.learn.start) {
    const html = learn.views.welcome();
    app.classList.remove('wide');
    document.title = 'Entropía';
    if (paint(html, `bienvenida:${learn.step()}`)) learn.afterRender();
    afterChatRender(false);
  } else {
    const r = route();
    const chatFocused = document.activeElement?.id === 'ai-input';
    const html = views[r]();
    const key = r === 'empezar' ? `empezar:${learn.step()}` : r === 'curso' ? location.hash : r;
    // Al entrar en el chat se va al último mensaje; al repintarlo, se queda donde estaba.
    const y = key === shownKey ? window.scrollY : null;
    app.classList.toggle('wide', r === 'cursos' || r === 'juegos');
    document.title = `${titles[r]} · Entropía`;
    if (paint(html, key) && r === 'empezar') learn.afterRender();
    afterChatRender(r === 'ia', chatFocused, y);
  }
  paintNav();
  if (ui.sheet) renderSheet();
}

// ——— Acciones ———
const actions = {
  ...learn.actions,
  ...chatActions,
  settings: () => openSheet({ type: 'settings' }),
  'settings-ai': openAiSettings,
  'close-sheet': (el, e) => { if (e.target === el) closeSheet(); },
  install: async () => {
    ui.installEvent?.prompt();
    await ui.installEvent?.userChoice;
    ui.installEvent = null;
    renderSheet();
  },
  wipe: () => {
    if (!ui.confirmWipe) { ui.confirmWipe = true; renderSheet(); return; }
    clearAll();
    resetChat();
    learn.closePlayer();
    state = emptyState();
    closeSheet();
    location.hash = '';
    render();
    scheduleReminder();
  },
};
const forms = { ...learn.forms, ...chatForms };

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) actions[el.dataset.act]?.(el, e);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  forms[f.dataset.form]?.(f);
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 's-theme') commit({ ...state, settings: { ...state.settings, theme: e.target.checked ? 'light' : 'dark' } });
  if (e.target.id === 's-rem') {
    const reminder = e.target.value || null;
    // Sin repintar la hoja: en ordenador la hora se escribe por partes y se perdería el foco.
    state = { ...state, settings: { ...state.settings, reminder } };
    save(state);
    if (reminder) await reminders.askPermission();
    scheduleReminder();
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheet) { e.stopImmediatePropagation(); closeSheet(); } });

// Volver atrás deja la pantalla a la altura a la que estaba.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let trail = [{ hash: location.hash, y: 0 }];
window.addEventListener('hashchange', () => {
  if (fresh && !working()) { location.reload(); return; }
  const here = trail[trail.length - 1];
  if (shownKey !== 'jugando') here.y = window.scrollY;
  const back = trail[trail.length - 2]?.hash === location.hash;
  if (back) trail.pop(); else trail = [...trail.slice(-30), { hash: location.hash, y: 0 }];
  closeSheet();
  render();
  if (route() !== 'ia') window.scrollTo(0, trail[trail.length - 1].y);
});
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; });
window.addEventListener('storage', (e) => {
  if (e.key === 'entropia:aprender') { state = load(); render(); }
  if (e.key === 'entropia:ia') { reloadChat(); render(); }
});

// ——— Versiones nuevas ———
// La app se abre desde la copia guardada. Cuando llega otra versión se recarga sola, pero solo al cambiar
// de pantalla o al dejarla en segundo plano, y nunca a mitad de una lección o de una respuesta.
let fresh = false;
let checkedAt = Date.now();
const working = () => learn.busy() || learn.making() || chatBusy() || !state.learn.start;
function checkUpdate() {
  if (Date.now() - checkedAt < 3600e3) return;
  checkedAt = Date.now();
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => { /* sin conexión */ });
}

// A medianoche cambian el día, el puzle y los repasos.
function tick() {
  const now = todayKey();
  if (now === today) return;
  today = now;
  render();
  scheduleReminder();
}
setInterval(tick, 30e3);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { tick(); checkUpdate(); } else if (fresh && !working()) location.reload();
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const hadOne = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = hadOne; });
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin conexión */ });
}

render();
scheduleReminder();
