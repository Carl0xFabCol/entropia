// Recordatorio diario y aviso de cierre del día.
// Una PWA sin servidor solo puede avisar mientras el navegador mantiene viva la app
// (abierta o en segundo plano reciente). Los avisos con la app cerrada del todo
// necesitan notificaciones push con servidor, que quedan para cuando haya cuenta.

const timers = [];
const SENT_KEY = 'entropia:avisos';

export function supported() {
  return 'Notification' in globalThis;
}

export function permission() {
  return supported() ? Notification.permission : 'unsupported';
}

export async function askPermission() {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

function msUntil(hhmm, now = new Date()) {
  const [h, m] = hhmm.split(':').map(Number);
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  return at - now;
}

function alreadySent(kind, day) {
  try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}')[kind] === day; } catch { return false; }
}

function markSent(kind, day) {
  let sent = {};
  try { sent = JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch { /* vacío */ }
  sent[kind] = day;
  localStorage.setItem(SENT_KEY, JSON.stringify(sent));
}

async function notify(title, body) {
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'entropia' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return reg.showNotification(title, opts);
  } catch { /* sigue con la API directa */ }
  return new Notification(title, opts);
}

/**
 * Programa los avisos de hoy. `getDay()` devuelve { key, total, complete } del día actual
 * en el momento de avisar, para no avisar si ya está todo hecho.
 */
export function schedule(settings, getDay) {
  timers.splice(0).forEach(clearTimeout);
  if (permission() !== 'granted') return;
  const plan = [
    ['diario', settings.reminder, (d) => d.total > d.complete,
      (d) => `Hoy: ${d.complete} de ${d.total}. Tu casilla te espera.`],
    ['cierre', settings.closeReminder, (d) => d.total > d.complete,
      (d) => { const left = d.total - d.complete; return `Te ${left === 1 ? 'queda 1 tarea' : `quedan ${left} tareas`} para cerrar el día.`; }],
  ];
  for (const [kind, time, should, text] of plan) {
    if (!time) continue;
    const fire = () => {
      const d = getDay();
      if (alreadySent(kind, d.key) || !should(d)) return;
      markSent(kind, d.key);
      notify('Entropía', text(d));
    };
    const ms = msUntil(time);
    if (ms > 0) timers.push(setTimeout(fire, ms));
  }
}
