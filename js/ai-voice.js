// Mensajes de voz: graba, convierte a WAV y lo transcribe con una de tus claves.
// Orden: Google (tiene nivel gratuito), OpenRouter (modelo con entrada de audio), OpenAI.
// Si solo hay clave de Claude, que no entiende audio, se usa el dictado del navegador si existe.
import { AiError, transcribe } from './ai-providers.js';

export const MAX_SECONDS = 180;

export const canRecord = () => !!(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder);
const SpeechRec = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

/** Qué clave transcribe. Prefiere la del modelo elegido si sirve. */
export function pickTranscriber(keys, pickKeyId) {
  const order = ['google', 'openrouter', 'openai'];
  const usable = keys.filter((k) => order.includes(k.provider));
  const current = usable.find((k) => k.id === pickKeyId);
  if (current) return current;
  return usable.sort((a, b) => order.indexOf(a.provider) - order.indexOf(b.provider))[0] || null;
}

export function voiceAvailable(keys) {
  return (canRecord() && !!pickTranscriber(keys, null)) || !!SpeechRec();
}

/** Grabación con MediaRecorder. stop() devuelve el audio; cancel() lo tira. */
export async function startRecording() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    throw new AiError(err?.name === 'NotAllowedError' ? 'No hay permiso para usar el micrófono. Actívalo en los ajustes del navegador.' : 'No se pudo abrir el micrófono.');
  }
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  rec.start(250);
  const release = () => stream.getTracks().forEach((t) => t.stop());
  return {
    startedAt: Date.now(),
    stop: () => new Promise((resolve) => {
      rec.onstop = () => { release(); resolve(new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' })); };
      rec.stop();
    }),
    cancel: () => { rec.onstop = release; try { rec.stop(); } catch { release(); } },
  };
}

/** Pasa cualquier audio que el navegador sepa leer a WAV mono de 16 kHz (lo aceptan todos). */
export async function toWav(blob) {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = new Ctx();
  let audio;
  try {
    audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close?.();
  }
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * rate)), rate);
  const src = off.createBufferSource();
  src.buffer = audio;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  return encodeWav(pcm, rate);
}

export function encodeWav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** Graba y transcribe con la clave elegida. Devuelve { text, usage, provider, model }. */
export async function transcribeBlob(blob, key, signal) {
  const wav = await toWav(blob);
  return transcribe(key, wav, signal);
}

/** Dictado del navegador (Chrome y Safari lo tienen; Firefox no). Devuelve un control con stop(). */
export function startDictation(onText, onEnd) {
  const R = SpeechRec();
  if (!R) return null;
  const rec = new R();
  rec.lang = document.documentElement.lang === 'es' ? 'es-ES' : navigator.language;
  rec.continuous = true;
  rec.interimResults = true;
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
      else interim += e.results[i][0].transcript;
    }
    onText((finalText + interim).trim());
  };
  rec.onend = () => onEnd(finalText.trim());
  rec.onerror = () => { /* onend llega igual */ };
  rec.start();
  return { startedAt: Date.now(), dictation: true, stop: () => rec.stop(), cancel: () => { rec.onresult = null; rec.abort(); } };
}
