// El agente de Entropía: qué sabe de tus datos, qué herramientas tiene y cómo se aplican
// sus propuestas. Nada cambia sin que lo confirmes: las herramientas que modifican algo
// solo crean una propuesta que aparece en el chat con «Aplicar» y «Descartar».
import { addDays, longDate, range, weekday, WEEKDAYS } from './dates.js';
import { dayStats, daysOn, progress, itemsForDay, canEdit, GOAL_COLORS, yearStats, winsOn } from './logic.js';
import {
  uid, upsertGoal, upsertItem, removeItem, togglePause, isPausedNow, pauseEnd, startBreak, endBreak,
  currentBreak, setLog, setNote, NOTE_MAX, upsertProject, upsertMilestone, toggleMilestone, addWin, upsertMoney, upsertAsset, WIN_MAX,
  deleteMoney, deleteAsset, deleteMilestone,
} from './store.js';
import { categories, fmtMoney, parseAmount, matchCategory, monthSummary, addMonths, assetSummary, setCategories, OTHER, CAT_MAX } from './money.js';
import { adapters } from './ai-providers.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const pct = (p) => `${Math.round(p * 100)} %`;
const dayNames = (days) => {
  if (days.length === 7) return 'todos los días';
  if (days.join() === '0,1,2,3,4') return 'de lunes a viernes';
  if (days.join() === '5,6') return 'fines de semana';
  return days.map((d) => WEEKDAYS[d]).join(', ');
};

// ——— Herramientas ———
const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });
const daysParam = { type: 'array', items: { type: 'integer' }, description: 'Días de la semana: 0 lunes, 1 martes, 2 miércoles, 3 jueves, 4 viernes, 5 sábado, 6 domingo.' };
const obj = (properties, required = []) => ({ type: 'object', properties, required });

export const TOOLS = [
  {
    name: 'leer_dias',
    description: 'Lee el detalle de un tramo de días (qué tocaba, qué se marcó, porcentaje y nota). Úsala para preguntas sobre fechas que no estén en el contexto. Solo lectura.',
    parameters: obj({ desde: str('Fecha inicial YYYY-MM-DD'), hasta: str('Fecha final YYYY-MM-DD, incluida') }, ['desde', 'hasta']),
  },
  {
    name: 'crear_objetivo',
    description: 'Propone crear un objetivo (agrupa hábitos y eventos).',
    parameters: obj({ nombre: str('Nombre corto'), color: { type: 'string', enum: GOAL_COLORS, description: 'Color de su mapa' }, fecha_limite: str('Opcional, YYYY-MM-DD') }, ['nombre']),
  },
  {
    name: 'crear_habito',
    description: 'Propone crear un hábito que se repite ciertos días de la semana, desde hoy.',
    parameters: obj({
      nombre: str('Nombre corto y concreto, p. ej. «Leer 20 minutos»'),
      dias: daysParam,
      cantidad: int('Opcional: meta numérica diaria (p. ej. 8 vasos). Sin ella es de sí/no.'),
      unidad: str('Unidad de la cantidad, p. ej. «vasos»'),
      objetivo: str('Opcional: id o nombre del objetivo. Si no existe se creará con ese nombre.'),
    }, ['nombre', 'dias']),
  },
  {
    name: 'crear_evento',
    description: 'Propone crear un evento: una tarea de un solo día.',
    parameters: obj({
      nombre: str('Nombre corto'), fecha: str('YYYY-MM-DD'),
      cantidad: int('Opcional: meta numérica'), unidad: str('Unidad de la cantidad'),
      objetivo: str('Opcional: id o nombre del objetivo'),
    }, ['nombre', 'fecha']),
  },
  {
    name: 'editar_tarea',
    description: 'Propone cambiar un hábito o evento existente. Solo envía los campos que cambian. Cambiar los días cuenta desde hoy; el pasado no se repinta.',
    parameters: obj({
      id: str('id de la tarea'), nombre: str('Nuevo nombre'), dias: daysParam, fecha: str('Nueva fecha (eventos)'),
      cantidad: int('Nueva meta numérica; 0 para que sea de sí/no'), unidad: str('Unidad'),
      objetivo: str('id o nombre del objetivo; cadena vacía para quitarlo'),
    }, ['id']),
  },
  {
    name: 'pausar_habito',
    description: 'Propone pausar un hábito desde hoy (no cuenta como fallo). Con «hasta» vuelve solo después de esa fecha.',
    parameters: obj({ id: str('id del hábito'), hasta: str('Opcional, último día de pausa YYYY-MM-DD') }, ['id']),
  },
  { name: 'reanudar_habito', description: 'Propone reanudar un hábito en pausa.', parameters: obj({ id: str('id del hábito') }, ['id']) },
  {
    name: 'eliminar_tarea',
    description: 'Propone eliminar un hábito o evento. Si tiene historial se archiva y los días pasados conservan su color.',
    parameters: obj({ id: str('id de la tarea') }, ['id']),
  },
  {
    name: 'programar_vacaciones',
    description: 'Propone vacaciones: pausan todos los hábitos (no los eventos) en esas fechas. Pueden empezar ayer como pronto.',
    parameters: obj({ desde: str('YYYY-MM-DD'), hasta: str('Opcional, último día YYYY-MM-DD') }, ['desde']),
  },
  { name: 'terminar_vacaciones', description: 'Propone terminar hoy las vacaciones en curso o cancelar las programadas.', parameters: obj({}) },
  {
    name: 'marcar_tarea',
    description: 'Propone registrar el progreso de una tarea hoy o ayer (solo se pueden marcar esos dos días).',
    parameters: obj({
      id: str('id de la tarea'), dia: { type: 'string', enum: ['hoy', 'ayer'] },
      valor: int('Tareas de sí/no: 1 hecho, 0 sin hacer. Tareas con cantidad: la cantidad total del día.'),
    }, ['id', 'dia', 'valor']),
  },
  {
    name: 'escribir_nota',
    description: `Propone escribir la nota del día de hoy o de ayer (máx. ${NOTE_MAX} caracteres). Sustituye la que hubiera.`,
    parameters: obj({ dia: { type: 'string', enum: ['hoy', 'ayer'] }, texto: str('Texto de la nota') }, ['dia', 'texto']),
  },
  {
    name: 'cambiar_ajustes',
    description: 'Propone cambiar ajustes: tema, recordatorio diario o aviso de cierre del día.',
    parameters: obj({
      tema: { type: 'string', enum: ['oscuro', 'claro'] },
      recordatorio: str('Hora HH:MM del recordatorio diario; cadena vacía para quitarlo'),
      aviso_cierre: str('Hora HH:MM del aviso de cierre del día; cadena vacía para quitarlo'),
    }),
  },
  {
    name: 'registrar_logro',
    description: 'Apunta un logro: algo que la persona ya ha conseguido hoy o ayer, programado o no (un commit, una llamada, una versión publicada). No cambia el color del día; el mapa lo marca con un punto.',
    parameters: obj({
      texto: str(`Qué se consiguió, en pasado y breve (máx. ${WIN_MAX} caracteres)`),
      proyecto: str('Opcional: id o nombre del proyecto'),
      dia: { type: 'string', enum: ['hoy', 'ayer'] },
    }, ['texto']),
  },
  {
    name: 'crear_proyecto',
    description: 'Propone crear un proyecto (dentro de un objetivo). Un proyecto tiene hitos, tareas y logros.',
    parameters: obj({ nombre: str('Nombre corto'), objetivo: str('Opcional: id o nombre del objetivo. Si no existe se creará.'), repo: str('Opcional: URL del repositorio') }, ['nombre']),
  },
  {
    name: 'crear_hito',
    description: 'Propone crear un hito en un proyecto: un resultado concreto con fecha opcional.',
    parameters: obj({ proyecto: str('id o nombre del proyecto'), nombre: str('El hito, p. ej. «Publicar la v1»'), fecha: str('Opcional, YYYY-MM-DD') }, ['proyecto', 'nombre']),
  },
  {
    name: 'cerrar_hito',
    description: 'Marca un hito como conseguido hoy (o lo vuelve a abrir si ya estaba cerrado).',
    parameters: obj({ id: str('id del hito') }, ['id']),
  },
  {
    name: 'apuntar_movimiento',
    description: 'Apunta un gasto o un ingreso en Finanzas. Úsala en cuanto la persona diga que ha gastado, pagado, cobrado o ingresado algo; si dice varios, llama una vez por cada uno. Usa una de las categorías de su tipo que aparecen en «Finanzas» del contexto.',
    parameters: obj({
      tipo: { type: 'string', enum: ['gasto', 'ingreso'] },
      importe: { type: 'number', description: 'Importe en euros, positivo, p. ej. 2.4' },
      categoria: str('Una de las categorías de su tipo'),
      concepto: str('Concepto corto, p. ej. «Café» o «Web para cliente»'),
      proyecto: str('Opcional: id o nombre del proyecto al que pertenece (sobre todo para ingresos de trabajo)'),
      fecha: str('Opcional, YYYY-MM-DD; por defecto hoy'),
    }, ['tipo', 'importe', 'categoria']),
  },
  {
    name: 'actualizar_patrimonio',
    description: 'Crea o actualiza un elemento del patrimonio con su valor actual: un activo (cuenta, efectivo, inversión, cripto, casa, coche…) o una deuda (hipoteca, préstamo, tarjeta). Si ya existe uno con ese nombre, cambia su valor.',
    parameters: obj({
      nombre: str('Nombre, p. ej. «Cuenta del banco» o «Hipoteca»'),
      valor: { type: 'number', description: 'Valor actual en euros (positivo; para una deuda, lo que queda por pagar)' },
      tipo: { type: 'string', enum: ['activo', 'deuda'] },
      categoria: str('Para activos: una de las categorías de patrimonio del contexto'),
    }, ['nombre', 'valor', 'tipo']),
  },
  {
    name: 'editar_movimiento',
    description: 'Cambia un gasto o ingreso ya apuntado: su categoría, importe, concepto, fecha, tipo o proyecto. Solo envía lo que cambia. Busca antes su id con buscar_movimientos o leer_finanzas.',
    parameters: obj({
      id: str('id del movimiento'),
      categoria: str('Nueva categoría: una de las de su tipo'),
      importe: { type: 'number', description: 'Nuevo importe en euros, positivo' },
      concepto: str('Nuevo concepto'),
      fecha: str('Nueva fecha YYYY-MM-DD, no futura'),
      tipo: { type: 'string', enum: ['gasto', 'ingreso'] },
      proyecto: str('id o nombre del proyecto; cadena vacía para quitarlo'),
    }, ['id']),
  },
  {
    name: 'eliminar_movimiento',
    description: 'Propone borrar un gasto o ingreso apuntado (por ejemplo, uno repetido o equivocado).',
    parameters: obj({ id: str('id del movimiento') }, ['id']),
  },
  {
    name: 'recategorizar_movimientos',
    description: 'Propone pasar de golpe varios movimientos a otra categoría: los de una categoría, los que contienen un texto en el concepto o los de unas fechas (se pueden combinar). Para uno solo usa editar_movimiento.',
    parameters: obj({
      tipo: { type: 'string', enum: ['gasto', 'ingreso'] },
      a: str('Categoría de destino'),
      de: str('Opcional: categoría de origen'),
      concepto: str('Opcional: texto que debe contener el concepto (sin distinguir mayúsculas)'),
      desde: str('Opcional: fecha inicial YYYY-MM-DD'),
      hasta: str('Opcional: fecha final YYYY-MM-DD'),
    }, ['tipo', 'a']),
  },
  {
    name: 'editar_categoria',
    description: 'Crea, renombra o borra una categoría de Finanzas (de gasto, de ingreso o de patrimonio). Al renombrar, sus movimientos pasan al nombre nuevo; al borrar, pasan a «Otros». «Otros» no se puede renombrar ni borrar.',
    parameters: obj({
      tipo: { type: 'string', enum: ['gasto', 'ingreso', 'patrimonio'] },
      accion: { type: 'string', enum: ['crear', 'renombrar', 'eliminar'] },
      nombre: str('Nombre de la categoría (la nueva, si es crear)'),
      nuevo_nombre: str('Solo para renombrar: el nombre nuevo'),
    }, ['tipo', 'accion', 'nombre']),
  },
  {
    name: 'eliminar_patrimonio',
    description: 'Propone quitar un activo o una deuda del patrimonio (por ejemplo, una cuenta cerrada o un préstamo ya pagado).',
    parameters: obj({ nombre: str('Nombre del elemento, tal como está en el patrimonio') }, ['nombre']),
  },
  {
    name: 'editar_proyecto',
    description: 'Cambia un proyecto: nombre, objetivo, repositorio o archivarlo/recuperarlo. Solo envía lo que cambia.',
    parameters: obj({
      proyecto: str('id o nombre del proyecto'),
      nombre: str('Nuevo nombre'),
      objetivo: str('id o nombre del objetivo; cadena vacía para quitarlo. Si no existe se creará.'),
      repo: str('URL del repositorio; cadena vacía para quitarlo'),
      archivado: { type: 'boolean', description: 'true para archivarlo, false para recuperarlo' },
    }, ['proyecto']),
  },
  {
    name: 'editar_hito',
    description: 'Cambia el nombre o la fecha de un hito. Solo envía lo que cambia.',
    parameters: obj({ id: str('id del hito'), nombre: str('Nuevo nombre'), fecha: str('Nueva fecha YYYY-MM-DD; cadena vacía para quitarla') }, ['id']),
  },
  {
    name: 'eliminar_hito',
    description: 'Propone borrar un hito de un proyecto.',
    parameters: obj({ id: str('id del hito') }, ['id']),
  },
];

/** Memoria a largo plazo: se guarda al momento, fuera de los datos de la app. */
export const MEMORY_TOOLS = [
  {
    name: 'recordar',
    description: 'Guarda en tu memoria a largo plazo un dato útil para futuras conversaciones: preferencias, contexto personal relevante para sus hábitos, metas, horarios o cosas que la persona te pida recordar. Una frase corta en tercera persona. No guardes lo que ya está en los datos de la app ni cosas pasajeras.',
    parameters: obj({ texto: str('El dato, en una frase (máx. 200 caracteres)') }, ['texto']),
  },
  {
    name: 'olvidar',
    description: 'Borra de tu memoria un recuerdo que ya no es cierto o que la persona quiere que olvides.',
    parameters: obj({ id: str('id del recuerdo, el que va entre corchetes en tu memoria') }, ['id']),
  },
];

/** Herramientas de lectura: el detalle se pide solo cuando hace falta. */
export const READ_TOOLS = [
  {
    name: 'leer_progreso',
    description: 'Resumen de cumplimiento de un periodo: media diaria, días perfectos y, por cada tarea, cuántos días se cumplió de los que tocaba. Úsala antes de responder sobre cómo va la persona, rachas, constancia o comparaciones. Solo lectura.',
    parameters: obj({
      periodo: { type: 'string', enum: ['semana', '30dias', 'mes', 'año'], description: 'semana = esta semana (desde el lunes); 30dias = últimos 30; mes = este mes; año = este año. Ignorado si das desde y hasta.' },
      desde: str('Opcional: fecha inicial YYYY-MM-DD'),
      hasta: str('Opcional: fecha final YYYY-MM-DD, incluida'),
      id: str('Opcional: id de una tarea o de un objetivo para limitar el resumen'),
    }),
  },
  {
    name: 'leer_tarea',
    description: 'Ficha completa de una tarea (hábito o evento): calendario, pausas, meta y sus marcas de los últimos 14 días. Solo lectura.',
    parameters: obj({ id: str('id de la tarea') }, ['id']),
  },
  {
    name: 'leer_finanzas',
    description: 'Resumen de un mes de Finanzas (ingresos, gastos, balance, reparto por categoría y movimientos) y el patrimonio actual (activos, deudas y neto). Úsala antes de responder sobre dinero. Solo lectura.',
    parameters: obj({ mes: str('Opcional, YYYY-MM; por defecto el mes actual') }),
  },
  {
    name: 'buscar_movimientos',
    description: 'Busca gastos e ingresos con su id, por texto del concepto, categoría, tipo o fechas (todo opcional y combinable). Úsala para encontrar el movimiento que la persona quiere cambiar o borrar, o para sumar un tipo de gasto. Solo lectura.',
    parameters: obj({
      texto: str('Opcional: texto que contiene el concepto'),
      categoria: str('Opcional: categoría'),
      tipo: { type: 'string', enum: ['gasto', 'ingreso'] },
      desde: str('Opcional: fecha inicial YYYY-MM-DD'),
      hasta: str('Opcional: fecha final YYYY-MM-DD'),
    }),
  },
];

export const READ_ONLY = new Set(['leer_dias', 'leer_progreso', 'leer_tarea', 'leer_finanzas', 'buscar_movimientos']);

const moneyLine = (m) => `${m.id} · ${m.date} · ${m.kind} ${fmtMoney(m.amount)} · ${m.category}${m.note ? ` · ${m.note}` : ''}`;
const lc = (t) => String(t ?? '').trim().toLowerCase();

/** Movimientos que cumplen un filtro (todo opcional). */
function filterMoney(state, { texto, categoria, tipo, desde, hasta } = {}) {
  return (state.money || []).filter((m) => (!tipo || m.kind === tipo)
    && (!lc(categoria) || lc(m.category) === lc(categoria))
    && (!lc(texto) || lc(m.note).includes(lc(texto)))
    && (!desde || m.date >= desde) && (!hasta || m.date <= hasta))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')));
}

/** Resultado de buscar_movimientos. */
export function searchMoney(state, f = {}) {
  for (const k of ['desde', 'hasta']) if (f[k] && !DATE.test(f[k])) return { error: `${k} debe ser YYYY-MM-DD.` };
  const list = filterMoney(state, f);
  const total = (kind) => list.filter((m) => m.kind === kind).reduce((s, m) => s + m.amount, 0);
  return {
    encontrados: list.length,
    total_gastos: fmtMoney(total('gasto')), total_ingresos: fmtMoney(total('ingreso')),
    movimientos: list.slice(0, 80).map(moneyLine),
    ...(list.length > 80 ? { aviso: `Solo se muestran 80 de ${list.length}; afina la búsqueda.` } : {}),
  };
}

/** Categoría existente de un tipo, o error con la lista para que el modelo corrija. */
function exactCategory(state, kind, raw) {
  const names = categories(state, kind).map((c) => c.name);
  const t = lc(raw);
  const hit = names.find((c) => lc(c) === t) || names.find((c) => lc(c).startsWith(t) && t.length > 2);
  return hit ? { name: hit } : { error: `No hay ninguna categoría de ${kind} «${String(raw ?? '').trim()}». Categorías: ${names.join(', ')}. Si hace falta una nueva, créala antes con editar_categoria.` };
}

/** Resumen de un mes de dinero para la herramienta leer_finanzas. */
export function readMoney(state, mes, today) {
  const ym = /^\d{4}-\d{2}$/.test(mes || '') ? mes : today.slice(0, 7);
  const s = monthSummary(state, ym);
  const prev = monthSummary(state, addMonths(ym, -1));
  const cats = (list) => list.map((c) => `${c.name}: ${fmtMoney(c.total)}`);
  return {
    mes: ym,
    ingresos: fmtMoney(s.ingresos), gastos: fmtMoney(s.gastos), balance: fmtMoney(s.balance),
    mes_anterior: { ingresos: fmtMoney(prev.ingresos), gastos: fmtMoney(prev.gastos), gastos_por_categoria: cats(prev.cats.gasto) },
    gastos_por_categoria: cats(s.cats.gasto),
    ingresos_por_categoria: cats(s.cats.ingreso),
    movimientos: s.list.slice(0, 60).map(moneyLine),
    patrimonio: (() => {
      const a = assetSummary(state);
      return {
        activos: fmtMoney(a.activos), deudas: fmtMoney(a.deudas), neto: fmtMoney(a.neto),
        por_categoria: cats(a.cats),
        elementos: a.list.map((x) => `${x.kind === 'deuda' ? 'deuda' : x.category} · «${x.name}» · ${fmtMoney(x.value)}`),
      };
    })(),
  };
}

// ——— Contexto ———
function itemLine(state, it, today) {
  const goal = state.goals.find((g) => g.id === it.goalId);
  const bits = [`id=${it.id}`, it.kind === 'habit' ? 'hábito' : 'evento', `«${it.name}»`];
  if (it.kind === 'habit') bits.push(dayNames(daysOn(it, today)), `desde ${it.start}`);
  else bits.push(`fecha ${it.date}`);
  if (it.target) bits.push(`meta ${it.target} ${it.unit || ''}`.trim());
  bits.push(goal ? `objetivo «${goal.name}»` : 'sin objetivo');
  if (it.kind === 'habit' && isPausedNow(it, today)) bits.push(pauseEnd(it, today) ? `en pausa hasta ${pauseEnd(it, today)}` : 'en pausa');
  if (it.archived) bits.push('archivado');
  return `- ${bits.join(' · ')}`;
}

/** Proyectos activos con sus hitos abiertos, para el contexto. */
function moneyLines(state) {
  const names = (k) => categories(state, k).map((c) => c.name).join(', ');
  const assets = (state.assets || []).map((a) => `«${a.name}»`).join(', ');
  return ['', '## Finanzas (consulta cifras con leer_finanzas)',
    `Categorías de gasto: ${names('gasto')}`, `Categorías de ingreso: ${names('ingreso')}`, `Categorías de patrimonio: ${names('patrimonio')}`,
    `Patrimonio registrado: ${assets || '(nada todavía)'}`];
}

function projectLines(state) {
  const ps = (state.projects || []).filter((p) => !p.archived);
  if (!ps.length) return moneyLines(state);
  const out = [...moneyLines(state), '', '## Proyectos (los ingresos y logros pueden ir a uno)'];
  for (const p of ps) {
    out.push(`- ${p.id} · «${p.name}»${p.goalId ? ` · obj ${p.goalId}` : ''}`);
    for (const m of (state.milestones || []).filter((x) => x.projectId === p.id && !x.done)) {
      out.push(`  - hito ${m.id} · «${m.name}»${m.date ? ` · para ${m.date}` : ''}`);
    }
  }
  return out;
}

function dayLine(state, key, today) {
  const st = dayStats(state, key, today);
  const name = `${key} (${WEEKDAYS[weekday(key)]})`;
  const wins = winsOn(state, key);
  const note = (state.notes?.[key] ? ` · nota: «${state.notes[key]}»` : '') + (wins.length ? ` · logros: ${wins.map((w) => `«${w.text}»`).join(', ')}` : '');
  if (st.kind === 'rest' || st.kind === 'none') return `${name}: ${st.brk ? 'vacaciones' : 'nada programado'}${note}`;
  const parts = st.items.map((it) => {
    const v = st.log[it.id];
    if (it.target) return `${it.name} ${v || 0}/${it.target}`;
    return `${it.name} ${progress(it, v) >= 1 ? '✓' : '✗'}`;
  });
  if (st.kind === 'future') return `${name}: por venir · ${st.items.map((i) => i.name).join(', ')}${note}`;
  return `${name}: ${pct(st.pct)} · ${parts.join(', ')}${note}`;
}

const SHORT_DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const shortDays = (days) => (days.length === 7 ? 'diario' : days.join() === '0,1,2,3,4' ? 'L-V' : days.map((d) => SHORT_DAYS[d]).join(''));

/** Contexto mínimo: lo justo para saber de qué se habla y a qué id referirse. */
export function buildBaseContext(state, today) {
  const active = state.items.filter((i) => !i.archived);
  const archived = state.items.filter((i) => i.archived).length;
  const brk = currentBreak(state, today);
  const s = state.settings;
  const item = (it) => {
    const bits = [`${it.id} · ${it.kind === 'habit' ? 'hábito' : 'evento'} «${it.name}»`];
    bits.push(it.kind === 'habit' ? shortDays(daysOn(it, today)) : it.date);
    if (it.target) bits.push(`meta ${it.target}${it.unit ? ` ${it.unit}` : ''}`);
    if (it.goalId) bits.push(`obj ${it.goalId}`);
    if (it.kind === 'habit' && isPausedNow(it, today)) bits.push('en pausa');
    return `- ${bits.join(' · ')}`;
  };
  // Los eventos pasados no hacen falta a diario: se consultan con leer_dias o leer_tarea.
  const visible = active.filter((it) => it.kind === 'habit' || it.date >= addDays(today, -1));
  const hidden = active.length - visible.length + archived;
  const lines = [
    `Hoy es ${longDate(today)} de ${today.slice(0, 4)} (${today}). Semana de lunes a domingo.`,
    '',
    '## Objetivos',
    ...(state.goals.length ? state.goals.map((g) => `- ${g.id} · «${g.name}»${g.deadline ? ` · hasta ${g.deadline}` : ''}`) : ['(ninguno)']),
    '',
    '## Tareas',
    ...(visible.length ? visible.map(item) : ['(ninguna)']),
  ];
  if (hidden) lines.push(`(${hidden} más entre eventos pasados y archivadas; consúltalas con leer_dias o leer_tarea si salen.)`);
  lines.push(...projectLines(state));
  lines.push('', '## Hoy y ayer', dayLine(state, today, today), dayLine(state, addDays(today, -1), today));
  if (brk) lines.push('', `Vacaciones: del ${brk.from} ${brk.to ? `al ${brk.to}` : 'sin fecha de vuelta'}.`);
  lines.push('', `Ajustes: tema ${s.theme === 'light' ? 'claro' : 'oscuro'} · recordatorio ${s.reminder || 'no'} · aviso de cierre ${s.closeReminder || 'no'}`);
  return lines.join('\n');
}

function periodRange(periodo, today) {
  if (periodo === 'semana') return [addDays(today, -weekday(today)), today];
  if (periodo === 'mes') return [`${today.slice(0, 7)}-01`, today];
  if (periodo === 'año') return [`${today.slice(0, 4)}-01-01`, today];
  return [addDays(today, -29), today];
}

/** Resumen de cumplimiento de un tramo, por día y por tarea. */
export function readProgress(state, { periodo, desde, hasta, id } = {}, today) {
  let [from, to] = desde && hasta ? [desde, hasta] : periodRange(periodo, today);
  if (!DATE.test(from) || !DATE.test(to)) return { error: 'Fechas con formato YYYY-MM-DD.' };
  if (to < from) [from, to] = [to, from];
  if (to > today) to = today;
  if (from > to) return { error: 'Ese tramo aún no ha llegado.' };
  const keys = range(from, to);
  if (keys.length > 400) return { error: 'Como mucho 400 días por consulta.' };
  const goal = id && state.goals.find((g) => g.id === id);
  const only = id && !goal ? findItem(state, id) : null;
  if (id && !goal && !only) return { error: `No hay ninguna tarea ni objetivo con id ${id}.` };
  const per = new Map();
  let sum = 0; let counted = 0; let perfect = 0; let rest = 0;
  for (const k of keys) {
    const st = dayStats(state, k, today, goal ? goal.id : null);
    const items = only ? st.items.filter((i) => i.id === only.id) : st.items;
    if (!items.length) { rest++; continue; }
    let daySum = 0;
    for (const it of items) {
      const p = progress(it, st.log[it.id]);
      daySum += p;
      const acc = per.get(it.id) || { it, due: 0, done: 0, part: 0, total: 0 };
      acc.due++; acc.part += p; if (p >= 1) acc.done++; acc.total += Number(st.log[it.id]) || 0;
      per.set(it.id, acc);
    }
    const dp = daySum / items.length;
    sum += dp; counted++; if (dp >= 1) perfect++;
  }
  return {
    tramo: `${from} a ${to} (${keys.length} días)`,
    ambito: goal ? `objetivo «${goal.name}»` : only ? `tarea «${only.name}»` : 'todo',
    dias_con_tareas: counted,
    dias_descanso: rest,
    media_diaria: counted ? pct(sum / counted) : '—',
    dias_al_100: perfect,
    por_tarea: [...per.values()].sort((a, b) => a.part / a.due - b.part / b.due).map(({ it, due, done, part, total }) => (
      `${it.id} «${it.name}»: ${done}/${due} días cumplidos (${pct(part / due)})${it.target ? ` · total ${total} ${it.unit || ''}`.trimEnd() : ''}`
    )),
  };
}

/** Ficha de una tarea. */
export function readItem(state, id, today) {
  const it = findItem(state, id);
  if (!it) return { error: `No hay ninguna tarea con id ${id}.` };
  const out = { ficha: itemLine(state, it, today).slice(2) };
  if (it.kind === 'habit') {
    out.calendario = (it.schedule || []).map((s) => `desde ${s.from}: ${dayNames(s.days)}`);
    if (it.pauses?.length) out.pausas = it.pauses.map((p) => `${p.from} → ${p.to || 'sin fecha'}`);
    const last = range(addDays(today, -13), today).filter((k) => itemsForDay(state, k).some((x) => x.id === it.id));
    out.ultimos_14_dias = last.map((k) => {
      const v = state.logs[k]?.[it.id];
      return `${k}: ${it.target ? `${v || 0}/${it.target}` : progress(it, v) >= 1 ? '✓' : '✗'}`;
    });
  } else {
    const v = state.logs[it.date]?.[it.id];
    out.estado = it.date > today ? 'por venir' : progress(it, v) >= 1 ? 'hecho' : 'sin hacer';
  }
  return out;
}

/** Contexto completo: lo que el modelo sabe de tus datos en cada mensaje si se elige «todo». */
export function buildContext(state, today, days = 30) {
  const active = state.items.filter((i) => !i.archived);
  const archived = state.items.filter((i) => i.archived);
  const brk = currentBreak(state, today);
  const ys = yearStats(state, Number(today.slice(0, 4)), today);
  const s = state.settings;
  const lines = [
    `Hoy es ${longDate(today)} de ${today.slice(0, 4)} (${today}). La semana empieza en lunes.`,
    '',
    '## Objetivos',
    ...(state.goals.length ? state.goals.map((g) => `- id=${g.id} · «${g.name}» · color ${g.color}${g.deadline ? ` · fecha límite ${g.deadline}` : ''}`) : ['(ninguno)']),
    '',
    '## Hábitos y eventos activos',
    ...(active.length ? active.map((it) => itemLine(state, it, today)) : ['(ninguno)']),
  ];
  if (archived.length) lines.push('', '## Archivados (siguen contando en el pasado)', ...archived.map((it) => itemLine(state, it, today)));
  lines.push(...projectLines(state));
  lines.push('', '## Vacaciones', brk ? `Del ${brk.from} ${brk.to ? `al ${brk.to}` : 'sin fecha de vuelta'}.` : 'Ninguna en curso ni programada.');
  lines.push('', '## Ajustes', `Tema ${s.theme === 'light' ? 'claro' : 'oscuro'} · recordatorio ${s.reminder || 'desactivado'} · aviso de cierre ${s.closeReminder || 'desactivado'}`);
  lines.push('', `## Este año: ${ys.perfect} días al 100 %, media ${ys.avg === null ? '—' : pct(ys.avg)}, ${ys.lit} días con algo hecho.`);
  const from = addDays(today, -(days - 1));
  lines.push('', `## Últimos ${days} días (✓ hecho, ✗ sin hacer)`, ...range(from, today).reverse().map((k) => dayLine(state, k, today)));
  const upcoming = range(addDays(today, 1), addDays(today, 7)).map((k) => dayLine(state, k, today));
  lines.push('', '## Próximos 7 días', ...upcoming);
  return lines.join('\n');
}

// ——— Confirmación ———
/** Cambios pequeños y fáciles de deshacer: con el modo por defecto se aplican al momento. */
export const QUICK = new Set(['cambiar_ajustes', 'marcar_tarea', 'escribir_nota', 'registrar_logro', 'apuntar_movimiento', 'cerrar_hito', 'actualizar_patrimonio', 'editar_movimiento', 'editar_hito']);
export const CONFIRM_MODES = {
  importantes: 'Solo los cambios importantes',
  todo: 'Todos los cambios',
  nada: 'Nunca (aplica todo al momento)',
};
export function needsConfirm(tool, mode = 'importantes') {
  if (mode === 'nada') return false;
  if (mode === 'todo') return true;
  return !QUICK.has(tool);
}

const STATUS_TEXT = { pending: 'propuesto, esperando a que pulse Aplicar', applied: 'aplicado', dismissed: 'descartado por la persona', failed: 'no se pudo aplicar', undone: 'deshecho por la persona' };

/** Lo que ya ha pasado con las herramientas en esta conversación, para que el modelo no se invente nada. */
export function actionsLog(chat) {
  const lines = [];
  for (const m of chat) for (const p of m.proposals || []) lines.push(`- ${p.title}${p.lines?.length ? ` (${p.lines.join('; ')})` : ''}: ${STATUS_TEXT[p.status] || p.status}`);
  return lines.slice(-20).join('\n');
}

export const CONTEXT_MODES = {
  minimo: 'Lo mínimo (consulta el resto cuando lo necesita)',
  completo: 'Todo (incluye los últimos 30 días)',
};

export function systemPrompt(state, today, mode = 'importantes', chat = [], memory = null, ctx = 'minimo', modules = '') {
  const full = ctx === 'completo';
  const confirmRule = mode === 'nada'
    ? '- Los cambios se aplican en cuanto llamas a la herramienta. Di que ya está hecho; la persona puede deshacerlo con un botón.'
    : mode === 'todo'
      ? '- Cada herramienta muestra en este mismo chat, bajo tu mensaje, una tarjeta con los botones «Aplicar» y «Descartar». Di que lo has propuesto y que puede aplicarlo con el botón de la tarjeta.'
      : '- Cambiar ajustes, marcar tareas, escribir la nota, apuntar logros, cerrar hitos, apuntar o corregir gastos e ingresos, cambiar hitos y actualizar el patrimonio se aplican al momento (di que ya está hecho; se puede deshacer con un botón). El resto de herramientas muestran en este mismo chat, bajo tu mensaje, una tarjeta con «Aplicar» y «Descartar»: di que lo has propuesto.';
  const log = actionsLog(chat);
  return `Eres el asistente de Entropía, un gestor personal por módulos: Rutina (hábitos y eventos; cada día se pinta como una casilla según cuánto se cumplió de lo programado, estilo calendario de contribuciones), Proyectos (con hitos y logros), Finanzas (gastos, ingresos, categorías y patrimonio) y Notas (la nota del día). Ayudas a la persona a llevarlo todo al día, a entender cómo va y a mantener la constancia sin culpa: un día sin nada programado es descanso, no fallo. Cuando cuente que ha gastado o cobrado algo, apúntalo con apuntar_movimiento; cuando cuente algo que ha conseguido, apúntalo con registrar_logro.${modules ? `\nMódulos activos: ${modules}.` : ''}

Reglas:
- Responde en español, breve, cálido y concreto. Sin sermones.
- Estás dentro de la app Entropía: este chat es parte de ella y la persona ve tus mensajes y las tarjetas de tus herramientas en la misma pantalla.
- Para cambiar cualquier cosa LLAMA a la herramienta correspondiente, siempre, también si la persona repite una petición. Escribir el cambio como texto no hace nada: nunca escribas propuestas, corchetes ni JSON imitando una herramienta, y nunca digas que has propuesto o hecho algo sin haber llamado a la herramienta en este turno.
${confirmRule}
- Usa los id del contexto para referirte a tareas existentes. Si algo es ambiguo, pregunta antes de proponer.
- Puedes corregir y ordenar lo que ya hay, no solo crear: cambiar o borrar movimientos (busca su id con buscar_movimientos), pasar varios a otra categoría (recategorizar_movimientos), crear, renombrar o borrar categorías (editar_categoria), quitar elementos del patrimonio y cambiar o borrar proyectos, hitos y tareas. Antes de decir que no puedes hacer algo, revisa tus herramientas. Si de verdad ninguna sirve, dilo en una frase y explica dónde hacerlo a mano en la app.
- Prefiere hábitos pequeños y concretos. No propongas más de 3 hábitos nuevos de golpe salvo que te lo pidan.
- Solo se pueden marcar hoy y ayer; el pasado no se reescribe.
${full
    ? '- Para fechas fuera del contexto usa leer_dias; para resúmenes de un periodo, leer_progreso.'
    : '- Solo ves un resumen mínimo: objetivos, tareas con su id, hoy y ayer. Antes de responder sobre cómo va, rachas, constancia, fechas pasadas o detalles de una tarea, consulta con leer_progreso, leer_tarea o leer_dias. Nunca inventes cifras ni marcas.'}
${memory ? `- Tienes memoria entre conversaciones. Cuando la persona te cuente algo que convenga saber más adelante (preferencias, horarios, por qué persigue un objetivo, qué le cuesta), guárdalo con recordar, sin pedir permiso y sin anunciarlo con mucho detalle. Si algo de tu memoria deja de ser cierto, usa olvidar y, si procede, recordar la versión nueva. Si te pide olvidar algo, hazlo.

Tu memoria de conversaciones anteriores:
${memory === true ? '(vacía todavía)' : memory}
` : ''}
${log ? `Cambios de herramientas en esta conversación (estado real, más reciente al final):\n${log}\n\n` : ''}Datos actuales de la persona:

${full ? buildContext(state, today) : buildBaseContext(state, today)}`;
}

/** Detalle de un tramo de días para la herramienta leer_dias. */
export function readDays(state, from, to, today) {
  if (!DATE.test(from || '') || !DATE.test(to || '')) return { error: 'Fechas con formato YYYY-MM-DD.' };
  if (to < from) [from, to] = [to, from];
  const keys = range(from, to);
  if (keys.length > 400) return { error: 'Como mucho 400 días por consulta.' };
  return { dias: keys.map((k) => dayLine(state, k, today)) };
}

// ——— Propuestas ———
const findItem = (state, id) => state.items.find((i) => i.id === id);

function resolveGoal(state, ref) {
  if (ref === undefined || ref === null) return { goalId: undefined };
  const r = String(ref).trim();
  if (!r) return { goalId: null };
  const g = state.goals.find((x) => x.id === r) || state.goals.find((x) => x.name.toLowerCase() === r.toLowerCase());
  return g ? { goalId: g.id, goal: g } : { newGoal: r.slice(0, 60) };
}

function cleanDays(days) {
  if (!Array.isArray(days)) return null;
  const out = [...new Set(days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return out.length ? out : null;
}

const cleanTarget = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 9999) : null;
};

const dayKey = (dia, today) => (dia === 'ayer' ? addDays(today, -1) : today);
const goalText = (r) => (r.newGoal ? `objetivo nuevo «${r.newGoal}»` : r.goal ? `objetivo «${r.goal.name}»` : null);
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/**
 * Comprueba una propuesta contra los datos de ahora y la describe para la tarjeta.
 * Devuelve { title, lines } o { error } (el error vuelve al modelo para que corrija).
 */
export function describe(state, name, a = {}, today) {
  switch (name) {
    case 'crear_objetivo': {
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre.' };
      if (a.fecha_limite && !DATE.test(a.fecha_limite)) return { error: 'fecha_limite debe ser YYYY-MM-DD.' };
      return { title: `Crear objetivo «${String(a.nombre).trim().slice(0, 60)}»`, lines: [a.fecha_limite ? `Hasta el ${longDate(a.fecha_limite)}` : null].filter(Boolean) };
    }
    case 'crear_habito': {
      const days = cleanDays(a.dias);
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre.' };
      if (!days) return { error: 'dias debe tener al menos un número de 0 (lunes) a 6 (domingo).' };
      const t = cleanTarget(a.cantidad);
      return {
        title: `Nuevo hábito «${String(a.nombre).trim().slice(0, 60)}»`,
        lines: [`${dayNames(days)[0].toUpperCase()}${dayNames(days).slice(1)}, desde hoy`, t ? `Meta: ${t} ${a.unidad || ''}`.trim() : null, cap(goalText(resolveGoal(state, a.objetivo)))].filter(Boolean),
      };
    }
    case 'crear_evento': {
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre.' };
      if (!DATE.test(a.fecha || '')) return { error: 'fecha debe ser YYYY-MM-DD.' };
      const t = cleanTarget(a.cantidad);
      return {
        title: `Nuevo evento «${String(a.nombre).trim().slice(0, 60)}»`,
        lines: [longDate(a.fecha), t ? `Meta: ${t} ${a.unidad || ''}`.trim() : null, cap(goalText(resolveGoal(state, a.objetivo)))].filter(Boolean),
      };
    }
    case 'editar_tarea': {
      const it = findItem(state, a.id);
      if (!it) return { error: `No existe una tarea con id ${a.id}.` };
      const lines = [];
      if (a.nombre && a.nombre.trim() !== it.name) lines.push(`Nombre: «${a.nombre.trim().slice(0, 60)}»`);
      if (a.dias !== undefined) {
        if (it.kind !== 'habit') return { error: 'Solo los hábitos tienen días.' };
        const d = cleanDays(a.dias);
        if (!d) return { error: 'dias debe tener al menos un número de 0 a 6.' };
        lines.push(`Días: ${dayNames(d)} (desde hoy)`);
      }
      if (a.fecha !== undefined) {
        if (it.kind !== 'event') return { error: 'Solo los eventos tienen fecha.' };
        if (!DATE.test(a.fecha)) return { error: 'fecha debe ser YYYY-MM-DD.' };
        lines.push(`Fecha: ${longDate(a.fecha)}`);
      }
      if (a.cantidad !== undefined) lines.push(cleanTarget(a.cantidad) ? `Meta: ${cleanTarget(a.cantidad)} ${a.unidad ?? it.unit ?? ''}`.trim() : 'Meta: sí / no');
      else if (a.unidad !== undefined && it.target) lines.push(`Unidad: ${a.unidad}`);
      if (a.objetivo !== undefined) {
        const r = resolveGoal(state, a.objetivo);
        lines.push(r.goalId === null ? 'Sin objetivo' : `Pasa al ${goalText(r)}`);
      }
      if (!lines.length) return { error: 'No hay ningún cambio.' };
      return { title: `Cambiar «${it.name}»`, lines };
    }
    case 'pausar_habito': {
      const it = findItem(state, a.id);
      if (!it || it.kind !== 'habit') return { error: `No existe un hábito con id ${a.id}.` };
      if (isPausedNow(it, today)) return { error: 'Ese hábito ya está en pausa.' };
      if (a.hasta && (!DATE.test(a.hasta) || a.hasta < today)) return { error: 'hasta debe ser hoy o una fecha futura YYYY-MM-DD.' };
      return { title: `Pausar «${it.name}»`, lines: [a.hasta ? `Hasta el ${longDate(a.hasta)}; después vuelve solo` : 'Sin fecha de vuelta', 'Su historial se queda'] };
    }
    case 'reanudar_habito': {
      const it = findItem(state, a.id);
      if (!it || it.kind !== 'habit') return { error: `No existe un hábito con id ${a.id}.` };
      if (!isPausedNow(it, today)) return { error: 'Ese hábito no está en pausa.' };
      return { title: `Reanudar «${it.name}»`, lines: ['Vuelve a contar desde hoy'] };
    }
    case 'eliminar_tarea': {
      const it = findItem(state, a.id);
      if (!it) return { error: `No existe una tarea con id ${a.id}.` };
      return { title: `Eliminar «${it.name}»`, lines: ['Los días pasados conservan su color'] };
    }
    case 'programar_vacaciones': {
      const test = startBreak(state, a.desde, a.hasta || null, today);
      if (test.error) return { error: test.error };
      return { title: 'Vacaciones', lines: [`Del ${longDate(a.desde)} ${a.hasta ? `al ${longDate(a.hasta)}` : 'sin fecha de vuelta'}`, 'Tus hábitos no cuentan esos días'] };
    }
    case 'terminar_vacaciones': {
      const b = currentBreak(state, today);
      if (!b) return { error: 'No hay vacaciones en curso ni programadas.' };
      return { title: b.from > today ? 'Cancelar vacaciones' : 'Terminar vacaciones hoy', lines: [] };
    }
    case 'marcar_tarea': {
      const it = findItem(state, a.id);
      if (!it) return { error: `No existe una tarea con id ${a.id}.` };
      const key = dayKey(a.dia, today);
      if (!itemsForDay(state, key).some((i) => i.id === it.id)) return { error: `«${it.name}» no estaba programada ${a.dia === 'ayer' ? 'ayer' : 'hoy'}.` };
      const v = Math.max(0, Math.round(Number(a.valor) || 0));
      const what = it.target ? `${v} de ${it.target} ${it.unit || ''}`.trim() : v ? 'Hecha' : 'Sin hacer';
      return { title: `Marcar «${it.name}» ${a.dia === 'ayer' ? 'ayer' : 'hoy'}`, lines: [what] };
    }
    case 'escribir_nota': {
      const t = String(a.texto || '').trim();
      if (!t) return { error: 'La nota está vacía.' };
      return { title: `Nota de ${a.dia === 'ayer' ? 'ayer' : 'hoy'}`, lines: [`«${t.slice(0, NOTE_MAX)}»`] };
    }
    case 'registrar_logro': {
      const t = String(a.texto || '').trim();
      if (!t) return { error: 'Falta el texto del logro.' };
      const pr = resolveProject(state, a.proyecto);
      if (pr.error) return pr;
      return { title: `Logro de ${a.dia === 'ayer' ? 'ayer' : 'hoy'}`, lines: [`«${t.slice(0, WIN_MAX)}»`, pr.project ? `Proyecto «${pr.project.name}»` : null].filter(Boolean) };
    }
    case 'crear_proyecto': {
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre.' };
      return { title: `Nuevo proyecto «${String(a.nombre).trim().slice(0, 60)}»`, lines: [cap(goalText(resolveGoal(state, a.objetivo))), a.repo ? `Repositorio: ${a.repo}` : null].filter(Boolean) };
    }
    case 'crear_hito': {
      const pr = resolveProject(state, a.proyecto);
      if (pr.error || !pr.project) return { error: pr.error || 'Falta el proyecto.' };
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre del hito.' };
      if (a.fecha && !DATE.test(a.fecha)) return { error: 'fecha debe ser YYYY-MM-DD.' };
      return { title: `Nuevo hito «${String(a.nombre).trim().slice(0, 80)}»`, lines: [`Proyecto «${pr.project.name}»`, a.fecha ? `Para el ${longDate(a.fecha)}` : null].filter(Boolean) };
    }
    case 'cerrar_hito': {
      const m = (state.milestones || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un hito con id ${a.id}.` };
      return { title: m.done ? `Reabrir el hito «${m.name}»` : `Hito conseguido: «${m.name}»`, lines: [] };
    }
    case 'apuntar_movimiento': {
      if (a.tipo !== 'gasto' && a.tipo !== 'ingreso') return { error: 'tipo debe ser gasto o ingreso.' };
      const amount = parseAmount(a.importe);
      if (!amount) return { error: 'importe debe ser un número positivo en euros.' };
      if (a.fecha && (!DATE.test(a.fecha) || a.fecha > today)) return { error: 'fecha debe ser YYYY-MM-DD y no futura.' };
      const pr = resolveProject(state, a.proyecto);
      if (pr.error) return pr;
      const cat = matchCategory(a.tipo, a.categoria, categories(state, a.tipo).map((c) => c.name));
      return {
        title: `${a.tipo === 'gasto' ? 'Gasto' : 'Ingreso'}: ${fmtMoney(amount, a.tipo)}`,
        lines: [[cat, String(a.concepto || '').trim() || null].filter(Boolean).join(' · '), pr.project ? `Proyecto «${pr.project.name}»` : null, a.fecha && a.fecha !== today ? longDate(a.fecha) : null].filter(Boolean),
      };
    }
    case 'actualizar_patrimonio': {
      if (!String(a.nombre || '').trim()) return { error: 'Falta el nombre.' };
      if (a.tipo !== 'activo' && a.tipo !== 'deuda') return { error: 'tipo debe ser activo o deuda.' };
      const v = Number(a.valor) === 0 ? 0 : parseAmount(a.valor);
      if (v === null) return { error: 'valor debe ser un número en euros, 0 o más.' };
      const old = findAsset(state, a.nombre);
      return {
        title: `${old ? 'Actualizar' : a.tipo === 'deuda' ? 'Nueva deuda' : 'Nuevo activo'} «${String(a.nombre).trim().slice(0, 60)}»`,
        lines: [`${old ? `${fmtMoney(old.value)} → ` : ''}${fmtMoney(v)}`, a.tipo === 'activo' ? matchCategory('patrimonio', a.categoria, categories(state, 'patrimonio').map((c) => c.name)) : 'Deuda'],
      };
    }
    case 'editar_movimiento': {
      const m = (state.money || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un movimiento con id ${a.id}. Búscalo con buscar_movimientos.` };
      const kind = a.tipo === 'gasto' || a.tipo === 'ingreso' ? a.tipo : m.kind;
      const lines = [];
      if (kind !== m.kind) lines.push(`Pasa a ser ${kind}`);
      if (a.categoria !== undefined || kind !== m.kind) {
        const c = a.categoria !== undefined ? exactCategory(state, kind, a.categoria) : exactCategory(state, kind, m.category);
        if (c.error && a.categoria !== undefined) return c;
        const name = c.name || OTHER;
        if (name !== m.category) lines.push(`Categoría: ${m.category} → ${name}`);
      }
      if (a.importe !== undefined) {
        const v = parseAmount(a.importe);
        if (!v) return { error: 'importe debe ser un número positivo en euros.' };
        if (v !== m.amount) lines.push(`Importe: ${fmtMoney(m.amount)} → ${fmtMoney(v)}`);
      }
      if (a.concepto !== undefined && String(a.concepto).trim() !== m.note) lines.push(`Concepto: «${String(a.concepto).trim().slice(0, 80)}»`);
      if (a.fecha !== undefined) {
        if (!DATE.test(a.fecha) || a.fecha > today) return { error: 'fecha debe ser YYYY-MM-DD y no futura.' };
        if (a.fecha !== m.date) lines.push(`Fecha: ${longDate(a.fecha)}`);
      }
      if (a.proyecto !== undefined) {
        const pr = resolveProject(state, a.proyecto);
        if (pr.error) return pr;
        lines.push(pr.project ? `Proyecto «${pr.project.name}»` : 'Sin proyecto');
      }
      if (!lines.length) return { error: 'No hay ningún cambio.' };
      return { title: `Cambiar ${m.kind} de ${fmtMoney(m.amount)}${m.note ? ` («${m.note}»)` : ''}`, lines };
    }
    case 'eliminar_movimiento': {
      const m = (state.money || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un movimiento con id ${a.id}. Búscalo con buscar_movimientos.` };
      return { title: `Borrar ${m.kind} de ${fmtMoney(m.amount)}`, lines: [[longDate(m.date), m.category, m.note || null].filter(Boolean).join(' · ')] };
    }
    case 'recategorizar_movimientos': {
      if (a.tipo !== 'gasto' && a.tipo !== 'ingreso') return { error: 'tipo debe ser gasto o ingreso.' };
      const to = exactCategory(state, a.tipo, a.a);
      if (to.error) return to;
      let from = null;
      if (a.de !== undefined && String(a.de).trim()) {
        const c = exactCategory(state, a.tipo, a.de);
        if (c.error) return c;
        from = c.name;
      }
      if (!from && !lc(a.concepto) && !a.desde && !a.hasta) return { error: 'Indica al menos de, concepto o fechas para saber qué movimientos cambiar.' };
      for (const k of ['desde', 'hasta']) if (a[k] && !DATE.test(a[k])) return { error: `${k} debe ser YYYY-MM-DD.` };
      const list = filterMoney(state, { tipo: a.tipo, categoria: from, texto: a.concepto, desde: a.desde, hasta: a.hasta }).filter((m) => m.category !== to.name);
      if (!list.length) return { error: 'Ningún movimiento cumple ese filtro (o ya están en esa categoría).' };
      const total = list.reduce((s, m) => s + m.amount, 0);
      return {
        title: `Pasar ${list.length} ${a.tipo === 'gasto' ? 'gasto' : 'ingreso'}${list.length === 1 ? '' : 's'} a ${to.name}`,
        lines: [`${fmtMoney(total)} en total`, ...list.slice(0, 5).map((m) => `${m.date} · ${fmtMoney(m.amount)} · ${m.category}${m.note ? ` · ${m.note}` : ''}`), list.length > 5 ? `y ${list.length - 5} más` : null].filter(Boolean),
      };
    }
    case 'editar_categoria': {
      if (!['gasto', 'ingreso', 'patrimonio'].includes(a.tipo)) return { error: 'tipo debe ser gasto, ingreso o patrimonio.' };
      const nombre = String(a.nombre || '').trim().slice(0, 30);
      if (!nombre) return { error: 'Falta el nombre.' };
      const cats = categories(state, a.tipo);
      const old = cats.find((c) => lc(c.name) === lc(nombre));
      const what = { gasto: 'de gasto', ingreso: 'de ingreso', patrimonio: 'de patrimonio' }[a.tipo];
      if (a.accion === 'crear') {
        if (old) return { error: `Ya existe la categoría ${what} «${old.name}».` };
        if (cats.length > CAT_MAX) return { error: `Como mucho ${CAT_MAX} categorías por tipo.` };
        return { title: `Nueva categoría ${what}: «${nombre}»`, lines: [] };
      }
      if (!old) return { error: `No hay ninguna categoría ${what} «${nombre}». Categorías: ${cats.map((c) => c.name).join(', ')}.` };
      if (old.name === OTHER) return { error: '«Otros» no se puede renombrar ni borrar.' };
      const n = a.tipo === 'patrimonio'
        ? (state.assets || []).filter((x) => x.kind === 'activo' && x.category === old.name).length
        : (state.money || []).filter((x) => x.kind === a.tipo && x.category === old.name).length;
      const count = n ? `${n} ${a.tipo === 'patrimonio' ? 'elemento' : 'movimiento'}${n === 1 ? '' : 's'}` : null;
      if (a.accion === 'renombrar') {
        const nuevo = String(a.nuevo_nombre || '').trim().slice(0, 30);
        if (!nuevo) return { error: 'Falta nuevo_nombre.' };
        const clash = cats.find((c) => lc(c.name) === lc(nuevo) && c !== old);
        if (clash) return { error: `Ya existe «${clash.name}». Para juntarlas, usa recategorizar_movimientos y luego borra esta.` };
        return { title: `Renombrar categoría «${old.name}» → «${nuevo}»`, lines: [count ? `${cap(count)} pasan al nombre nuevo` : null].filter(Boolean) };
      }
      if (a.accion === 'eliminar') return { title: `Borrar la categoría ${what} «${old.name}»`, lines: [count ? `${cap(count)} pasan a «Otros»` : 'No tiene nada dentro'] };
      return { error: 'accion debe ser crear, renombrar o eliminar.' };
    }
    case 'eliminar_patrimonio': {
      const x = findAsset(state, a.nombre);
      if (!x) return { error: `No hay nada en el patrimonio llamado «${String(a.nombre ?? '').trim()}». Hay: ${(state.assets || []).map((y) => y.name).join(', ') || 'nada'}.` };
      return { title: `Quitar «${x.name}» del patrimonio`, lines: [`${x.kind === 'deuda' ? 'Deuda' : x.category} · ${fmtMoney(x.value)}`] };
    }
    case 'editar_proyecto': {
      const pr = resolveProject(state, a.proyecto);
      if (pr.error || !pr.project) return { error: pr.error || 'Falta el proyecto.' };
      const p = pr.project;
      const lines = [];
      if (a.nombre && a.nombre.trim() !== p.name) lines.push(`Nombre: «${a.nombre.trim().slice(0, 60)}»`);
      if (a.objetivo !== undefined) {
        const r = resolveGoal(state, a.objetivo);
        lines.push(r.goalId === null ? 'Sin objetivo' : `Pasa al ${goalText(r)}`);
      }
      if (a.repo !== undefined) {
        if (a.repo && !/^https?:\/\//.test(a.repo)) return { error: 'repo debe ser una URL que empiece por https://' };
        lines.push(a.repo ? `Repositorio: ${a.repo}` : 'Sin repositorio');
      }
      if (typeof a.archivado === 'boolean' && a.archivado !== !!p.archived) lines.push(a.archivado ? 'Se archiva' : 'Se recupera');
      if (!lines.length) return { error: 'No hay ningún cambio.' };
      return { title: `Cambiar el proyecto «${p.name}»`, lines };
    }
    case 'editar_hito': {
      const m = (state.milestones || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un hito con id ${a.id}.` };
      const lines = [];
      if (a.nombre && a.nombre.trim() !== m.name) lines.push(`Nombre: «${a.nombre.trim().slice(0, 80)}»`);
      if (a.fecha !== undefined) {
        if (a.fecha && !DATE.test(a.fecha)) return { error: 'fecha debe ser YYYY-MM-DD o cadena vacía.' };
        lines.push(a.fecha ? `Para el ${longDate(a.fecha)}` : 'Sin fecha');
      }
      if (!lines.length) return { error: 'No hay ningún cambio.' };
      return { title: `Cambiar el hito «${m.name}»`, lines };
    }
    case 'eliminar_hito': {
      const m = (state.milestones || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un hito con id ${a.id}.` };
      return { title: `Borrar el hito «${m.name}»`, lines: [] };
    }
    case 'cambiar_ajustes': {
      const lines = [];
      if (a.tema) lines.push(`Tema ${a.tema === 'claro' ? 'claro' : 'oscuro'}`);
      for (const [k, label] of [['recordatorio', 'Recordatorio diario'], ['aviso_cierre', 'Aviso de cierre del día']]) {
        if (a[k] === undefined) continue;
        if (a[k] && !TIME.test(a[k])) return { error: `${k} debe ser HH:MM o cadena vacía.` };
        lines.push(a[k] ? `${label} a las ${a[k]}` : `${label}: desactivado`);
      }
      if (!lines.length) return { error: 'No hay ningún cambio.' };
      return { title: 'Cambiar ajustes', lines };
    }
    default:
      return { error: `Herramienta desconocida: ${name}.` };
  }
}

const findAsset = (state, name) => (state.assets || []).find((x) => x.name.toLowerCase() === String(name || '').trim().toLowerCase());

/** Proyecto por id o nombre. Sin referencia: ninguno. Referencia que no existe: error. */
function resolveProject(state, ref) {
  const r = String(ref ?? '').trim();
  if (!r) return { project: null };
  const ps = state.projects || [];
  const p = ps.find((x) => x.id === r) || ps.find((x) => x.name.toLowerCase() === r.toLowerCase())
    || ps.find((x) => x.name.toLowerCase().includes(r.toLowerCase()));
  return p ? { project: p } : { error: `No hay ningún proyecto «${r}». Proyectos: ${ps.map((x) => x.name).join(', ') || 'ninguno'}.` };
}

function withGoal(state, ref) {
  const r = resolveGoal(state, ref);
  if (r.newGoal) {
    const id = uid();
    const color = GOAL_COLORS[state.goals.length % GOAL_COLORS.length];
    return { state: upsertGoal(state, { id, name: r.newGoal, color, deadline: null }), goalId: id };
  }
  return { state, goalId: r.goalId };
}

/** Aplica una propuesta confirmada. Devuelve { state, msg } o { error }. */
export function apply(state, name, a = {}, today) {
  const check = describe(state, name, a, today);
  if (check.error) return { error: check.error };
  switch (name) {
    case 'crear_objetivo': {
      const nombre = String(a.nombre).trim().slice(0, 60);
      const existing = state.goals.find((g) => g.name.toLowerCase() === nombre.toLowerCase());
      const color = GOAL_COLORS.includes(a.color) ? a.color : existing?.color || GOAL_COLORS[state.goals.length % GOAL_COLORS.length];
      const goal = { ...(existing || { id: uid() }), name: nombre, color, deadline: a.fecha_limite || existing?.deadline || null };
      return { state: upsertGoal(state, goal), msg: existing ? 'Objetivo actualizado.' : 'Objetivo creado.' };
    }
    case 'crear_habito':
    case 'crear_evento': {
      const g = withGoal(state, a.objetivo);
      const target = cleanTarget(a.cantidad);
      const habit = name === 'crear_habito';
      const days = habit ? cleanDays(a.dias) : [];
      const item = {
        id: uid(), kind: habit ? 'habit' : 'event', name: String(a.nombre).trim().slice(0, 60), goalId: g.goalId ?? null,
        days, schedule: habit ? [{ from: today, days }] : undefined, date: habit ? undefined : a.fecha,
        target, unit: target ? String(a.unidad || '').trim().slice(0, 20) : '', start: today, end: null, pauses: [],
      };
      return { state: upsertItem(g.state, item), msg: habit ? 'Hábito creado. Empieza a contar hoy.' : 'Evento creado.' };
    }
    case 'editar_tarea': {
      const old = findItem(state, a.id);
      let next = state;
      const it = { ...old };
      if (a.nombre && a.nombre.trim()) it.name = a.nombre.trim().slice(0, 60);
      if (a.dias !== undefined && old.kind === 'habit') {
        const days = cleanDays(a.dias);
        if (days.join() !== daysOn(old, today).join()) {
          it.schedule = [...(old.schedule || [{ from: old.start, days: old.days }]).filter((s) => s.from < today), { from: today, days }];
          it.days = days;
        }
      }
      if (a.fecha !== undefined && old.kind === 'event') it.date = a.fecha;
      if (a.cantidad !== undefined) {
        it.target = cleanTarget(a.cantidad);
        it.unit = it.target ? String(a.unidad ?? old.unit ?? '').trim().slice(0, 20) : '';
      } else if (a.unidad !== undefined && old.target) it.unit = String(a.unidad).trim().slice(0, 20);
      if (a.objetivo !== undefined) {
        const g = withGoal(next, a.objetivo);
        next = g.state;
        it.goalId = g.goalId ?? null;
      }
      return { state: upsertItem(next, it), msg: 'Guardado.' };
    }
    case 'pausar_habito':
      return { state: togglePause(state, a.id, today, a.hasta || null), msg: 'Hábito en pausa. Su historial se queda.' };
    case 'reanudar_habito':
      return { state: togglePause(state, a.id, today), msg: 'Hábito reanudado.' };
    case 'eliminar_tarea':
      return { state: removeItem(state, a.id, today), msg: 'Eliminado. Los días pasados conservan su color.' };
    case 'programar_vacaciones':
      return { state: startBreak(state, a.desde, a.hasta || null, today).state, msg: 'Vacaciones programadas.' };
    case 'terminar_vacaciones':
      return { state: endBreak(state, currentBreak(state, today).id, today), msg: 'Vacaciones terminadas.' };
    case 'marcar_tarea': {
      const it = findItem(state, a.id);
      const key = dayKey(a.dia, today);
      if (!canEdit(key, today)) return { error: 'Solo se pueden marcar hoy y ayer.' };
      const v = Math.max(0, Math.round(Number(a.valor) || 0));
      return { state: setLog(state, key, it.id, v ? (it.target ? v : true) : null), msg: 'Marcado.', day: key };
    }
    case 'escribir_nota':
      return { state: setNote(state, dayKey(a.dia, today), a.texto), msg: 'Nota guardada.' };
    case 'registrar_logro': {
      const date = dayKey(a.dia, today);
      return { state: addWin(state, { date, text: a.texto, projectId: resolveProject(state, a.proyecto).project?.id || null, source: 'ia' }), msg: 'Logro apuntado.', day: date };
    }
    case 'crear_proyecto': {
      const g = withGoal(state, a.objetivo);
      const repo = /^https?:\/\//.test(a.repo || '') ? a.repo : null;
      return { state: upsertProject(g.state, { id: uid(), name: String(a.nombre).trim().slice(0, 60), goalId: g.goalId ?? null, links: repo ? { repo } : {}, created: today }), msg: 'Proyecto creado.' };
    }
    case 'crear_hito': {
      const pr = resolveProject(state, a.proyecto);
      return { state: upsertMilestone(state, { id: uid(), projectId: pr.project.id, name: String(a.nombre).trim().slice(0, 80), date: a.fecha || null, done: null }), msg: 'Hito creado.' };
    }
    case 'cerrar_hito':
      return { state: toggleMilestone(state, a.id, today), msg: 'Hito actualizado.' };
    case 'apuntar_movimiento': {
      const amount = parseAmount(a.importe);
      const m = {
        id: uid(), kind: a.tipo, amount, date: a.fecha || today, category: matchCategory(a.tipo, a.categoria, categories(state, a.tipo).map((c) => c.name)),
        note: String(a.concepto || '').trim().slice(0, 80), projectId: resolveProject(state, a.proyecto).project?.id || null,
        via: 'ia', at: new Date().toISOString(),
      };
      return { state: upsertMoney(state, m), msg: `${a.tipo === 'gasto' ? 'Gasto' : 'Ingreso'} apuntado.` };
    }
    case 'actualizar_patrimonio': {
      const old = findAsset(state, a.nombre);
      const v = Number(a.valor) === 0 ? 0 : parseAmount(a.valor);
      const category = a.tipo === 'deuda' ? 'Deudas' : matchCategory('patrimonio', a.categoria || old?.category, categories(state, 'patrimonio').map((c) => c.name));
      return { state: upsertAsset(state, { ...(old || { id: uid() }), name: String(a.nombre).trim().slice(0, 60), kind: a.tipo, category, value: v, updated: today }), msg: 'Patrimonio actualizado.' };
    }
    case 'editar_movimiento': {
      const m = state.money.find((x) => x.id === a.id);
      const kind = a.tipo === 'gasto' || a.tipo === 'ingreso' ? a.tipo : m.kind;
      const next = { ...m, kind };
      if (a.categoria !== undefined) next.category = exactCategory(state, kind, a.categoria).name;
      else if (kind !== m.kind) next.category = exactCategory(state, kind, m.category).name || OTHER;
      if (a.importe !== undefined) next.amount = parseAmount(a.importe);
      if (a.concepto !== undefined) next.note = String(a.concepto).trim().slice(0, 80);
      if (a.fecha !== undefined) next.date = a.fecha;
      if (a.proyecto !== undefined) next.projectId = resolveProject(state, a.proyecto).project?.id || null;
      return { state: upsertMoney(state, next), msg: 'Movimiento cambiado.' };
    }
    case 'eliminar_movimiento':
      return { state: deleteMoney(state, a.id), msg: 'Movimiento borrado.' };
    case 'recategorizar_movimientos': {
      const to = exactCategory(state, a.tipo, a.a).name;
      const from = a.de !== undefined && String(a.de).trim() ? exactCategory(state, a.tipo, a.de).name : null;
      const ids = new Set(filterMoney(state, { tipo: a.tipo, categoria: from, texto: a.concepto, desde: a.desde, hasta: a.hasta }).map((m) => m.id));
      return { state: { ...state, money: state.money.map((m) => (ids.has(m.id) ? { ...m, category: to } : m)) }, msg: `${ids.size} movimiento${ids.size === 1 ? '' : 's'} en ${to}.` };
    }
    case 'editar_categoria': {
      const cats = categories(state, a.tipo);
      const nombre = String(a.nombre).trim().slice(0, 30);
      let rows = cats.map((c) => ({ name: c.name, color: c.color, old: c.name }));
      if (a.accion === 'crear') {
        const i = rows.findIndex((r) => r.name === OTHER);
        rows.splice(i < 0 ? rows.length : i, 0, { name: nombre, color: null, old: null });
      } else if (a.accion === 'renombrar') {
        rows = rows.map((r) => (lc(r.name) === lc(nombre) ? { ...r, name: String(a.nuevo_nombre).trim().slice(0, 30) } : r));
      } else rows = rows.filter((r) => lc(r.name) !== lc(nombre));
      return { state: setCategories(state, a.tipo, rows), msg: { crear: 'Categoría creada.', renombrar: 'Categoría renombrada.', eliminar: 'Categoría borrada.' }[a.accion] };
    }
    case 'eliminar_patrimonio':
      return { state: deleteAsset(state, findAsset(state, a.nombre).id), msg: 'Quitado del patrimonio.' };
    case 'editar_proyecto': {
      const old = resolveProject(state, a.proyecto).project;
      let next = state;
      const p = { ...old, links: { ...(old.links || {}) } };
      if (a.nombre && a.nombre.trim()) p.name = a.nombre.trim().slice(0, 60);
      if (a.objetivo !== undefined) { const g = withGoal(next, a.objetivo); next = g.state; p.goalId = g.goalId ?? null; }
      if (a.repo !== undefined) { if (a.repo) p.links.repo = a.repo; else delete p.links.repo; }
      if (typeof a.archivado === 'boolean') p.archived = a.archivado;
      return { state: upsertProject(next, p), msg: 'Proyecto cambiado.' };
    }
    case 'editar_hito': {
      const m = state.milestones.find((x) => x.id === a.id);
      const next = { ...m };
      if (a.nombre && a.nombre.trim()) next.name = a.nombre.trim().slice(0, 80);
      if (a.fecha !== undefined) next.date = a.fecha || null;
      return { state: upsertMilestone(state, next), msg: 'Hito cambiado.' };
    }
    case 'eliminar_hito':
      return { state: deleteMilestone(state, a.id), msg: 'Hito borrado.' };
    case 'cambiar_ajustes': {
      const s = { ...state.settings };
      if (a.tema) s.theme = a.tema === 'claro' ? 'light' : 'dark';
      if (a.recordatorio !== undefined) s.reminder = a.recordatorio || null;
      if (a.aviso_cierre !== undefined) s.closeReminder = a.aviso_cierre || null;
      return { state: { ...state, settings: s }, msg: 'Ajustes guardados.', reminders: !!(a.recordatorio || a.aviso_cierre) };
    }
    default:
      return { error: 'Herramienta desconocida.' };
  }
}

// ——— Conversación ———

/** Historial en texto plano: así se puede cambiar de modelo o proveedor a mitad de charla. */
export function historyForModel(chat, limit = 30) {
  const out = [];
  for (const m of chat) {
    if (m.role === 'user') out.push({ role: 'user', text: m.text });
    else if (m.role === 'assistant') {
      // Las herramientas usadas van en el prompt de sistema, no aquí: si el modelo las viera
      // como texto suyo, las imitaría por escrito en vez de llamar a la herramienta.
      const text = m.text || ((m.proposals || []).length ? '(Usé herramientas; ver «Cambios de herramientas».)' : '');
      if (text) out.push({ role: 'assistant', text });
    }
  }
  // Los proveedores exigen alternar y empezar por la persona.
  const merged = [];
  for (const m of out) {
    if (merged.length && merged[merged.length - 1].role === m.role) merged[merged.length - 1].text += `\n\n${m.text}`;
    else merged.push({ ...m });
  }
  const recent = merged.slice(-limit);
  while (recent.length && recent[0].role !== 'user') recent.shift();
  return recent;
}

/**
 * Envía la conversación y deja que el modelo use herramientas hasta responder.
 * Las de lectura se ejecutan; las que cambian algo se convierten en propuestas.
 * Devuelve { text, proposals: [{ id, tool, args, title, lines, status }] }.
 */
export async function runAgent({ provider, key, model, state, today, chat, signal, maxSteps = 6, mode = 'todo', applyNow = null, memory = null, context = 'minimo', allow = null, modules = '' }) {
  const ad = adapters[provider];
  const getState = typeof state === 'function' ? state : () => state;
  // memory = { block: texto de la memoria, remember(texto), forget(id) }; sin ella, no hay herramientas de memoria.
  // allow(nombre) deja fuera las herramientas de los módulos apagados.
  const tools = [...TOOLS, ...READ_TOOLS, ...(memory ? MEMORY_TOOLS : [])].filter((t) => !allow || allow(t.name));
  const names = new Set(tools.map((t) => t.name));
  const conv = ad.start(
    systemPrompt(getState(), today, applyNow ? mode : 'todo', chat, memory ? (memory.block || true) : null, context, modules),
    historyForModel(chat, context === 'completo' ? 30 : 20),
  );
  const memories = [];
  const proposals = [];
  const texts = [];
  const usage = { input: 0, output: 0, cost: null, requests: 0 };
  const seen = new Set();
  let noTools = false;
  for (let step = 0; step < maxSteps; step++) {
    // El último paso, o si repite llamadas, se le pide que conteste ya con texto.
    if (step === maxSteps - 1) noTools = true;
    let res;
    try {
      res = await ad.send(conv, { key, model, tools, signal, provider, noTools });
    } catch (err) {
      err.usage = usage;
      // Si ya había propuesto algo, no se pierde por un fallo en el paso siguiente.
      if (proposals.length && err?.name !== 'AbortError') {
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
    let repeated = false;
    const results = res.calls.map((c) => {
      const sig = `${c.name}:${JSON.stringify(c.args)}`;
      if (seen.has(sig)) {
        repeated = true;
        return { ...c, result: { error: 'Ya hiciste esta misma llamada y tienes su resultado. No la repitas: responde ya a la persona con texto.' } };
      }
      seen.add(sig);
      if (!names.has(c.name)) return { ...c, result: { error: `La herramienta ${c.name} no está disponible (su módulo está apagado o no existe).` } };
      const cur = getState();
      if (c.name === 'leer_dias') return { ...c, result: readDays(cur, c.args.desde, c.args.hasta, today) };
      if (c.name === 'leer_progreso') return { ...c, result: readProgress(cur, c.args || {}, today) };
      if (c.name === 'leer_tarea') return { ...c, result: readItem(cur, c.args?.id, today) };
      if (c.name === 'leer_finanzas') return { ...c, result: readMoney(cur, c.args?.mes, today) };
      if (c.name === 'buscar_movimientos') return { ...c, result: searchMoney(cur, c.args || {}) };
      if (memory && c.name === 'recordar') {
        const r = memory.remember(c.args?.texto);
        if (r?.error) return { ...c, result: { error: r.error } };
        if (!r.duplicate) memories.push({ id: r.item.id, text: r.item.text, action: 'saved' });
        return { ...c, result: { ok: true, id: r.item.id, estado: r.duplicate ? 'Ya lo tenías guardado.' : 'Guardado en tu memoria.' } };
      }
      if (memory && c.name === 'olvidar') {
        const r = memory.forget(c.args?.id);
        if (r?.error) return { ...c, result: { error: r.error } };
        memories.push({ id: r.item.id, text: r.item.text, action: 'forgot' });
        return { ...c, result: { ok: true, estado: 'Borrado de tu memoria.' } };
      }
      const d = describe(cur, c.name, c.args, today);
      if (d.error) return { ...c, result: { error: d.error } };
      const p = { id: uid(), tool: c.name, args: c.args, title: d.title, lines: d.lines, status: 'pending' };
      proposals.push(p);
      if (applyNow && !needsConfirm(c.name, mode)) {
        const r = applyNow(p);
        if (r?.ok) return { ...c, result: { ok: true, estado: 'Aplicado ya. La persona tiene un botón para deshacerlo.' } };
        return { ...c, result: { error: r?.error || 'No se pudo aplicar.' } };
      }
      return { ...c, result: { ok: true, estado: 'Tarjeta mostrada en el chat con «Aplicar» y «Descartar»; la persona decidirá.' } };
    });
    ad.addResults(conv, res.raw, results);
    if (repeated) noTools = true;
  }
  if (!texts.length && !proposals.length && !memories.length) {
    texts.push('Este modelo no ha escrito ninguna respuesta (algunos solo saben usar herramientas). Prueba con otro modelo.');
  }
  return { text: texts.join('\n\n'), proposals, memories, usage };
}

// ——— Deshacer ———
// Un parche guarda solo lo que tocó un cambio (tareas, objetivos, vacaciones, ajustes,
// marcas y notas concretas), para poder deshacerlo sin pisar lo que pasó después.
const byId = (list) => new Map((list || []).map((x) => [x.id, x]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LISTS = ['items', 'goals', 'projects', 'milestones', 'wins', 'money', 'assets'];

export function diffPatch(before, after) {
  const patch = { items: {}, goals: {}, projects: {}, milestones: {}, wins: {}, money: {}, assets: {}, settings: {}, logs: {}, notes: {} };
  for (const kind of LISTS) {
    const b = byId(before[kind]); const a = byId(after[kind]);
    for (const id of new Set([...b.keys(), ...a.keys()])) if (!same(b.get(id), a.get(id))) patch[kind][id] = b.get(id) ?? null;
  }
  if (!same(before.breaks, after.breaks)) patch.breaks = before.breaks || [];
  for (const k of new Set([...Object.keys(before.settings || {}), ...Object.keys(after.settings || {})])) {
    if (!same(before.settings?.[k], after.settings?.[k])) patch.settings[k] = before.settings?.[k] ?? null;
  }
  for (const day of new Set([...Object.keys(before.logs || {}), ...Object.keys(after.logs || {})])) {
    const b = before.logs?.[day] || {}; const a = after.logs?.[day] || {};
    for (const id of new Set([...Object.keys(b), ...Object.keys(a)])) if (!same(b[id], a[id])) (patch.logs[day] ||= {})[id] = b[id] ?? null;
  }
  for (const day of new Set([...Object.keys(before.notes || {}), ...Object.keys(after.notes || {})])) {
    if (before.notes?.[day] !== after.notes?.[day]) patch.notes[day] = before.notes?.[day] ?? null;
  }
  return patch;
}

export function applyPatch(state, patch) {
  let next = { ...state };
  for (const kind of LISTS) {
    const entries = Object.entries(patch[kind] || {});
    if (!entries.length) continue;
    const map = byId(next[kind]);
    for (const [id, old] of entries) { if (old) map.set(id, old); else map.delete(id); }
    next[kind] = [...map.values()];
  }
  if (patch.breaks) next.breaks = patch.breaks;
  if (Object.keys(patch.settings || {}).length) next.settings = { ...next.settings, ...patch.settings };
  for (const [day, ids] of Object.entries(patch.logs || {})) for (const [id, v] of Object.entries(ids)) next = setLog(next, day, id, v);
  if (Object.keys(patch.notes || {}).length) {
    const notes = { ...(next.notes || {}) };
    for (const [day, v] of Object.entries(patch.notes)) { if (v) notes[day] = v; else delete notes[day]; }
    next.notes = notes;
  }
  return next;
}
