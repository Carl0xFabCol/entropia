// Kelvin, el tutor: una casilla ámbar con cara. Y los sonidos y vibraciones de las lecciones.

/** Humores: hola, piensa, bien, ups, genial, duerme. vivo: parpadea y respira (uno o dos por pantalla). */
export function kelvin(mood = 'hola', size = 64, vivo = false) {
  const eye = {
    hola: '<circle cx="24" cy="30" r="3.4"/><circle cx="40" cy="30" r="3.4"/>',
    piensa: '<circle cx="26" cy="27" r="3.4"/><circle cx="42" cy="27" r="3.4"/><path d="M36 19l9-2" class="k-line"/>',
    bien: '<path d="M20 31q4-6 8 0M36 31q4-6 8 0" class="k-line"/>',
    ups: '<circle cx="24" cy="31" r="3"/><circle cx="40" cy="31" r="3"/><path d="M18 25l8-3M46 25l-8-3" class="k-line"/>',
    genial: '<path d="M24 24l1.8 4 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2-3.1-2.9 4.2-.5zM40 24l1.8 4 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2-3.1-2.9 4.2-.5z"/>',
    duerme: '<path d="M20 30q4 4 8 0M36 30q4 4 8 0" class="k-line"/>',
  }[mood] || '';
  const mouth = { hola: 'M27 40q5 4 10 0', piensa: 'M29 41h7', bien: 'M25 39q7 8 14 0', ups: 'M28 42q4-3 8 0', genial: 'M24 39q8 11 16 0z', duerme: 'M30 41h4' }[mood] || '';
  return `<svg class="kelvin k-${mood} ${vivo ? 'k-vivo' : ''}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><g class="k-halo"><rect width="64" height="64" rx="21"/><rect x="4" y="4" width="56" height="56" rx="17"/></g><rect class="k-body" x="8" y="8" width="48" height="48" rx="13"/><rect class="k-shine" x="13" y="13" width="17" height="6" rx="3"/><g class="k-face"><g class="k-eyes">${eye}</g><path d="${mouth}" class="k-line ${mood === 'genial' ? 'k-fill' : ''}"/></g></svg>`;
}

/** Kelvin hablando: cara y bocadillo. html ya viene escapado; extra son botones debajo del texto. */
export const kelvinSays = (mood, html, { size = 72, extra = '', cls = '', vivo = true } = {}) => `<div class="k-say ${cls}">${kelvin(mood, size, vivo)}<div class="k-bub"><p>${html}</p>${extra ? `<div class="k-acts">${extra}</div>` : ''}</div></div>`;

let ctx = null;
const TUNES = { tick: [[520, 0, 0.05, 0.05]], ok: [[523, 0, 0.1, 0.09], [784, 0.09, 0.18, 0.09]], no: [[196, 0, 0.16, 0.08]], end: [[523, 0, 0.12, 0.09], [659, 0.11, 0.12, 0.09], [784, 0.22, 0.12, 0.09], [1047, 0.33, 0.35, 0.09]] };
/** Sonidos cortos hechos al momento (sin archivos) y vibración en el móvil. */
export function makeSfx(isOn) {
  return (name) => {
    if (!isOn()) return;
    try { navigator.vibrate?.({ ok: 18, no: [12, 40, 12], end: [20, 40, 20, 40, 40], tick: 6 }[name] || 0); } catch { /* sin vibración */ }
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      for (const [f, at, len, vol] of TUNES[name] || []) {
        const o = ctx.createOscillator(); const g = ctx.createGain(); const t = ctx.currentTime + at;
        o.type = name === 'no' ? 'triangle' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
      }
    } catch { /* sin sonido */ }
  };
}
