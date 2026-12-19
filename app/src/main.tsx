import { render } from 'preact';
import './ui/app.css';
import { registerBuiltins } from './modules';
import { loadOrMigrate, Store, v2Saver } from './core/store';
import { Connections, markChanged } from './sync/connections';
import { KEY_V2 } from './core/state';
import { normalize as normalizeV1 } from '../../js/store.js';
import { App } from './ui/App';
import { AiStore } from './ai/bridge';
import { scheduleReminders } from './ui/Ajustes';
import { dayCell } from './core/map';
import { makeCtx } from './core/state';
import { todayKey } from './core/dates';


registerBuiltins();
// Los datos viven en `entropia:v2`. La primera vez se migran desde `entropia:v1` (la versión anterior),
// que se queda intacta y con una copia en `entropia:v1-antes-de-v2`.
const { state } = loadOrMigrate(localStorage, normalizeV1, true);
const saveV2 = v2Saver(localStorage);
// Cada cambio hecho aquí se marca (la sincronización con la cuenta lo usa para no pisarlo) y se sube.
const store = new Store(state, (s) => { saveV2(s); if (!conn.applying) { markChanged(); conn.soon(); } });
// Los avisos esperan a que la interfaz esté escuchando (las vueltas de inicio de sesión llegan antes).
const avisos: string[] = ((window as any).__avisos = []);
const conn: Connections = new Connections(store, (msg) => { avisos.push(msg); dispatchEvent(new Event('entropia:aviso')); });

// Si otra pestaña cambió los datos (o al volver a esta), se recargan.
let lastRaw = localStorage.getItem(KEY_V2);
store.subscribe(() => { lastRaw = localStorage.getItem(KEY_V2); });
const refresh = () => {
  const raw = localStorage.getItem(KEY_V2);
  if (raw === lastRaw || !raw) return;
  lastRaw = raw;
  store.replace(loadOrMigrate(localStorage, normalizeV1, false).state);
};
const ai = new AiStore();
addEventListener('storage', (e) => { if (e.key === KEY_V2) refresh(); if (e.key === 'entropia:ia') ai.reload(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { refresh(); conn.syncBridge(); conn.syncRemote(); conn.maybeGithub(); }
});

// Avisos del día (recordatorio y cierre): se reprograman al cambiar algo y al volver a la app.
const remind = () => scheduleReminders(store, todayKey, () => { const c = dayCell(makeCtx(store.state), todayKey(), todayKey()); return { total: c.scheduled, complete: c.complete }; });
let remindTimer: number | undefined;
store.subscribe(() => { clearTimeout(remindTimer); remindTimer = window.setTimeout(remind, 500); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') remind(); });
remind();

render(<App store={store} ai={ai} conn={conn} />, document.getElementById('app')!);

// Vueltas de inicio de sesión y de GitHub (?acceso=…, ?github=…), y la primera sincronización.
conn.handleReturns();
setTimeout(() => { conn.syncBridge(); conn.syncRemote(); conn.maybeGithub(); }, 1500);

// Funciona sin conexión: el service worker guarda la app y sus archivos (solo en la versión publicada).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* sin service worker, sigue igual */ }); });
}
