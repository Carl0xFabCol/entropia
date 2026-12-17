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

async function call(url, opts, provider) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (navigator.onLine === false) throw new AiError('Sin conexión a internet.');
    // OpenAI a veces corta las llamadas hechas desde un navegador (CORS).
    if (provider === 'OpenAI') throw new AiError('OpenAI no ha aceptado la llamada desde el navegador. Si se repite, usa sus modelos a través de OpenRouter.');
    throw new AiError(`No se pudo conectar con ${provider}.`);
  }
  let body = null;
  try { body = await res.json(); } catch { /* sin cuerpo JSON */ }
  if (!res.ok) throw new AiError(friendly(res.status, body), res.status);
  return body;
}

function friendly(status, body) {
  const raw = body?.error?.message || body?.message || (typeof body?.error === 'string' ? body.error : '');
  if (status === 401 || status === 403 || /API_KEY_INVALID|invalid.*key|api key not valid/i.test(raw)) return 'La clave no es válida o no tiene permiso.';
  if (status === 402) return 'No queda saldo en esa cuenta.';
  if (status === 429) return 'Límite de uso alcanzado o sin saldo. Prueba en un rato o con otro modelo.';
  if (status === 404) return 'Ese modelo no está disponible con esta clave.';
  if (status >= 500) return 'El proveedor no responde ahora mismo. Prueba en un rato.';
  return raw ? `Error del proveedor: ${String(raw).slice(0, 200)}` : `Error del proveedor (${status}).`;
}

const byNewest = (a, b) => (b.created || 0) - (a.created || 0) || b.id.localeCompare(a.id, 'en', { numeric: true });

/** Comprueba la clave y devuelve los modelos de chat que puede usar: [{ id, name }]. */
export async function listModels(provider, key, signal) {
  if (provider === 'openrouter') {
    await call('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, signal }, 'OpenRouter');
    const body = await call('https://openrouter.ai/api/v1/models', { signal }, 'OpenRouter');
    return (body?.data || [])
      .filter((m) => (m.supported_parameters || []).includes('tools'))
      .map((m) => ({ id: m.id, name: m.name || m.id, created: m.created }))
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
      .map((m) => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }))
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
  async send(conv, { key, model, tools, signal, provider }) {
    const body = await call(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify({
        model,
        messages: conv,
        tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
      }),
      signal,
    }, provider);
    const msg = body?.choices?.[0]?.message;
    if (!msg) throw new AiError(body?.error?.message ? friendly(0, body) : 'Respuesta vacía del modelo.');
    const calls = (msg.tool_calls || []).map((c) => ({ id: c.id, name: c.function?.name, args: parseArgs(c.function?.arguments) }));
    return { text: msg.content || '', calls, raw: msg };
  },
  addResults(conv, raw, results) {
    conv.push({ role: 'assistant', content: raw.content || null, tool_calls: raw.tool_calls });
    for (const r of results) conv.push({ role: 'tool', tool_call_id: r.id, content: JSON.stringify(r.result) });
  },
});

const anthropic = {
  start: (system, history) => ({ system, messages: history.map((m) => ({ role: m.role, content: m.text })) }),
  async send(conv, { key, model, tools, signal }) {
    const body = await call('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: anthropicHeaders(key),
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: conv.system,
        messages: conv.messages,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      }),
      signal,
    }, 'Anthropic');
    const blocks = body?.content || [];
    return {
      text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'),
      calls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input || {} })),
      raw: blocks,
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
  async send(conv, { key, model, tools, signal }) {
    const body = await call(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: conv.systemInstruction,
        contents: conv.contents,
        tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }],
      }),
      signal,
    }, 'Google');
    const content = body?.candidates?.[0]?.content || { role: 'model', parts: [] };
    const parts = content.parts || [];
    return {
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
