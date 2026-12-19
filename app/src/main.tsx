import { render } from 'preact';
import './ui/app.css';
import { registerBuiltins } from './modules';
import { loadOrMigrate, Store, v1Saver } from './core/store';
import { KEY_V1 } from './core/state';
import { normalize as normalizeV1 } from '../../js/store.js';
import { App } from './ui/App';
import { AiStore } from './ai/bridge';
import { scheduleReminders } from './ui/Ajustes';
import { dayCell } from './core/map';
import { makeCtx } from './core/state';
import { todayKey } from './core/dates';

// Las vueltas de inicio de sesión y de GitHub (?acceso=…, ?github=…) las atiende aún la versión anterior.
if (location.search) location.replace(`./antigua/${location.search}${location.hash}`);

registerBuiltins();
// Mientras convivan las dos versiones, la nueva guarda en `entropia:v1` (el formato de la anterior),
// así las dos ven siempre los mismos datos. El paso definitivo a `entropia:v2` llega al retirar /antigua/.
const { state } = loadOrMigrate(localStorage, normalizeV1, false);
const store = new Store(state, v1Saver(localStorage));

// Si la versión anterior (otra pestaña, o al volver a esta) cambió los datos, se recargan.
let lastRaw = localStorage.getItem(KEY_V1);
store.subscribe(() => { lastRaw = localStorage.getItem(KEY_V1); });
const refresh = () => {
  const raw = localStorage.getItem(KEY_V1);
  if (raw === lastRaw) return;
  lastRaw = raw;
  store.replace(loadOrMigrate(localStorage, normalizeV1, false).state);
};
const ai = new AiStore();
addEventListener('storage', (e) => { if (e.key === KEY_V1) refresh(); if (e.key === 'entropia:ia') ai.reload(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });

// Avisos del día (recordatorio y cierre): se reprograman al cambiar algo y al volver a la app.
const remind = () => scheduleReminders(store, todayKey, () => { const c = dayCell(makeCtx(store.state), todayKey(), todayKey()); return { total: c.scheduled, complete: c.complete }; });
let remindTimer: number | undefined;
store.subscribe(() => { clearTimeout(remindTimer); remindTimer = window.setTimeout(remind, 500); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') remind(); });
remind();

render(<App store={store} ai={ai} />, document.getElementById('app')!);
