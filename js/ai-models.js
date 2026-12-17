// Qué es cada modelo y si responde: especialidades en palabras clave y comprobación
// automática de los modelos gratuitos.
import { isFree } from './ai-providers.js';

const RULES = [
  ['razonamiento', /\b(o\d|reason|reasoning|think|thinking|r1|qwq|deep ?think)\b|-r1|razon/i],
  ['código', /\b(code|coder|coding|codestral|devstral|programming|software)\b/i],
  ['agentes', /\b(agent|agentic|tool[- ]?use|tool[- ]?call|function calling)\b|toolcall/i],
  ['visión', /\b(vision|vl|image|multimodal|omni|visual)\b|-vl\b/i],
  ['audio', /\b(audio|speech|voice|omni)\b/i],
  ['contexto largo', /\b(long[- ]context|1m context|million tokens)\b/i],
  ['multilingüe', /\b(multilingual|multi-lingual)\b/i],
  ['rápido', /\b(flash|lite|mini|nano|haiku|fast|lightning|small|tiny|instant|turbo|low latency|efficient|\d(\.\d)?b)\b/i],
  ['potente', /\b(pro|opus|ultra|large|frontier|flagship|maverick|405b|550b|most capable|state[- ]of[- ]the[- ]art)\b/i],
  ['equilibrado', /\b(sonnet|medium|balanced|general[- ]purpose)\b|gpt-\d(\.\d)?$/i],
  ['abierto', /\b(gemma|llama|mistral|qwen|deepseek|glm|nemotron|olmo|open[- ]weight|open[- ]source)\b/i],
];

/**
 * Hasta tres palabras clave en español que dicen para qué sirve un modelo.
 * Mira el id, el nombre y, en OpenRouter y Google, su descripción.
 */
export function specialties(provider, m) {
  const id = `${m.id} ${m.name || ''}`;
  const text = `${id} ${(m.description || '').slice(0, 400)}`;
  const tags = [];
  const add = (t) => { if (!tags.includes(t)) tags.push(t); };
  if (m.reasoning) add('razonamiento');
  for (const [tag, re] of RULES) {
    // Las palabras de tamaño y potencia se miran solo en el nombre: en descripciones salen sin querer.
    const where = tag === 'rápido' || tag === 'potente' || tag === 'equilibrado' ? id : text;
    if (re.test(where)) add(tag);
  }
  if (m.vision) add('visión');
  if (m.audio) add('audio');
  if ((m.ctx || 0) >= 500000) add('contexto largo');
  if (tags.includes('rápido') && tags.includes('potente')) tags.splice(tags.indexOf('potente'), 1);
  if (!tags.length) add('uso general');
  return tags.slice(0, 3);
}

// ——— Comprobación de modelos gratuitos ———
export const HEALTH_TTL = 6 * 3600e3;
export const healthKey = (keyId, modelId) => `${keyId}::${modelId}`;

/** ¿Toca comprobar? Solo los gratuitos y como mucho cada seis horas. */
export function dueForCheck(k, health, now = Date.now()) {
  return (k.models || []).filter((m) => isFree(k.provider, m)).filter((m) => {
    const h = health[healthKey(k.id, m.id)];
    return !h || now - Date.parse(h.at) > HEALTH_TTL;
  });
}

/**
 * Comprueba un modelo gratuito.
 * OpenRouter: mira el estado público de sus servidores (no gasta tu cupo gratuito diario).
 * Google: hace una llamada mínima con tu clave (su cupo es por modelo y holgado).
 * Devuelve { ok: true|false, why }.
 */
export async function checkModel(k, m, signal) {
  try {
    if (k.provider === 'openrouter') {
      const res = await fetch(`https://openrouter.ai/api/v1/models/${m.id.split('/').map(encodeURIComponent).join('/')}/endpoints`, { signal });
      if (!res.ok) return { ok: false, why: res.status === 404 ? 'ya no existe' : `error ${res.status}` };
      const eps = (await res.json())?.data?.endpoints || [];
      const up = eps.filter((e) => e.status === 0 || (e.uptime_last_5m ?? e.uptime_last_30m ?? 0) >= 50);
      return up.length ? { ok: true, why: 'sus servidores responden' } : { ok: false, why: eps.length ? 'servidores caídos ahora' : 'sin servidores' };
    }
    if (k.provider === 'google') {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m.id)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': k.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responde solo: ok' }] }], generationConfig: { maxOutputTokens: 16 } }),
        signal,
      });
      if (res.ok) return { ok: true, why: 'responde con tu clave' };
      if (res.status === 429) return { ok: false, why: 'cupo gratuito agotado por ahora', limited: true };
      return { ok: false, why: res.status === 404 ? 'no disponible con tu clave' : `error ${res.status}` };
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return { ok: null, why: 'sin conexión para comprobarlo' };
  }
  return { ok: null, why: '' };
}
