// Recordatorio diario para aprender.
// Una PWA sin servidor solo puede avisar mientras el navegador mantiene viva la app
// (abierta o en segundo plano reciente).

let timer = null;
const SENT_KEY = 'entropia:aviso';

export const permission = () => ('Notification' in globalThis ? Notification.permission : 'unsupported');

export async function askPermission() {
  if (permission() === 'default') return Notification.requestPermission();
  return permission();
}

function msUntil(hhmm, now = new Date()) {
  const [h, m] = hhmm.split(':').map(Number);
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  return at - now;
}

function lastSent() {
  try { return localStorage.getItem(SENT_KEY); } catch { return null; }
}

async function notify(title, body) {
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'entropia' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return reg.showNotification(title, opts);
  } catch { /* sigue con la API directa */ }
  return new Notification(title, opts);
}

/** Programa el aviso de hoy. `getDay()` devuelve { key, done } en el momento de avisar: si ya has aprendido, no molesta. */
export function schedule(time, getDay) {
  clearTimeout(timer);
  if (!time || permission() !== 'granted') return;
  const ms = msUntil(time);
  if (ms <= 0) return;
  timer = setTimeout(() => {
    const d = getDay();
    if (d.done || lastSent() === d.key) return;
    try { localStorage.setItem(SENT_KEY, d.key); } catch { /* sin espacio */ }
    notify('Entropía', 'Un concepto o 3 problemas encienden la casilla de hoy.');
  }, ms);
}
