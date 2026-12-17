// Historial de conversaciones con la IA y su memoria a largo plazo.
// Todo vive en `entropia:ia` (solo en este dispositivo, fuera de la copia de seguridad).

export const SESSIONS_MAX = 50;
export const SESSION_MSGS = 80;
export const MEMORY_MAX = 40;
export const MEMORY_LEN = 200;
const TITLE_LEN = 60;

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/** Título por defecto: el primer mensaje de la persona, recortado. */
export function sessionTitle(chat) {
  const first = (chat || []).find((m) => m.role === 'user' && clean(m.text));
  if (!first) return 'Conversación';
  const t = clean(first.text);
  return t.length > TITLE_LEN ? `${t.slice(0, TITLE_LEN - 1).trimEnd()}…` : t;
}

const lastAt = (chat, fallback) => [...(chat || [])].reverse().find((m) => m.at)?.at || fallback;

/** Guarda la conversación abierta en el historial (si tiene algo) y devuelve el estado con el chat vacío. */
export function archiveCurrent(ai, now = new Date().toISOString()) {
  const chat = ai.chat || [];
  let sessions = (ai.sessions || []).filter((s) => s.id !== ai.sessionId);
  if (chat.some((m) => m.role === 'user')) {
    const prev = (ai.sessions || []).find((s) => s.id === ai.sessionId);
    const model = [...chat].reverse().find((m) => m.model)?.model || prev?.model || null;
    sessions = [{
      id: ai.sessionId || rid(),
      title: ai.sessionTitle || sessionTitle(chat),
      created: chat.find((m) => m.at)?.at || now,
      updated: lastAt(chat, now),
      model,
      chat: chat.slice(-SESSION_MSGS),
    }, ...sessions];
  }
  sessions.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return { ...ai, sessions: sessions.slice(0, SESSIONS_MAX), chat: [], sessionId: null, sessionTitle: null };
}

/** Abre una conversación guardada; la actual pasa al historial. */
export function resumeSession(ai, id) {
  const target = (ai.sessions || []).find((s) => s.id === id);
  if (!target || target.id === ai.sessionId) return ai;
  const next = archiveCurrent(ai);
  return {
    ...next,
    sessions: next.sessions.filter((s) => s.id !== id),
    chat: target.chat || [],
    sessionId: target.id,
    sessionTitle: target.title,
  };
}

export function renameSession(ai, id, title) {
  const t = clean(title).slice(0, TITLE_LEN);
  if (!t) return ai;
  if (id === ai.sessionId || id === 'actual') return { ...ai, sessionTitle: t, sessionId: ai.sessionId || rid() };
  return { ...ai, sessions: (ai.sessions || []).map((s) => (s.id === id ? { ...s, title: t } : s)) };
}

export function deleteSession(ai, id) {
  return { ...ai, sessions: (ai.sessions || []).filter((s) => s.id !== id) };
}

/** Lista para la hoja de historial: la actual primero (si tiene mensajes) y luego las guardadas. */
export function sessionList(ai) {
  const out = [];
  if ((ai.chat || []).some((m) => m.role === 'user')) {
    out.push({ id: ai.sessionId || 'actual', current: true, title: ai.sessionTitle || sessionTitle(ai.chat), updated: lastAt(ai.chat, ''), count: ai.chat.length });
  }
  for (const s of ai.sessions || []) out.push({ id: s.id, title: s.title, updated: s.updated, model: s.model, count: (s.chat || []).length });
  return out;
}

/** Busca en títulos y en el texto de los mensajes. */
export function matchesSession(ai, entry, q) {
  const needle = clean(q).toLowerCase();
  if (!needle) return true;
  if (entry.title.toLowerCase().includes(needle)) return true;
  const chat = entry.current ? ai.chat : (ai.sessions || []).find((s) => s.id === entry.id)?.chat;
  return (chat || []).some((m) => String(m.text || '').toLowerCase().includes(needle));
}

// ——— Memoria ———

export function addMemory(ai, text, source = 'ia') {
  const t = clean(text).slice(0, MEMORY_LEN);
  if (!t) return { ai, error: 'El recuerdo está vacío.' };
  const memory = ai.memory || [];
  const dup = memory.find((m) => m.text.toLowerCase() === t.toLowerCase());
  if (dup) return { ai, item: dup, duplicate: true };
  const item = { id: `m${rid().slice(0, 6)}`, text: t, at: new Date().toISOString(), source };
  // Si se llena, se olvida lo más antiguo.
  return { ai: { ...ai, memory: [...memory, item].slice(-MEMORY_MAX) }, item };
}

export function removeMemory(ai, id) {
  const memory = ai.memory || [];
  const item = memory.find((m) => m.id === id);
  if (!item) return { ai, error: `No hay ningún recuerdo con id ${id}.` };
  return { ai: { ...ai, memory: memory.filter((m) => m.id !== id) }, item };
}

export function editMemory(ai, id, text) {
  const t = clean(text).slice(0, MEMORY_LEN);
  if (!t) return removeMemory(ai, id).ai;
  return { ...ai, memory: (ai.memory || []).map((m) => (m.id === id ? { ...m, text: t } : m)) };
}

/** Bloque para el prompt de sistema. */
export function memoryBlock(memory) {
  if (!memory?.length) return '';
  return memory.map((m) => `- [${m.id}] ${m.text}`).join('\n');
}
