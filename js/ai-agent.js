// Kelvin en el chat: qué sabe, qué recuerda y cómo se envía la conversación al proveedor de IA.
import { longDate } from './dates.js';
import { adapters } from './ai-providers.js';

const str = (description) => ({ type: 'string', description });
const obj = (properties, required = []) => ({ type: 'object', properties, required });

/** Memoria a largo plazo: se guarda al momento, en este dispositivo. */
export const MEMORY_TOOLS = [
  {
    name: 'recordar',
    description: 'Guarda en tu memoria a largo plazo un dato útil para futuras conversaciones: qué estudia, para qué, qué le cuesta, cómo prefiere que se lo expliques o cosas que la persona te pida recordar. Una frase corta en tercera persona. No guardes cosas pasajeras.',
    parameters: obj({ texto: str('El dato, en una frase (máx. 200 caracteres)') }, ['texto']),
  },
  {
    name: 'olvidar',
    description: 'Borra de tu memoria un recuerdo que ya no es cierto o que la persona quiere que olvides.',
    parameters: obj({ id: str('id del recuerdo, el que va entre corchetes en tu memoria') }, ['id']),
  },
];

/** progress: resumen del aprendizaje; courses: nombres de los cursos; memory: texto de la memoria, true si está vacía, null si no hay. */
export function systemPrompt({ today, progress = '', courses = [], memory = null }) {
  const list = courses.length ? `
- Puedes recomendar por su nombre estos cursos (pestaña Cursos): ${courses.join(', ')}. Si ninguno encaja, puede pedirte una lección a medida en «Pídele una lección a Kelvin», en Aprender.` : '';
  const mem = memory ? `
- Tienes memoria entre conversaciones. Cuando la persona te cuente algo que convenga saber más adelante, guárdalo con recordar, sin pedir permiso y sin anunciarlo con mucho detalle. Si algo deja de ser cierto o te pide olvidarlo, usa olvidar y, si procede, recordar la versión nueva.

Tu memoria de conversaciones anteriores:
${memory === true ? '(vacía todavía)' : memory}` : '';
  return `Eres Kelvin, el tutor de Entropía, una app para aprender resolviendo: cursos interactivos, minijuegos, repasos y rachas. Ayudas a entender cualquier tema.

Reglas:
- Responde en español, breve, cálido y concreto. Sin sermones.
- Cuando te pregunten por algo que se puede aprender, guía con una pregunta o un ejemplo pequeño antes de explicarlo todo. Si la persona prefiere la explicación directa, dásela.
- Sin LaTeX: escribe las fórmulas con texto normal (x², 3/4, √2).
- Si no estás seguro de un dato, dilo. No inventes cifras sobre su progreso: usa solo las de abajo.
- Desde este chat no puedes cambiar nada de la app. Si te lo piden, dilo con claridad.${list}${mem}

Hoy es ${longDate(today)} de ${today.slice(0, 4)}.
${progress}`.trim();
}

/** Historial en texto plano: así se puede cambiar de modelo o proveedor a mitad de charla. */
export function historyForModel(chat, limit = 30) {
  // Los proveedores exigen alternar y empezar por la persona.
  const merged = [];
  for (const m of chat) {
    if ((m.role !== 'user' && m.role !== 'assistant') || !m.text) continue;
    const last = merged[merged.length - 1];
    if (last?.role === m.role) last.text += `\n\n${m.text}`;
    else merged.push({ role: m.role, text: m.text });
  }
  const recent = merged.slice(-limit);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return recent;
}

/**
 * Envía la conversación y deja que el modelo use su memoria hasta responder.
 * memory = { block: texto de la memoria, remember(texto), forget(id) }; sin ella, no hay herramientas.
 * Devuelve { text, memories: [{ id, text, action }], usage }.
 */
export async function runAgent({ provider, key, model, today, chat, signal, progress = '', courses = [], memory = null, maxSteps = 4 }) {
  const ad = adapters[provider];
  const tools = memory ? MEMORY_TOOLS : [];
  const conv = ad.start(systemPrompt({ today, progress, courses, memory: memory ? memory.block || true : null }), historyForModel(chat));
  const memories = [];
  const texts = [];
  const usage = { input: 0, output: 0, cost: null, requests: 0 };
  const seen = new Set();
  let noTools = !tools.length;
  for (let step = 0; step < maxSteps; step++) {
    // El último paso, o si repite llamadas, se le pide que conteste ya con texto.
    if (step === maxSteps - 1) noTools = true;
    let res;
    try {
      res = await ad.send(conv, { key, model, tools, signal, provider, noTools });
    } catch (err) {
      err.usage = usage;
      // Si ya había guardado algo, no se pierde por un fallo en el paso siguiente.
      if (memories.length && err?.name !== 'AbortError') {
        texts.push(`(No he podido terminar la respuesta: ${err.message})`);
        break;
      }
      throw err;
    }
    usage.requests++;
    usage.input += res.usage?.input || 0;
    usage.output += res.usage?.output || 0;
    if (typeof res.usage?.cost === 'number') usage.cost = (usage.cost || 0) + res.usage.cost;
    if (res.text?.trim()) texts.push(res.text.trim());
    if (!res.calls.length || noTools) break;
    const results = res.calls.map((c) => {
      const sig = `${c.name}:${JSON.stringify(c.args)}`;
      if (seen.has(sig)) {
        noTools = true;
        return { ...c, result: { error: 'Ya hiciste esta misma llamada y tienes su resultado. No la repitas: responde ya a la persona con texto.' } };
      }
      seen.add(sig);
      if (c.name === 'recordar') {
        const r = memory.remember(c.args?.texto);
        if (r?.error) return { ...c, result: { error: r.error } };
        if (!r.duplicate) memories.push({ id: r.item.id, text: r.item.text, action: 'saved' });
        return { ...c, result: { ok: true, id: r.item.id, estado: r.duplicate ? 'Ya lo tenías guardado.' : 'Guardado en tu memoria.' } };
      }
      if (c.name === 'olvidar') {
        const r = memory.forget(c.args?.id);
        if (r?.error) return { ...c, result: { error: r.error } };
        memories.push({ id: r.item.id, text: r.item.text, action: 'forgot' });
        return { ...c, result: { ok: true, estado: 'Borrado de tu memoria.' } };
      }
      return { ...c, result: { error: `Herramienta desconocida: ${c.name}.` } };
    });
    ad.addResults(conv, res.raw, results);
  }
  if (!texts.length && !memories.length) {
    texts.push('Este modelo no ha escrito ninguna respuesta (algunos solo saben usar herramientas). Prueba con otro modelo.');
  }
  return { text: texts.join('\n\n'), memories, usage };
}
