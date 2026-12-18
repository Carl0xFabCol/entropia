// Servidor remoto de Entropía: la misma idea que la carpeta puente, pero en internet.
// - La app sube su foto de datos (PUT /api/estado) y recoge la bandeja (GET /api/bandeja).
// - Los agentes hablan MCP por HTTP (POST /mcp) con las mismas herramientas que el servidor local.
// - Los hooks de Claude Code y Codex avisan de cada sesión (POST /api/eventos) y recogen los
//   mensajes que dejas desde la app para la próxima sesión de un proyecto.
// Aquí no hay nada de Cloudflare: `store` es una interfaz (ver d1.js y la versión en memoria
// de las pruebas), así que todo se prueba con node:test.
import { handle } from '../../mcp/server.js';
import { readStateFile } from '../../js/bridge.js';
import { parseRepo } from '../../js/github.js';

export const TOOLS = ['claude-code', 'codex'];
const TOOL_NAMES = { 'claude-code': 'Claude Code', codex: 'Codex' };
const clip = (s, n) => { const t = String(s ?? '').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : null);

const DEFAULT_ORIGINS = ['https://carl0xfabcol.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173'];

function cors(req, env) {
  const origin = req.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) : DEFAULT_ORIGINS;
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Token en la cabecera Authorization o, para clientes que solo aceptan una URL, en ?key=. */
function authorized(req, url, env) {
  const h = req.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : url.searchParams.get('key');
  return sameSecret(token, env.ENTROPIA_TOKEN);
}

/** Proyecto de una sesión: por repositorio y, si no, por el nombre de la carpeta. */
export function projectFor(state, { repo, cwd }) {
  const ps = (state?.projects || []).filter((p) => !p.archived);
  const r = String(repo || '').toLowerCase();
  if (r) {
    const byRepo = ps.find((p) => parseRepo(p.links?.repo)?.toLowerCase() === r);
    if (byRepo) return byRepo;
  }
  const folder = String(cwd || '').split(/[\\/]/).filter(Boolean).pop()?.toLowerCase();
  if (!folder) return null;
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  return ps.find((p) => plain(p.name) === plain(folder)) || null;
}

/** Limpia un evento de un hook. Devuelve el evento o { error }. */
export function cleanEvent(raw = {}) {
  if (!TOOLS.includes(raw.tool)) return { error: `tool debe ser ${TOOLS.join(' o ')}` };
  const session = clip(raw.session, 120);
  if (!session) return { error: 'Falta session' };
  const at = Number.isNaN(Date.parse(raw.at)) ? new Date().toISOString() : new Date(raw.at).toISOString();
  return {
    tool: raw.tool, session, event: ['start', 'turn', 'end'].includes(raw.event) ? raw.event : 'turn', at,
    cwd: clip(raw.cwd, 300) || null, repo: parseRepo(raw.repo ? `https://github.com/${String(raw.repo).replace(/^.*github\.com[/:]/, '').replace(/\.git$/, '')}` : '') || null,
    branch: clip(raw.branch, 120) || null, turns: num(raw.turns), tokensIn: num(raw.tokensIn), tokensOut: num(raw.tokensOut),
    title: clip(raw.title, 140) || null, last: clip(raw.last, 600) || null, model: clip(raw.model, 80) || null,
  };
}

/** Une un evento con la sesión que ya había. */
export function mergeSession(old, ev, project) {
  const s = old ? { ...old } : { id: `${ev.tool}:${ev.session}`, tool: ev.tool, session: ev.session, started: ev.at, ended: null, turns: 0, tokensIn: 0, tokensOut: 0 };
  if (ev.at < s.started) s.started = ev.at;
  s.updated = ev.at > (s.updated || '') ? ev.at : s.updated;
  for (const k of ['cwd', 'repo', 'branch', 'last', 'model']) if (ev[k]) s[k] = ev[k];
  if (!s.title && ev.title) s.title = ev.title; // el primer mensaje da nombre a la sesión
  for (const k of ['turns', 'tokensIn', 'tokensOut']) if (ev[k] !== null && ev[k] !== undefined) s[k] = Math.max(s[k] || 0, ev[k]);
  if (ev.tool === 'codex' && ev.event === 'turn' && ev.turns === null) s.turns = (s.turns || 0) + 1; // Codex avisa una vez por turno
  if (ev.event === 'start') s.ended = null;
  if (ev.event === 'end') s.ended = ev.at;
  if (project) { s.projectId = project.id; s.projectName = project.name; }
  return s;
}

export function sessionsText(list) {
  if (!list.length) return 'No hay sesiones registradas todavía.';
  return list.map((s) => {
    const mins = Math.max(1, Math.round((Date.parse(s.ended || s.updated) - Date.parse(s.started)) / 60000));
    const bits = [TOOL_NAMES[s.tool] || s.tool, s.projectName || s.repo || s.cwd || 'sin proyecto', s.branch && `rama ${s.branch}`,
      `${s.started.slice(0, 16).replace('T', ' ')} UTC`, `${mins} min`, s.turns ? `${s.turns} turnos` : null, s.ended ? 'terminada' : 'abierta'].filter(Boolean);
    return `- ${bits.join(' · ')}${s.title ? `\n  «${s.title}»` : ''}${s.last ? `\n  Última respuesta: ${clip(s.last, 200)}` : ''}`;
  }).join('\n');
}

const EXTRA_TOOLS = [{
  name: 'sesiones',
  title: 'Sesiones de agentes',
  description: 'Sesiones recientes de Claude Code y Codex de la persona: proyecto, rama, cuándo, cuánto duraron y su última respuesta.',
  inputSchema: { type: 'object', properties: { proyecto: { type: 'string', description: 'Opcional: id o nombre del proyecto' }, limite: { type: 'integer', description: 'Por defecto 10, máximo 50' } }, additionalProperties: false },
}];

async function readJson(req, max = 2_000_000) {
  const text = await req.text();
  if (text.length > max) throw Object.assign(new Error('Demasiado grande'), { status: 413 });
  try { return JSON.parse(text || 'null'); } catch { throw Object.assign(new Error('JSON no válido'), { status: 400 }); }
}

async function mcp(req, store, env) {
  const body = await readJson(req);
  const extra = {
    tools: EXTRA_TOOLS,
    run: async (name, args) => {
      const limit = Math.min(50, Math.max(1, num(args?.limite) || 10));
      let list = await store.listSessions(50);
      if (args?.proyecto) {
        const q = String(args.proyecto).toLowerCase();
        list = list.filter((s) => s.projectId === args.proyecto || s.projectName?.toLowerCase().includes(q));
      }
      return { text: sessionsText(list.slice(0, limit)) };
    },
  };
  // El servidor va en UTC; «hoy» es el de la persona (TIME_ZONE, por defecto Madrid).
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: env.TIME_ZONE || 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const one = (m) => handle(m, store, { extra, today });
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(one))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const out = await one(body);
  return out ? json(out) : new Response(null, { status: 202 });
}

/** Punto de entrada: Request → Response. */
export async function handleRequest(req, env, store) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const ch = cors(req, env);
  const send = (body, status = 200) => json(body, status, ch);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: ch });
  if (path === '/' && req.method === 'GET') return send({ app: 'entropia-servidor', ok: true });
  if (!env.ENTROPIA_TOKEN) return send({ error: 'Falta configurar ENTROPIA_TOKEN en el servidor.' }, 500);
  if (!authorized(req, url, env)) return json({ error: 'No autorizado' }, 401, { ...ch, 'WWW-Authenticate': 'Bearer' });

  try {
    if (path === '/mcp') {
      if (req.method === 'POST') { const r = await mcp(req, store, env); for (const [k, v] of Object.entries(ch)) r.headers.set(k, v); return r; }
      return new Response(null, { status: 405, headers: { ...ch, Allow: 'POST' } });
    }
    if (path === '/api/estado' && req.method === 'PUT') {
      const body = await readJson(req, 5_000_000);
      const r = readStateFile(JSON.stringify(body));
      if (!r.ok) return send({ error: r.error }, 400);
      await store.writeState(JSON.stringify(body), r.exportedAt);
      return send({ ok: true });
    }
    if (path === '/api/estado' && req.method === 'GET') {
      const text = await store.readStateText();
      return text ? new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8', ...ch } }) : send({ error: 'Aún no hay datos' }, 404);
    }
    if (path === '/api/bandeja' && req.method === 'GET') return send(await store.readInbox());
    if (path === '/api/bandeja/hecho' && req.method === 'POST') {
      const body = await readJson(req);
      const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === 'string').slice(0, 500) : [];
      await store.ackOps(ids);
      return send({ ok: true, borrados: ids.length });
    }
    if (path === '/api/eventos' && req.method === 'POST') {
      const ev = cleanEvent(await readJson(req, 100_000));
      if (ev.error) return send({ error: ev.error }, 400);
      const st = await store.readState();
      const project = st.ok ? projectFor(st.state, ev) : null;
      const s = mergeSession(await store.getSession(`${ev.tool}:${ev.session}`), ev, project);
      await store.putSession(s);
      // El hook recoge a la vez los mensajes que esperan a este proyecto.
      const mensajes = ev.event === 'end' ? [] : await store.takeMessages(project?.id || null, s.id);
      return send({ ok: true, proyecto: project ? { id: project.id, nombre: project.name } : null, mensajes });
    }
    if (path === '/api/sesiones' && req.method === 'GET') {
      return send({ sesiones: await store.listSessions(Math.min(100, num(url.searchParams.get('limite')) || 30)) });
    }
    if (path === '/api/mensajes' && req.method === 'GET') return send({ mensajes: await store.listMessages(50) });
    if (path === '/api/mensajes' && req.method === 'POST') {
      const body = await readJson(req, 50_000);
      const text = clip(body?.texto, 4000);
      if (!text) return send({ error: 'Falta el texto' }, 400);
      const m = { id: crypto.randomUUID(), projectId: typeof body.proyecto === 'string' && body.proyecto ? body.proyecto : null, text, created: new Date().toISOString(), delivered: null, deliveredTo: null };
      await store.addMessage(m);
      return send({ ok: true, mensaje: m });
    }
    const del = path.match(/^\/api\/mensajes\/([\w-]+)$/);
    if (del && req.method === 'DELETE') { await store.deleteMessage(del[1]); return send({ ok: true }); }
    return send({ error: 'No encontrado' }, 404);
  } catch (err) {
    return send({ error: err.message || 'Error interno' }, err.status || 500);
  }
}
