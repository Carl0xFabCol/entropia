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
import { initChat, viewIa, chatActions, chatForms, chatSheets, chatAi, aiSection, afterChatRender, reloadChat, resetChat } from './chat.js';

const VERSION = '2.0.0';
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
  setTimeout(() => el.remove(), 2400);
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

function nav(current) {
  const tab = (id, label, icon) => `<a href="#${id}" ${current === id ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return `
    <nav class="tabs" aria-label="Secciones"><div class="inner">
      ${tab('aprender', 'Aprender', li.home)}${tab('cursos', 'Cursos', li.book)}${tab('ia', 'Kelvin', kelvin('hola', 26))}${tab('tu', 'Tú', li.user)}
    </div></nav>`;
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
  if (!s) { sheetRoot.innerHTML = ''; return; }
  const wasOpen = !!sheetRoot.firstElementChild;
  // Al repintar una hoja abierta se conserva dónde estaba el scroll.
  const top = sheetRoot.querySelector('.sheet')?.scrollTop || 0;
  const still = wasOpen ? 'animation:none' : '';
  sheetRoot.innerHTML = `
    <div class="sheet-backdrop" data-act="close-sheet" style="${still}">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" style="${still}">
        <div class="grab" aria-hidden="true"></div>${sheets[s.type](s)}
      </div>
    </div>`;
  if (wasOpen) sheetRoot.querySelector('.sheet').scrollTop = top;
  else sheetRoot.querySelector('input:not([type=hidden]), button')?.focus({ preventScroll: true });
}

function openSheet(sheet) {
  ui.sheet = sheet;
  ui.confirmWipe = false;
  sheetRoot.innerHTML = '';
  renderSheet();
}

function closeSheet() {
  ui.sheet = null;
  ui.confirmWipe = false;
  renderSheet();
}

// ——— Render ———
const views = { ...learn.views, ia: viewIa };
const titles = { ...learn.titles, ia: 'Kelvin' };

function route() {
  const r = location.hash.replace(/^#\/?/, '').split('/')[0];
  return r !== 'welcome' && Object.hasOwn(views, r) ? r : 'aprender';
}

function render() {
  const light = state.settings.theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#F7F4EF' : '#0E0D0C');
  // Con una lección abierta solo se repinta lo que va por encima; el reproductor lleva su propia pantalla.
  const playing = learn.sync();
  if (playing) { app.innerHTML = ''; afterChatRender(false); }
  else if (!state.learn.start) {
    app.innerHTML = learn.views.welcome();
    app.classList.remove('wide');
    document.title = 'Entropía';
    learn.afterRender();
    afterChatRender(false);
  } else {
    const r = route();
    const chatFocused = document.activeElement?.id === 'ai-input';
    const y = window.scrollY;
    app.innerHTML = views[r]();
    app.classList.toggle('wide', r === 'cursos' || r === 'juegos');
    document.title = `${titles[r]} · Entropía`;
    if (r === 'empezar') learn.afterRender();
    afterChatRender(r === 'ia', chatFocused, y);
  }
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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheet) closeSheet(); });

window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; });
window.addEventListener('storage', (e) => {
  if (e.key === 'entropia:aprender') { state = load(); render(); }
  if (e.key === 'entropia:ia') { reloadChat(); render(); }
});

// A medianoche cambian el día, el puzle y los repasos.
function tick() {
  const now = todayKey();
  if (now === today) return;
  today = now;
  render();
  scheduleReminder();
}
setInterval(tick, 30e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo sin conexión */ });
}

render();
scheduleReminder();
