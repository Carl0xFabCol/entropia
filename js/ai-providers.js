// Llamadas a cada proveedor desde el navegador, con la clave de la persona.
// No hay servidor de Entropía en medio: la petición va directa al proveedor.
// Tres formatos: OpenAI (también OpenRouter), Anthropic y Gemini nativo
// (las claves nuevas de Google, AQ.…, no funcionan con su modo compatible con OpenAI).

export class AiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

const wait = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Abortado', 'AbortError')); }, { once: true });
});

/** Segundos que pide esperar el proveedor antes de reintentar (Retry-After o RetryInfo de Google). */
function retryAfter(res, body) {
  const h = Number(res.headers?.get?.('retry-after'));
  if (h > 0) return h;
  const info = (body?.error?.details || []).find((d) => d?.retryDelay);
  const s = parseFloat(info?.retryDelay);
  return s > 0 ? s : null;
}

/**
 * Hace la petición. Si el proveedor está saturado (5xx) o pide esperar poco (429),
 * reintenta solo hasta dos veces antes de dar el error.
 */
async function call(url, opts, provider) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, opts);
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (globalThis.navigator?.onLine === false) throw new AiError('Sin conexión a internet.');
      // OpenAI a veces corta las llamadas hechas desde un navegador (CORS).
      if (provider === 'OpenAI') throw new AiError('OpenAI no ha aceptado la llamada desde el navegador. Si se repite, usa sus modelos a través de OpenRouter.');
      throw new AiError(`No se pudo conectar con ${provider}.`);
    }
    let body = null;
    try { body = await res.json(); } catch { /* sin cuerpo JSON */ }
    if (res.ok) return body;
    const after = retryAfter(res, body);
    const transient = res.status >= 500 || (res.status === 429 && after !== null && after <= 20);
    if (transient && attempt < 2) {
      await wait(after ? after * 1000 + 300 : 1500 * 2 ** attempt, opts?.signal);
      continue;
    }
    throw new AiError(friendly(res.status, body, provider, after), res.status);
  }
}

export function friendly(status, body, provider = 'El proveedor', after = null) {
  const raw = String(body?.error?.message || body?.message || (typeof body?.error === 'string' ? body.error : '')).trim().slice(0, 220);
  const detail = raw ? ` (${raw})` : '';
  if (status === 401 || /API_KEY_INVALID|invalid.*key|api key not valid/i.test(raw)) return 'La clave no es válida o no tiene permiso.';
  if (status === 403) return `${provider} no permite esta petición con tu clave${detail}.`;
  if (status === 402) return 'No queda saldo en esa cuenta.';
  if (status === 429) {
    if (/quota|limit/i.test(raw) && /free|per.?day|perday|daily/i.test(raw)) return `Has llegado al límite gratuito de ${provider} por hoy. Prueba con otro modelo o mañana.`;
    return `Límite de uso de ${provider} alcanzado${after ? `; vuelve a intentarlo en ${Math.ceil(after)} s` : ''}. Con modelos gratuitos el límite por minuto es bajo${detail}.`;
  }
  if (status === 404) return `Ese modelo ya no está disponible con esta clave. Elige otro${detail}.`;
  if (status >= 500) return `${provider} está saturado o fallando ahora mismo (error ${status}). Lo he reintentado sin suerte; prueba en un rato o con otro modelo${detail}.`;
  return raw ? `${provider} ha rechazado la petición: ${raw}` : `Error de ${provider} (${status}).`;
}

const byNewest = (a, b) => (b.created || 0) - (a.created || 0) || b.id.localeCompare(a.id, 'en', { numeric: true });

/** Modelos que solo saben llamar herramientas y nunca escriben texto: no sirven para conversar. */
export const toolOnly = (m) => /toolcall/i.test(m.id || '') || /constrained (decoding|to the tools)/i.test(m.description || '');

/**
 * ¿Se puede usar gratis? OpenRouter lo dice en el precio (y en el sufijo :free).
 * Google no publica precios en la API: Flash, Flash-Lite y Gemma tienen nivel gratuito
 * (con límites por minuto y por día) si tu proyecto no tiene facturación; Pro no.
 */
export function isFree(provider, model) {
  const id = model?.id || '';
  if (provider === 'openrouter') return !!model?.free || id.endsWith(':free');
  if (provider === 'google') return /(flash|gemma)/.test(id) && !/(pro|image|tts|live)/.test(id);
  return false;
}

/** Comprueba la clave y devuelve los modelos de chat que puede usar: [{ id, name }]. */
export async function listModels(provider, key, signal) {
  if (provider === 'openrouter') {
    await call('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, signal }, 'OpenRouter');
    const body = await call('https://openrouter.ai/api/v1/models', { signal }, 'OpenRouter');
    return (body?.data || [])
      .filter((m) => (m.supported_parameters || []).includes('tools') && !toolOnly(m))
      .map((m) => ({
        id: m.id, name: m.name || m.id, created: m.created,
        free: Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0,
        audio: (m.architecture?.input_modalities || []).includes('audio'),
        vision: (m.architecture?.input_modalities || []).includes('image'),
        reasoning: (m.supported_parameters || []).includes('reasoning') && /reason|think/i.test(`${m.id} ${m.description || ''}`),
        ctx: m.context_length || 0,
        description: m.description || '',
      }))
      .sort(byNewest);
  }
  if (provider === 'anthropic') {
    const body = await call('https://api.anthropic.com/v1/models?limit=100', { headers: anthropicHeaders(key), signal }, 'Anthropic');
    return (body?.data || []).map((m) => ({ id: m.id, name: m.display_name || m.id }));
  }
  if (provider === 'openai') {
    const body = await call('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` }, signal }, 'OpenAI');
    return (body?.data || [])
      .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !/(audio|realtime|transcribe|tts|image|search|instruct|embedding|codex|moderation|deep-research|-pro(-|$))/.test(m.id))
      .map((m) => ({ id: m.id, name: m.id, created: m.created }))
      .sort(byNewest);
  }
  if (provider === 'google') {
    const body = await call('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, signal }, 'Google');
    return (body?.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/(embedding|tts|image|audio|live|robotics|computer-use)/.test(m.name))
      .map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name, description: m.description || '', ctx: m.inputTokenLimit || 0, vision: true }))
      .sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
  }
  throw new AiError('Proveedor desconocido.');
}

function anthropicHeaders(key) {
  return {
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
    'content-type': 'application/json',
  };
}

// ——— Adaptadores de conversación ———
// start(system, history) crea la conversación en el formato del proveedor;
// send(conv) devuelve { text, calls: [{ id, name, args }], raw };
// addResults(conv, raw, results) añade la respuesta y los resultados de las herramientas.

const openaiStyle = (url, extraHeaders = {}) => ({
  start: (system, history) => [{ role: 'system', content: system }, ...history.map((m) => ({ role: m.role, content: m.text }))],
  async send(conv, { key, model, tools, signal, provider, noTools = false }) {
    const body = await call(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify({
        model,
        messages: conv,
        ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })), ...(noTools ? { tool_choice: 'none' } : {}) } : {}),
      }),
      signal,
    }, provider);
    const msg = body?.choices?.[0]?.message;
    if (!msg) throw new AiError(body?.error?.message ? friendly(0, body, provider) : 'Respuesta vacía del modelo.');
    const calls = (msg.tool_calls || []).map((c) => ({ id: c.id, name: c.function?.name, args: parseArgs(c.function?.arguments) }));
    const u = body.usage || {};
    return { text: msg.content || '', calls, raw: msg, usage: { input: u.prompt_tokens || 0, output: u.completion_tokens || 0, cost: typeof u.cost === 'number' ? u.cost : null } };
  },
  addResults(conv, raw, results) {
    conv.push({ role: 'assistant', content: raw.content || null, tool_calls: raw.tool_calls });
    for (const r of results) conv.push({ role: 'tool', tool_call_id: r.id, content: JSON.stringify(r.result) });
  },
});

const anthropic = {
  start: (system, history) => ({ system, messages: history.map((m) => ({ role: m.role, content: m.text })) }),
  async send(conv, { key, model, tools, signal, noTools = false }) {
    const body = await call('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: anthropicHeaders(key),
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: conv.system,
        messages: conv.messages,
        ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })), ...(noTools ? { tool_choice: { type: 'none' } } : {}) } : {}),
      }),
      signal,
    }, 'Anthropic');
    const blocks = body?.content || [];
    return {
      text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
      calls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input || {} })),
      raw: blocks,
      usage: { input: (body?.usage?.input_tokens || 0) + (body?.usage?.cache_read_input_tokens || 0) + (body?.usage?.cache_creation_input_tokens || 0), output: body?.usage?.output_tokens || 0, cost: null },
    };
  },
  addResults(conv, raw, results) {
    conv.messages.push({ role: 'assistant', content: raw });
    conv.messages.push({ role: 'user', content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: JSON.stringify(r.result) })) });
  },
};

const google = {
  start: (system, history) => ({
    systemInstruction: { parts: [{ text: system }] },
    contents: history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
  }),
  async send(conv, { key, model, tools, signal, noTools = false }) {
    const body = await call(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: conv.systemInstruction,
        contents: conv.contents,
        ...(tools.length ? { tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }], ...(noTools ? { toolConfig: { functionCallingConfig: { mode: 'NONE' } } } : {}) } : {}),
      }),
      signal,
    }, 'Google');
    const cand = body?.candidates?.[0];
    const content = cand?.content || { role: 'model', parts: [] };
    const parts = content.parts || [];
    if (!parts.length && body?.promptFeedback?.blockReason) throw new AiError(`Google ha bloqueado el mensaje (${body.promptFeedback.blockReason}).`);
    if (!parts.length && cand?.finishReason && cand.finishReason !== 'STOP') {
      const why = { MALFORMED_FUNCTION_CALL: 'el modelo se ha liado al proponer un cambio', SAFETY: 'filtro de seguridad', MAX_TOKENS: 'respuesta demasiado larga', RECITATION: 'posible texto con derechos' }[cand.finishReason] || cand.finishReason;
      throw new AiError(`Gemini no ha terminado la respuesta: ${why}. Prueba a repetirlo o con otro modelo.`);
    }
    const um = body?.usageMetadata || {};
    return {
      usage: { input: um.promptTokenCount || 0, output: (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0), cost: null },
      text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(''),
      calls: parts.filter((p) => p.functionCall).map((p, i) => ({ id: `g${i}`, name: p.functionCall.name, args: p.functionCall.args || {} })),
      raw: content,
    };
  },
  addResults(conv, raw, results) {
    // Se devuelve el turno del modelo tal cual: Gemini necesita sus firmas de razonamiento.
    conv.contents.push({ role: 'model', parts: raw.parts || [] });
    conv.contents.push({ role: 'user', parts: results.map((r) => ({ functionResponse: { name: r.name, response: { result: r.result } } })) });
  },
};

export const adapters = {
  openrouter: openaiStyle('https://openrouter.ai/api/v1/chat/completions'),
  openai: openaiStyle('https://api.openai.com/v1/chat/completions'),
  anthropic,
  google,
};

function parseArgs(s) {
  if (!s) return {};
  if (typeof s === 'object') return s;
  try { return JSON.parse(s); } catch { return {}; }
}

// ——— Transcripción de voz ———
const TRANSCRIBE_PROMPT = 'Transcribe literalmente este audio, en el idioma en que se habla (normalmente español). Añade la puntuación. Devuelve solo la transcripción, sin comentarios ni comillas. Si no se oye nada, devuelve una cadena vacía.';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new AiError('No se pudo leer el audio.'));
    r.readAsDataURL(blob);
  });
}

/** Modelo de OpenRouter que entienda audio: gratis si hay, y mejor un Gemini Flash. */
async function openrouterAudioModel(signal) {
  const body = await call('https://openrouter.ai/api/v1/models', { signal }, 'OpenRouter');
  const audio = (body?.data || []).filter((m) => (m.architecture?.input_modalities || []).includes('audio'));
  const free = (m) => Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0;
  const flash = (m) => /gemini.*flash/.test(m.id);
  const pick = audio.find((m) => free(m) && flash(m)) || audio.find(free) || audio.find(flash) || audio[0];
  if (!pick) throw new AiError('OpenRouter no tiene ahora ningún modelo que entienda audio.');
  return pick.id;
}

/** Transcribe un WAV con la clave indicada ({ provider, key, models }). */
export async function transcribe(k, wav, signal) {
  if (k.provider === 'google') {
    const ids = (k.models || []).map((m) => m.id);
    const model = ids.find((id) => /flash-lite/.test(id)) || ids.find((id) => /flash/.test(id)) || 'gemini-flash-latest';
    const body = await call(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': k.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: await blobToBase64(wav) } }, { text: TRANSCRIBE_PROMPT }] }] }),
      signal,
    }, 'Google');
    const um = body?.usageMetadata || {};
    const text = (body?.candidates?.[0]?.content?.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
    return { text: text.trim(), model, usage: { input: um.promptTokenCount || 0, output: (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0), cost: null } };
  }
  if (k.provider === 'openrouter') {
    const model = await openrouterAudioModel(signal);
    const body = await call('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${k.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [{ type: 'text', text: TRANSCRIBE_PROMPT }, { type: 'input_audio', input_audio: { data: await blobToBase64(wav), format: 'wav' } }] }],
      }),
      signal,
    }, 'OpenRouter');
    const u = body?.usage || {};
    return { text: String(body?.choices?.[0]?.message?.content || '').trim(), model, usage: { input: u.prompt_tokens || 0, output: u.completion_tokens || 0, cost: typeof u.cost === 'number' ? u.cost : null } };
  }
  if (k.provider === 'openai') {
    const model = 'gpt-4o-mini-transcribe';
    const form = new FormData();
    form.append('file', wav, 'voz.wav');
    form.append('model', model);
    const body = await call('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${k.key}` }, body: form, signal }, 'OpenAI');
    const u = body?.usage || {};
    return { text: String(body?.text || '').trim(), model, usage: { input: u.input_tokens || 0, output: u.output_tokens || 0, cost: null } };
  }
  throw new AiError('Esta clave no sirve para transcribir audio.');
}
