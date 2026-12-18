// Puente con agentes externos (MCP). Lógica pura: la usan el servidor MCP (Node) y la app.
//
// Entropía no tiene servidor: los datos viven en el navegador. El puente es una carpeta
// compartida (la misma del vault, en «Entropía/»):
//   estado.json   foto de los datos que escribe la app (mismo formato que la copia)
//   bandeja.json  cambios que piden los agentes; la app los aplica al abrirse y los vacía
// Los agentes leen la foto con los cambios pendientes ya aplicados, así ven lo que han hecho
// aunque la app aún no los haya recogido.
import { addDays, todayKey } from './dates.js';
import { uid, addWin, upsertMilestone, normalize, WIN_MAX } from './store.js';
import { buildBaseContext, readProgress } from './ai-agent.js';
import { makeBackup } from './backup.js';
import { projectLastActivity } from './logic.js';
import { reposOf } from './github.js';

export const STATE_FILE = 'estado.json';
export const INBOX_FILE = 'bandeja.json';
export const INBOX_APP = 'entropia-bandeja';
export const BACK_DAYS = 30; // un agente puede apuntar logros de hasta 30 días atrás
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const AGENT_SOURCES = ['mcp', 'claude-code', 'chatgpt', 'github'];

// ——— Archivos ———
export const stateFileText = (state, now = new Date()) => JSON.stringify(makeBackup(state, now), null, 1);

export function readStateFile(text) {
  let raw = null;
  try { raw = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch { /* abajo */ }
  if (!raw || raw.app !== 'entropia' || !raw.data || typeof raw.data !== 'object') return { ok: false, error: 'estado.json no es un archivo de Entropía.' };
  return { ok: true, state: normalize(raw.data), exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null };
}

export const emptyInbox = () => ({ app: INBOX_APP, format: 1, ops: [] });

/** Lee la bandeja sin fallar: lo que no encaja se ignora. */
export function parseInbox(text) {
  let raw = null;
  try { raw = JSON.parse(text || 'null'); } catch { /* bandeja rota: se empieza de cero */ }
  if (!raw || raw.app !== INBOX_APP || !Array.isArray(raw.ops)) return emptyInbox();
  return { ...emptyInbox(), ops: raw.ops.filter((o) => o && typeof o.id === 'string' && TOOLS_BY_NAME[o.tool]?.write && o.args && typeof o.args === 'object') };
}

export const inboxText = (inbox) => JSON.stringify(inbox, null, 1);

// ——— Herramientas expuestas ———
const str = (description) => ({ type: 'string', description });
const schema = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export const BRIDGE_TOOLS = [
  {
    name: 'resumen',
    title: 'Resumen de Entropía',
    description: 'Fecha, objetivos, hábitos y eventos, proyectos con sus hitos abiertos, finanzas del mes y cómo van hoy y ayer. Llámala primero para conocer los ids.',
    inputSchema: schema({}),
  },
  {
    name: 'listar_proyectos',
    title: 'Proyectos',
    description: 'Proyectos activos con su objetivo, enlaces (repositorio…), hitos (abiertos y cerrados), logros de los últimos 14 días y última actividad.',
    inputSchema: schema({ incluir_archivados: { type: 'boolean', description: 'También los archivados' } }),
  },
  {
    name: 'leer_progreso',
    title: 'Progreso',
    description: 'Cumplimiento de hábitos y eventos en un tramo: media diaria, días al 100 % y detalle por tarea.',
    inputSchema: schema({
      periodo: { type: 'string', enum: ['semana', 'mes', 'año', '30dias'] },
      desde: str('YYYY-MM-DD (con hasta, sustituye a periodo)'),
      hasta: str('YYYY-MM-DD'),
      id: str('Opcional: id de un objetivo o de una tarea'),
    }),
  },
  {
    name: 'registrar_logro',
    title: 'Registrar logro',
    write: true,
    description: `Apunta un logro ya conseguido (un commit, una versión, un PR fusionado, una tarea terminada) en un proyecto. No cambia el color del día; el mapa lo marca con un punto. Usa «ref» para no duplicarlo si lo vuelves a enviar.`,
    inputSchema: schema({
      texto: str(`Qué se consiguió, en pasado y breve (máx. ${WIN_MAX} caracteres)`),
      proyecto: str('Opcional: id o nombre del proyecto'),
      fecha: str(`Opcional: YYYY-MM-DD, por defecto hoy; hasta ${BACK_DAYS} días atrás`),
      ref: str('Opcional: identificador estable (p. ej. «github:dueño/repo#12» o el SHA) para no duplicar'),
      enlace: str('Opcional: URL https del commit, PR o documento'),
      fuente: { type: 'string', enum: AGENT_SOURCES, description: 'Quién lo registra; por defecto «mcp»' },
    }, ['texto']),
  },
  {
    name: 'crear_hito',
    title: 'Crear hito',
    write: true,
    description: 'Crea un hito (un resultado concreto, con fecha opcional) en un proyecto. Devuelve su id.',
    inputSchema: schema({ proyecto: str('id o nombre del proyecto'), nombre: str('El hito, p. ej. «Publicar la v1»'), fecha: str('Opcional: YYYY-MM-DD') }, ['proyecto', 'nombre']),
  },
  {
    name: 'actualizar_hito',
    title: 'Actualizar hito',
    write: true,
    description: 'Cambia un hito: nombre, fecha prevista, o lo marca como conseguido (o lo vuelve a abrir).',
    inputSchema: schema({
      id: str('id del hito'),
      nombre: str('Opcional: nombre nuevo'),
      fecha: str('Opcional: YYYY-MM-DD; cadena vacía para quitarla'),
      estado: { type: 'string', enum: ['conseguido', 'abierto'], description: 'Opcional' },
    }, ['id']),
  },
  {
    name: 'pendientes',
    title: 'Cambios pendientes',
    description: 'Cambios pedidos por agentes que Entropía aún no ha recogido (se aplican al abrir la app).',
    inputSchema: schema({}),
  },
];
const TOOLS_BY_NAME = Object.fromEntries(BRIDGE_TOOLS.map((t) => [t.name, t]));
export const isWriteTool = (name) => !!TOOLS_BY_NAME[name]?.write;

function findProject(state, ref) {
  const r = String(ref ?? '').trim();
  if (!r) return { project: null };
  const ps = (state.projects || []).filter((p) => !p.archived);
  const low = r.toLowerCase();
  const p = ps.find((x) => x.id === r) || ps.find((x) => x.name.toLowerCase() === low) || ps.find((x) => x.name.toLowerCase().includes(low));
  return p ? { project: p } : { error: `No hay ningún proyecto activo «${r}». Proyectos: ${ps.map((x) => `${x.name} (${x.id})`).join(', ') || 'ninguno'}.` };
}

/**
 * Valida lo que pide un agente y lo deja listo para la bandeja: fechas absolutas, proyecto
 * resuelto a id e id del hito nuevo ya decidido (así el agente puede usarlo enseguida).
 * Devuelve { op } o { error }.
 */
export function prepareOp(state, tool, args = {}, today = todayKey(), now = new Date()) {
  const a = args && typeof args === 'object' ? args : {};
  const op = (clean) => ({ op: { id: uid(), tool, args: clean, at: now.toISOString() } });
  switch (tool) {
    case 'registrar_logro': {
      const texto = String(a.texto || '').trim();
      if (!texto) return { error: 'Falta el texto del logro.' };
      const fecha = a.fecha || today;
      if (!DATE.test(fecha)) return { error: 'fecha debe ser YYYY-MM-DD.' };
      if (fecha > today) return { error: 'Un logro es algo ya conseguido: la fecha no puede ser futura.' };
      if (fecha < addDays(today, -BACK_DAYS)) return { error: `Como mucho ${BACK_DAYS} días atrás.` };
      const pr = findProject(state, a.proyecto);
      if (pr.error) return pr;
      const enlace = /^https:\/\//.test(a.enlace || '') ? String(a.enlace) : null;
      return op({
        texto: texto.slice(0, WIN_MAX), fecha, proyecto: pr.project?.id || null, ref: a.ref ? String(a.ref).slice(0, 200) : null,
        enlace, fuente: AGENT_SOURCES.includes(a.fuente) ? a.fuente : 'mcp',
      });
    }
    case 'crear_hito': {
      const pr = findProject(state, a.proyecto);
      if (pr.error || !pr.project) return { error: pr.error || 'Falta el proyecto.' };
      const nombre = String(a.nombre || '').trim();
      if (!nombre) return { error: 'Falta el nombre del hito.' };
      if (a.fecha && !DATE.test(a.fecha)) return { error: 'fecha debe ser YYYY-MM-DD.' };
      return op({ id: uid(), proyecto: pr.project.id, nombre: nombre.slice(0, 80), fecha: a.fecha || null });
    }
    case 'actualizar_hito': {
      const m = (state.milestones || []).find((x) => x.id === a.id);
      if (!m) return { error: `No existe un hito con id ${a.id}. Consulta listar_proyectos.` };
      if (a.fecha && !DATE.test(a.fecha)) return { error: 'fecha debe ser YYYY-MM-DD.' };
      if (a.estado && !['conseguido', 'abierto'].includes(a.estado)) return { error: 'estado debe ser conseguido o abierto.' };
      const clean = { id: m.id };
      if (String(a.nombre || '').trim()) clean.nombre = String(a.nombre).trim().slice(0, 80);
      if (a.fecha !== undefined) clean.fecha = a.fecha || null;
      if (a.estado) clean.estado = a.estado;
      if (a.estado === 'conseguido') clean.dia = today;
      if (Object.keys(clean).length === 1) return { error: 'No hay nada que cambiar.' };
      return op(clean);
    }
    default:
      return { error: `Herramienta desconocida: ${tool}.` };
  }
}

/** Aplica un cambio ya preparado. Devuelve { state } o { error }. */
export function applyOp(state, op) {
  const a = op.args || {};
  const projectOk = (id) => !id || (state.projects || []).some((p) => p.id === id);
  switch (op.tool) {
    case 'registrar_logro':
      if (!projectOk(a.proyecto)) return { error: 'El proyecto ya no existe.' };
      return { state: addWin(state, { date: a.fecha, text: a.texto, projectId: a.proyecto, source: a.fuente || 'mcp', ref: a.ref, url: a.enlace }) };
    case 'crear_hito':
      if (!projectOk(a.proyecto)) return { error: 'El proyecto ya no existe.' };
      if ((state.milestones || []).some((m) => m.id === a.id)) return { state };
      return { state: upsertMilestone(state, { id: a.id, projectId: a.proyecto, name: a.nombre, date: a.fecha || null, done: null }) };
    case 'actualizar_hito': {
      const m = (state.milestones || []).find((x) => x.id === a.id);
      if (!m) return { error: 'El hito ya no existe.' };
      const next = { ...m };
      if (a.nombre) next.name = a.nombre;
      if (a.fecha !== undefined) next.date = a.fecha;
      if (a.estado === 'conseguido' && !m.done) next.done = a.dia;
      if (a.estado === 'abierto') next.done = null;
      return { state: upsertMilestone(state, next) };
    }
    default:
      return { error: 'Cambio desconocido.' };
  }
}

/**
 * Aplica la bandeja en orden. `seen` son ids ya aplicados antes (por si no se pudo vaciar
 * la bandeja): no se repiten. Devuelve { state, applied: [op], failed: [{ op, error }] }.
 */
export function applyOps(state, ops, seen = new Set()) {
  let s = state;
  const applied = [];
  const failed = [];
  for (const op of ops) {
    if (seen.has(op.id)) { applied.push(op); continue; }
    const r = applyOp(s, op);
    if (r.error) failed.push({ op, error: r.error });
    else { s = r.state; applied.push(op); }
  }
  return { state: s, applied, failed };
}

/** Lo que ve el agente: la foto con los cambios pendientes encima. */
export const viewState = (state, ops) => applyOps(state, ops).state;

export function describeOp(op) {
  const a = op.args || {};
  if (op.tool === 'registrar_logro') return `Logro del ${a.fecha}: «${a.texto}»`;
  if (op.tool === 'crear_hito') return `Hito nuevo «${a.nombre}»${a.fecha ? ` para el ${a.fecha}` : ''}`;
  if (op.tool === 'actualizar_hito') return `Hito ${a.id}: ${[a.nombre && `nombre «${a.nombre}»`, a.fecha !== undefined && `fecha ${a.fecha || 'sin fecha'}`, a.estado].filter(Boolean).join(', ')}`;
  return op.tool;
}

function projectsReport(state, today, all = false) {
  const since = addDays(today, -13);
  const goals = new Map((state.goals || []).map((g) => [g.id, g.name]));
  return (state.projects || []).filter((p) => all || !p.archived).map((p) => ({
    id: p.id,
    nombre: p.name,
    objetivo: p.goalId ? goals.get(p.goalId) || null : null,
    archivado: !!p.archived,
    enlaces: p.links || {},
    repositorios: reposOf(p),
    ultima_actividad: projectLastActivity(state, p.id) || null,
    hitos: (state.milestones || []).filter((m) => m.projectId === p.id)
      .map((m) => ({ id: m.id, nombre: m.name, fecha: m.date || null, conseguido: m.done || null })),
    logros_recientes: (state.wins || []).filter((w) => w.projectId === p.id && w.date >= since)
      .sort((a, b) => b.date.localeCompare(a.date)).map((w) => ({ fecha: w.date, texto: w.text, fuente: w.source })),
  }));
}

/**
 * Ejecuta una herramienta sobre la foto y la bandeja. No toca archivos: devuelve el texto
 * de respuesta y, si es de escritura, la operación que hay que añadir a la bandeja.
 * Devuelve { text, op?, error? }.
 */
export function runTool(name, args, { state, ops = [], today = todayKey(), exportedAt = null, now = new Date() }) {
  const tool = TOOLS_BY_NAME[name];
  if (!tool) return { error: `Herramienta desconocida: ${name}.` };
  const view = viewState(state, ops);
  const pendingNote = ops.length ? `\n\n(${ops.length} ${ops.length === 1 ? 'cambio pendiente' : 'cambios pendientes'} de que se abra Entropía; ya están incluidos arriba.)` : '';
  const age = exportedAt ? `\nFoto de los datos: ${exportedAt}.` : '';
  switch (name) {
    case 'resumen':
      return { text: buildBaseContext(view, today) + age + pendingNote };
    case 'listar_proyectos':
      return { text: JSON.stringify(projectsReport(view, today, !!args?.incluir_archivados), null, 1) + pendingNote };
    case 'leer_progreso': {
      const r = readProgress(view, args || {}, today);
      return r.error ? { error: r.error } : { text: JSON.stringify(r, null, 1) };
    }
    case 'pendientes':
      return { text: ops.length ? ops.map((o) => `- ${describeOp(o)} (pedido ${o.at})`).join('\n') : 'No hay cambios pendientes.' };
    default: {
      const r = prepareOp(view, name, args, today, now);
      if (r.error) return { error: r.error };
      const extra = name === 'crear_hito' ? ` id del hito: ${r.op.args.id}.` : '';
      return { op: r.op, text: `Hecho: ${describeOp(r.op)}.${extra} Se verá en Entropía la próxima vez que se abra (o al sincronizar).` };
    }
  }
}
