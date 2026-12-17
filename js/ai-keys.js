// Modo IA: proveedores, detección de claves y lo que se guarda en este dispositivo.
// Las claves y la conversación van en una clave de localStorage aparte de los datos de la app,
// así nunca salen en una copia de seguridad ni en el CSV.

export const PROVIDERS = {
  openrouter: { name: 'OpenRouter', hint: 'sk-or-…', site: 'https://openrouter.ai/keys' },
  anthropic: { name: 'Claude (Anthropic)', short: 'Claude', hint: 'sk-ant-…', site: 'https://console.anthropic.com/settings/keys' },
  openai: { name: 'OpenAI', hint: 'sk-…', site: 'https://platform.openai.com/api-keys' },
  google: { name: 'Google AI Studio', short: 'Gemini', hint: 'AIza… o AQ.…', site: 'https://aistudio.google.com/apikey' },
};

export const providerName = (id, short = false) => (short && PROVIDERS[id]?.short) || PROVIDERS[id]?.name || id;

/**
 * Reconoce el proveedor por el principio de la clave. Devuelve null si no lo sabe.
 * El orden importa: sk-ant- y sk-or- también empiezan por sk-.
 */
export function detectProvider(raw) {
  const k = String(raw || '').trim();
  if (k.length < 12) return null;
  if (/^sk-ant-/.test(k)) return 'anthropic';
  if (/^sk-or-/.test(k)) return 'openrouter';
  if (/^AIza[\w-]{20,}$/.test(k) || /^AQ\.[\w.-]{20,}$/.test(k)) return 'google';
  if (/^sk-(proj-|svcacct-|admin-)?[\w-]{20,}$/.test(k)) return 'openai';
  return null;
}

/** "sk-or-v1-…a3f9": se ve de qué clave se trata sin enseñarla entera. */
export function maskKey(raw) {
  const k = String(raw || '').trim();
  if (k.length <= 12) return '••••';
  const head = k.match(/^(sk-(?:ant-api\d+|or-v\d+|proj|svcacct|admin)?-?|AIza|AQ\.)/)?.[0] || k.slice(0, 4);
  return `${head}…${k.slice(-4)}`;
}

const KEY = 'entropia:ia';

export function emptyAi() {
  return { keys: [], pick: null, chat: [] };
}

export function loadAi(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || 'null');
    if (!raw || typeof raw !== 'object') return emptyAi();
    return {
      keys: Array.isArray(raw.keys) ? raw.keys.filter((k) => k && PROVIDERS[k.provider] && typeof k.key === 'string') : [],
      pick: raw.pick && typeof raw.pick === 'object' ? raw.pick : null,
      chat: Array.isArray(raw.chat) ? raw.chat.slice(-80) : [],
    };
  } catch {
    return emptyAi();
  }
}

export function saveAi(ai, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify({ ...ai, chat: ai.chat.slice(-80) }));
    return true;
  } catch {
    return false;
  }
}

export function clearAi(storage = globalThis.localStorage) {
  try { storage.removeItem(KEY); } catch { /* nada */ }
}

/** Modelo elegido; si ya no existe (clave borrada), el primero disponible. */
export function currentPick(ai) {
  const ok = (p) => p && ai.keys.some((k) => k.id === p.keyId && (k.models || []).some((m) => m.id === p.model));
  if (ok(ai.pick)) return ai.pick;
  for (const k of ai.keys) {
    if (k.models?.length) return { keyId: k.id, model: preferredModel(k.provider, k.models) };
  }
  return null;
}

/** Un modelo razonable por defecto: rápido y barato, que siga instrucciones y use herramientas. */
export function preferredModel(provider, models) {
  const ids = models.map((m) => m.id);
  const prefs = {
    openrouter: [/^anthropic\/claude-sonnet/, /^google\/gemini-.*flash/, /^openai\/gpt-.*mini/],
    anthropic: [/sonnet/, /haiku/],
    openai: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/, /mini/],
    google: [/flash$/, /flash/],
  }[provider] || [];
  for (const re of prefs) {
    const hit = ids.find((id) => re.test(id));
    if (hit) return hit;
  }
  return ids[0];
}
