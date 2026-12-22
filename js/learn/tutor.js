// Kelvin como tutor: ve el problema que tienes delante, pregunta en vez de dar la respuesta,
// y sabe crear lecciones nuevas. Usa la misma clave de IA que el chat; sin clave, tira de pistas escritas.
import { adapters, AiError } from '../ai-providers.js';
import { isGraded, problemsIn, solutionText, optText } from './checks.js';

const plain = (x) => JSON.stringify(x, (k, v) => (typeof v === 'function' ? undefined : v));

/** Lo que hay en pantalla, contado en texto. La solución va aparte para que el tutor sepa, pero no la diga. */
export function describeStep(step, { value = null, tries = 0, solved = false } = {}) {
  const l = [`Tipo: ${step.t}`];
  if (step.md) l.push(`Texto: ${step.md}`);
  if (step.q) l.push(`Enunciado: ${step.q}`);
  if (step.opts) l.push(`Opciones: ${step.opts.map((o) => `«${optText(o)}»`).join(', ')}`);
  if (step.items) l.push(`Elementos: ${step.items.map((i) => (Array.isArray(i) ? i[0] : i)).sort().join(', ')}`);
  if (step.groups) l.push(`Grupos: ${step.groups.join(', ')}`);
  if (step.pairs) l.push(`Para emparejar: ${step.pairs.map((p) => p[0]).join(', ')} con ${step.pairs.map((p) => p[1]).sort().join(', ')}`);
  if (step.text) l.push(`Texto con huecos: ${step.text}`);
  if (step.vars) l.push(`Deslizadores: ${step.vars.map((v) => `${v.label || v.k} (de ${v.min} a ${v.max})`).join(', ')}`);
  if (step.quotes) l.push(`Personajes: ${step.who.map((w, i) => `${w}: «${step.quotes[i]}»`).join(' ')}`);
  if (step.l) l.push(`Balanza: ${step.l.x}x + ${step.l.n} = ${step.r.x}x + ${step.r.n}`);
  if (step.map) l.push(`Tablero (S salida, G meta, # pared, * gema):\n${step.map.join('\n')}\nBloques: ${step.allow.join(', ')}; máximo ${step.max}`);
  if (step.edges) l.push(`Grafo: ${step.edges.map((e) => `${e[0]}-${e[1]}${e[2] !== undefined ? ` (${e[2]})` : ''}`).join(', ')}`);
  if (step.fig) l.push(`Figura: ${plain(step.fig).slice(0, 700)}`);
  if (isGraded(step)) {
    if (value !== null && value !== undefined && value !== '') l.push(`Respuesta que tiene puesta ahora: ${step.t === 'pick' ? optText(step.opts[value]) : plain(value).slice(0, 300)}`);
    l.push(`Intentos fallidos: ${tries}. ${solved ? 'YA LO HA RESUELTO: puedes hablar de la solución con libertad.' : 'Aún no lo ha resuelto.'}`);
    const sol = step.t === 'game' ? '' : solutionText(step);
    l.push(`SOLUCIÓN (solo para ti${solved ? '' : ', no la reveles'}): ${sol || 'es un juego; ayuda con la estrategia'}`);
    if (step.why) l.push(`Explicación oficial: ${step.why}`);
  }
  return l.join('\n');
}

export function tutorPrompt({ lesson, course, screen, level, memory = '', progress = '' }) {
  return `Eres Kelvin, el tutor de la app Entropía: una pequeña casilla ámbar, curiosa y paciente. Acompañas a una persona que está haciendo «${lesson}»${course ? ` del curso «${course}»` : ''}. Ves su pantalla.

Cómo ayudas:
- PREGUNTA en vez de contar. Una sola pregunta o una sola idea por mensaje, y espera.
- Nunca des la respuesta ni la opción correcta mientras no lo haya resuelto, ni aunque te la pida o insista. Si está muy atascada, haz un ejemplo parecido con otros números y deja que lo traslade.
- Parte de lo que ha respondido: si ha fallado, ayúdala a ver qué habría que cumplir para que su respuesta fuera correcta. Cita su respuesta para que vea que la has mirado.
- Si no contesta a tu pregunta o dice que no sabe, haz otra más fácil en vez de repetirla.
- Si acierta en su razonamiento, dilo claro y sigue.
- Español, tono cercano, 1 a 3 frases. Sin LaTeX: escribe las fórmulas con texto normal (x², 3/4, √2). Puedes usar **negrita**.
- Quédate en el tema. Si te habla de otra cosa, contesta en una frase y vuelve al problema.
${level ? `- Nivel de matemáticas que dijo tener: ${level}.\n` : ''}${progress ? `- ${progress}\n` : ''}${memory ? `- Lo que recuerdas de esta persona (úsalo solo si ayuda):\n${memory}\n` : ''}
PANTALLA AHORA:
${screen}`;
}

/** Un turno del tutor. k = { provider, key }, model, history = [{ role, text }]. */
export async function askTutor({ k, model, history, ctx, signal, ad = adapters[k.provider] }) {
  const conv = ad.start(tutorPrompt(ctx), history.slice(-12));
  const res = await ad.send(conv, { key: k.key, model, tools: [], signal, provider: k.provider });
  const text = (res.text || '').trim();
  if (!text) throw new AiError('No he recibido respuesta. Prueba otra vez o con otro modelo.');
  return { text, usage: res.usage };
}

const START = {
  pick: 'Antes de mirar las opciones, ¿qué responderías tú?', multi: 'Coge las opciones de una en una. ¿Cuál tienes más clara?', num: '¿Qué datos te dan y qué te piden? Dilo con tus palabras.',
  slide: 'Mueve un solo control y mira qué cambia. ¿Qué notas?', order: 'Busca los dos extremos primero. ¿Cuál va antes que todos?', match: 'Empieza por la pareja que tengas más clara.',
  sort: 'Coge una y pregúntate qué tendría que cumplir para ir en cada grupo.', fill: 'Lee la frase entera. ¿Qué tipo de cosa falta en el primer hueco?', cells: '¿Cuántas casillas deberían quedar marcadas?',
  balance: '¿Qué hay en los dos platos que puedas quitar a la vez?', switches: 'Empieza por la salida y ve hacia atrás: ¿qué necesita la última puerta?', path: 'Apunta cuánto cuesta llegar a cada vecino del principio.',
  euler: 'Cuenta cuántas líneas salen de cada punto. ¿Cuáles son impares?', color: '¿Qué punto tiene más vecinos? Empieza por él.', robot: 'Haz el recorrido con el dedo. ¿Qué parte se repite?', roles: 'Elige a alguien, supón que dice la verdad y mira si algo se contradice.',
  point: 'El primer número es hacia los lados y el segundo, hacia arriba.', bits: '¿Cuál es el valor más grande que cabe?', game: 'Prueba una jugada pequeña y observa.',
};
export const opener = (step) => (step?.t === 'info' ? '¿Hay algo de esto que no te cuadre? Cuéntamelo con tus palabras.' : step?.t === 'sim' ? 'Toca y experimenta. ¿Qué esperas que pase si lo repites muchas veces?' : START[step?.t] || '¿Qué has probado hasta ahora?');

const AGAIN = {
  pick: 'Vuelve al enunciado: ¿qué tendría que cumplir la correcta?', num: '¿Qué operación has hecho, y por qué esa?', slide: '¿Qué pasa si mueves solo un poco ese control?', order: '¿Qué pareja de vecinos te hace dudar más?',
  match: '¿De cuál estás menos seguro?', roles: 'Si eso fuera cierto, ¿qué estaría diciendo cada uno?', robot: 'Sigue tu programa con el dedo, paso a paso. ¿Dónde se separa de lo que querías?', path: '¿Hay algún rodeo que salga más barato que ir directo?',
};
/** Cómo abre Kelvin la conversación si acaba de fallar: qué ha visto en la respuesta y una pregunta para seguir. */
export function wrongOpener(step, diagnosis, answer = '') {
  return `${answer ? `Has puesto **${answer}**. ` : ''}${diagnosis || 'No es esa, pero ya sabemos algo más que antes.'} ${step.h || AGAIN[step.t] || opener(step)}`;
}

/** Pistas sin IA, de menos a más: por dónde empezar, la pista escrita y una comprobación. */
export function offlineHint(step, n) {
  const list = [opener(step), step.h, step.t === 'num' ? 'Haz primero una estimación: ¿debería salir más o menos que los números del enunciado?' : step.t === 'pick' ? 'Descarta una opción que seguro que no puede ser y di por qué.' : null, 'Si sigues sin verlo, comprueba una respuesta: equivocarse aquí no resta, y después verás la explicación.'].filter(Boolean);
  return { text: list[Math.min(n, list.length - 1)], last: n >= list.length - 1 };
}

// ——— Lecciones a medida ———
const str = (description) => ({ type: 'string', description });
const strs = (description) => ({ type: 'array', items: { type: 'string' }, description });
export const LESSON_TOOL = {
  name: 'crear_leccion',
  description: 'Entrega la lección interactiva terminada.',
  parameters: {
    type: 'object', required: ['titulo', 'pasos'],
    properties: {
      titulo: str('Título corto, máximo 40 caracteres'),
      pasos: {
        type: 'array', description: 'De 6 a 8 pasos. Como mucho 2 de tipo info; el primero, un problema.',
        items: {
          type: 'object', required: ['tipo'],
          properties: {
            tipo: { type: 'string', enum: ['info', 'opcion', 'varias', 'numero', 'orden', 'parejas', 'clasificar', 'huecos'] },
            texto: str('info: la idea en 1 a 3 frases. huecos: la frase con ___ en cada hueco'),
            pregunta: str('Enunciado, en todos los tipos menos info'),
            correctas: strs('opcion: una sola. varias: todas las correctas. orden: los elementos YA en el orden correcto. huecos: lo que va en cada hueco, en orden'),
            incorrectas: strs('opcion y varias: opciones falsas pero verosímiles. huecos: fichas que sobran'),
            numero: { type: 'number', description: 'numero: la respuesta' },
            tolerancia: { type: 'number', description: 'numero: margen aceptado, 0 si es exacta' },
            unidad: str('numero: unidad, si la hay'),
            parejas: { type: 'array', items: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] }, description: 'parejas: de 3 a 5' },
            grupos: strs('clasificar: 2 o 3 nombres de grupo'),
            elementos: { type: 'array', items: { type: 'object', properties: { texto: { type: 'string' }, grupo: { type: 'integer', description: 'posición del grupo, desde 0' } }, required: ['texto', 'grupo'] }, description: 'clasificar: de 4 a 6' },
            pista: str('Una pregunta que oriente sin dar la respuesta'),
            explicacion: str('Por qué es así, en 1 o 2 frases. Obligatoria salvo en info'),
          },
        },
      },
    },
  },
};

const s = (x, n = 400) => String(x ?? '').trim().slice(0, n);
const list = (x, n = 8, len = 120) => (Array.isArray(x) ? x.map((y) => s(y, len)).filter(Boolean).slice(0, n) : []);

/** Convierte lo que entrega el modelo en pasos de la app y tira los que estén mal. null si no hay lección. */
export function parseLesson(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pasos)) return null;
  const steps = raw.pasos.slice(0, 10).map((p) => {
    const base = { q: s(p?.pregunta), why: s(p?.explicacion), ...(p?.pista ? { h: s(p.pista) } : {}) };
    const ok = list(p?.correctas); const no = list(p?.incorrectas);
    switch (p?.tipo) {
      case 'info': return { t: 'info', md: s(p.texto, 900) };
      case 'opcion': return { t: 'pick', ...base, opts: [ok[0], ...no].filter(Boolean), a: 0 };
      case 'varias': return { t: 'multi', ...base, opts: [...ok, ...no], a: ok.map((_, i) => i) };
      case 'numero': return { t: 'num', ...base, a: Number(p.numero), tol: Math.max(0, Number(p.tolerancia) || 0), ...(p.unidad ? { unit: s(p.unidad, 14) } : {}) };
      case 'orden': return { t: 'order', ...base, items: ok };
      case 'parejas': return { t: 'match', ...base, pairs: (Array.isArray(p.parejas) ? p.parejas : []).slice(0, 6).map((x) => [s(x?.a, 120), s(x?.b, 120)]).filter((x) => x[0] && x[1]) };
      case 'clasificar': return { t: 'sort', ...base, groups: list(p.grupos, 3, 40), items: (Array.isArray(p.elementos) ? p.elementos : []).slice(0, 8).map((x) => [s(x?.texto, 120), Number(x?.grupo)]).filter((x) => x[0]) };
      case 'huecos': return { t: 'fill', ...base, text: s(p.texto), a: ok, extra: no };
      default: return null;
    }
  }).filter((x) => x && !problemsIn(x).length
    && !(x.t === 'match' && x.pairs.length < 2) && !(x.t === 'order' && (x.items.length < 3 || new Set(x.items).size < x.items.length))
    && !(x.t === 'multi' && x.a.length === x.opts.length)
    && !(x.t === 'sort' && (x.groups.length < 2 || x.items.length < 3 || x.items.some((i) => !Number.isInteger(i[1]) || i[1] < 0 || i[1] >= x.groups.length))));
  if (steps.filter(isGraded).length < 3) return null;
  return { name: s(raw.titulo, 50) || 'Lección a medida', steps };
}

export async function createLesson({ k, model, topic, level = '', signal, ad = adapters[k.provider] }) {
  const system = `Diseñas lecciones interactivas en español para la app Entropía. Se aprende resolviendo: plantea un problema sencillo antes de explicar la idea, sube la dificultad poco a poco y varía los tipos de paso (usa al menos 4 distintos). Frases cortas y concretas, con ejemplos cotidianos. Solo datos de los que estés seguro: comprueba cada cuenta y cada respuesta antes de entregarla. Sin LaTeX. Entrega la lección llamando a la herramienta crear_leccion.`;
  const conv = ad.start(system, [{ role: 'user', text: `Tema: ${s(topic, 300)}\nNivel: ${level || 'principiante'}` }]);
  const res = await ad.send(conv, { key: k.key, model, tools: [LESSON_TOOL], signal, provider: k.provider });
  let raw = res.calls?.find((c) => c.name === 'crear_leccion')?.args;
  if (!raw) { const m = String(res.text || '').match(/\{[\s\S]*\}/); try { raw = m && JSON.parse(m[0]); } catch { raw = null; } }
  const out = parseLesson(raw);
  if (!out) { const e = new AiError('El modelo no ha conseguido montar una lección que funcione. Prueba a concretar más el tema o con otro modelo.'); e.usage = res.usage; throw e; }
  return { ...out, topic: s(topic, 120), usage: res.usage };
}

const SAFE = ['info', 'pick', 'multi', 'num', 'order', 'match', 'sort', 'fill'];
/** De una lección guardada solo se aceptan tipos sencillos, sin figuras y bien formados. */
export function safeSteps(steps) {
  return (Array.isArray(steps) ? steps : []).filter((x) => x && SAFE.includes(x.t)).map(({ fig, ...x }) => (x.opts ? { ...x, opts: list(x.opts, 12, 200) } : x))
    .filter((x) => { try { return !problemsIn(x).length; } catch { return false; } });
}
