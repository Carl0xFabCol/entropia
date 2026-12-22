// Lo que dice Kelvin sin necesidad de IA: qué te conviene hoy, qué ha fallado en una respuesta
// y cómo ha ido al terminar. Sin DOM: solo mira el progreso y el problema.
import { activeDay, courseLessons, courseProgress, dueReviews, nextLesson, streakInfo, weakLessons, STREAK_PROBLEMS } from './engine.js';
import { bitsValue, optText, parseNum } from './checks.js';
import { plural } from './text.js';

/**
 * Consejo de la pantalla de inicio: { mood, text, act }. act es null cuando lo que toca ya está
 * justo debajo, en la tarjeta de seguir.
 */
export function homeAdvice({ l, today, course = null, half = false, courses = [], puzzle = null }) {
  const s = streakInfo(l, today); const next = course && nextLesson(l, course);
  const due = dueReviews(l, today).length; const weak = weakLessons(l, courses, 1)[0];
  if (!Object.keys(l.done).length && !half) {
    return { mood: 'hola', text: next ? `Soy Kelvin, tu tutor. Empezamos por **${next.name}**: primero lo intentas tú y luego lo hablamos.` : 'Soy Kelvin, tu tutor. Elige un curso y empezamos.', act: null };
  }
  if (half && next) return { mood: 'hola', text: `Dejaste **${next.name}** a medias. ¿La terminamos?`, act: null };
  if (due >= 3) return { mood: 'piensa', text: `Hay **${due} problemas** que se te resistieron. Repasarlos hoy es lo que más te va a servir.`, act: { label: 'Repasar ahora', go: '#repaso' } };
  if (weak && !s.todayDone) return { mood: 'piensa', text: `**${weak.lesson.name}** te costó (${weak.best} %). Con una práctica corta se queda.`, act: { label: 'Practicarlo', go: `#practica/${weak.lesson.id}` } };
  if (s.todayDone) {
    const text = s.count > 1 ? `**${s.count} días seguidos** y hoy ya está encendido.` : 'Hoy ya está encendido.';
    return puzzle && !l.puzzles[today]
      ? { mood: 'bien', text: `${text} Si te quedan ganas, tengo un puzle: **${puzzle.name}**.`, act: { label: 'Hacer el puzle', go: '#puzle' } }
      : { mood: 'bien', text: `${text} Lo que hagas ahora es de regalo.`, act: null };
  }
  const p = l.days[today]?.p || 0;
  if (p) return { mood: 'hola', text: `Llevas ${plural(p, 'problema', 'problemas')} hoy. Con ${STREAK_PROBLEMS} enciendes la casilla.`, act: null };
  if (s.count) return { mood: 'hola', text: `Llevas **${plural(s.count, 'día', 'días')}** de racha. ${next ? `Hoy toca **${next.name}**.` : `Un concepto o ${STREAK_PROBLEMS} problemas la mantienen.`}`, act: null };
  return { mood: 'hola', text: next ? `Me alegro de verte. Seguimos con **${next.name}**.` : 'Me alegro de verte. Elige un curso y seguimos.', act: null };
}

/** Consejo dentro de un curso, o null si no hay nada que aportar. */
export function courseAdvice(l, course) {
  const p = courseProgress(l, course); const next = nextLesson(l, course); const weak = weakLessons(l, [course], 1)[0];
  if (!p.done) return { mood: 'hola', text: `Empezamos por **${next.name}**. Si ya dominas un nivel, haz su prueba y te lo saltas.`, act: null };
  if (weak) return { mood: 'piensa', text: `**${weak.lesson.name}** te costó (${weak.best} %). Yo lo practicaría antes de seguir.`, act: { label: 'Practicarlo', go: `#practica/${weak.lesson.id}` } };
  if (!next) return { mood: 'genial', text: 'Curso completo. Vuelve a practicar cuando quieras: lo que no se usa se enfría.', act: null };
  return null;
}

/** Saludo al abrir una sesión. */
export function introFor({ kind, lesson = null, resumed = false, first = false }) {
  if (resumed) return 'Seguimos donde lo dejaste.';
  if (kind === 'lesson') return first ? 'Yo no te daré la respuesta: te haré preguntas hasta que la veas. Inténtalo.' : `Hoy: ${lesson.sub ? lesson.sub.charAt(0).toLowerCase() + lesson.sub.slice(1) : lesson.name}. Inténtalo antes de que te cuente nada.`;
  return { practice: 'Aquí no hay pistas a la vista. Si algo no sale, tócame.', review: 'Estos se te resistieron. A ver cómo los ves hoy.', puzzle: 'Sin prisa: aquí no hay reloj.', custom: 'Esta la he preparado para ti.' }[kind] || '';
}

export const IDLE = ['¿Lo pensamos juntos? Tócame.', '¿Por dónde vas? Tócame y te hago una pregunta.', 'Si te has atascado, tócame.'];
/** Comentario al encadenar aciertos a la primera, o cadena vacía. */
export const runComment = (n) => ({ 3: '¡Tres seguidas a la primera!', 5: 'Cinco seguidas. Menudo ritmo.', 8: 'Ocho seguidas. Impresionante.' }[n] || '');

const cuantas = (ok, n, que) => (ok ? `${ok} de ${n} ${que}.` : 'Todavía no hay nada en su sitio.');

/** Qué falla en una respuesta, sin decir cuál es la buena. null si no hay nada útil que decir. */
export function diagnose(s, v) {
  switch (s.t) {
    case 'num': {
      const n = parseNum(v); if (n === null) return null;
      if (n === -s.a && s.a) return 'El número está bien, pero mira el signo.';
      if (s.a && [10, 100, 1000, 0.1, 0.01, 0.001].some((k) => Math.abs(n - s.a * k) < 1e-9)) return 'Vas bien encaminado: revisa los ceros o la coma.';
      return n > s.a ? 'Te has pasado: es menos.' : 'Te quedas corto: es más.';
    }
    case 'multi': {
      const extra = v.some((i) => !s.a.includes(i)); const falta = s.a.some((i) => !v.includes(i));
      return extra && falta ? 'Sobra alguna y falta otra.' : extra ? 'Las buenas están, pero sobra alguna.' : 'Lo marcado está bien, pero falta alguna.';
    }
    case 'order': return cuantas(v.filter((x, i) => x === s.items[i]).length, s.items.length, 'en su sitio');
    case 'match': return cuantas(s.pairs.filter((p, i) => s.pairs[v[i]]?.[1] === p[1]).length, s.pairs.length, 'parejas bien');
    case 'sort': return cuantas(s.items.filter((it, i) => v[i] === it[1]).length, s.items.length, 'bien colocadas');
    case 'fill': return s.a.length > 1 ? cuantas(s.a.filter((x, i) => x === v[i]).length, s.a.length, 'huecos bien') : null;
    case 'cells': {
      if (!Array.isArray(s.a)) return v.length > s.a ? 'Hay casillas de más.' : 'Faltan casillas.';
      const extra = v.some((i) => !s.a.includes(i)); const falta = s.a.some((i) => !v.includes(i));
      return extra && falta ? 'Sobra alguna casilla y falta otra.' : extra ? 'Hay casillas de más.' : 'Faltan casillas.';
    }
    case 'bits': return `Ahora vale ${bitsValue(v)}: ${bitsValue(v) > s.a ? 'te has pasado' : 'aún falta'}.`;
    case 'balance': return 'La x todavía no está sola en su plato.';
    case 'roles': { const i = s.says.findIndex((f, k) => f(v) !== v[k]); return i < 0 ? null : `Con lo que has puesto, lo que dice ${s.who[i]} no cuadra.`; }
    case 'color': { const n = s.edges.filter((e) => v[e[0]] === v[e[1]]).length; return n ? `Hay ${plural(n, 'pareja', 'parejas')} de vecinos del mismo color.` : null; }
    case 'point': {
      if (!s.a || !v) return null;
      if (v.x === s.a[1] && v.y === s.a[0]) return 'Casi: has cambiado el orden. Primero hacia los lados, luego hacia arriba.';
      return v.x === s.a[0] ? 'Hacia los lados está bien; mira la altura.' : v.y === s.a[1] ? 'La altura está bien; mira hacia los lados.' : null;
    }
    default: return null;
  }
}

const cut = (t, n = 64) => { const x = String(t || '').replace(/[*`]/g, ''); return x.length > n ? `${x.slice(0, n - 1).trimEnd()}…` : x; };

/** Comentario al terminar. steps: los problemas corregidos, en el mismo orden que results. */
export function endComment({ kind, results, steps, passed = true }) {
  if (kind === 'arcade' || kind === 'puzzle') return '';
  const i = results.indexOf('shown'); const helped = results.filter((r) => r === 'helped').length;
  if (kind === 'check') return passed ? (i < 0 ? 'Ni un fallo. Este nivel ya era tuyo.' : 'Superado. Lo que has fallado te lo preguntaré mañana.') : 'Ahora sabemos qué falta. Vamos concepto a concepto y vuelves a probar.';
  if (i >= 0) return `Lo que más ha costado: «${cut(steps[i].q)}» ${kind === 'custom' ? 'Míralo otra vez con calma.' : 'Mañana te lo vuelvo a preguntar.'}`;
  if (helped) return helped === 1 ? 'Has fallado una vez y la has arreglado. Así se aprende.' : `Has fallado y lo has arreglado ${helped} veces. Así se aprende.`;
  return kind === 'review' ? 'Todo a la primera. Tardaré más en volver a preguntártelo.' : 'Todo a la primera. Esto ya es tuyo.';
}

/** Propuestas para empezar a hablar, según por dónde vas. */
export function chatIdeas(l, courses, today) {
  const weak = weakLessons(l, courses, 1)[0]; const cur = courses.find((c) => c.id === l.cur); const next = cur && nextLesson(l, cur);
  const last = cur && [...courseLessons(cur)].reverse().find((x) => l.done[x.id] && !l.done[x.id].test);
  return [
    weak && `Explícame de otra forma «${weak.lesson.name}»`,
    last && last.id !== weak?.lesson.id && `Hazme una pregunta para ver si he entendido «${last.name}»`,
    next && `¿Para qué sirve «${next.name}»?`,
    activeDay(l, today) ? 'Ponme un acertijo de lógica' : '¿Qué me conviene aprender hoy?',
    'Ponme un acertijo de lógica', '¿Por qué el cielo es azul?',
  ].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4);
}

/** Lo que ha contestado, en palabras, para que Kelvin parta de ahí. */
export const answerText = (s, v) => (s.t === 'pick' && s.opts[v] ? optText(s.opts[v]) : s.t === 'num' && String(v || '').trim() ? String(v).trim() : '');
