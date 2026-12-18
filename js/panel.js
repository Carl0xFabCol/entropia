// Panel: tarjetas con lo que pasa fuera de la app (GitHub, sesiones de agentes, conexiones,
// noticias y finanzas). Aquí van los datos y las cuentas; la vista está en app.js.
// Lo que se trae de internet se guarda aparte (clave «entropia:panel»), no va en la copia.
import { githubApi } from './github.js';
import { toKey, addDays } from './dates.js';

const KEY = 'entropia:panel';

export const CARDS = ['github', 'agentes', 'conexiones', 'noticias', 'finanzas'];
export const CARD_NAMES = { github: 'GitHub', agentes: 'Agentes', conexiones: 'Conexiones', noticias: 'Noticias', finanzas: 'Finanzas' };

export const NEWS_SOURCES = { hn: 'Hacker News', devto: 'DEV' };
export const NEWS_DEFAULT = { topics: ['AI', 'JavaScript', 'Productivity'], sources: { hn: true, devto: true }, count: 8 };
export const TOPIC_MAX = 8;

/** Configuración del panel en los ajustes, con valores por defecto y sin basura. */
export function panelConfig(settings = {}) {
  const raw = settings.panel || {};
  const known = (list) => (Array.isArray(list) ? list.filter((c, i) => CARDS.includes(c) && list.indexOf(c) === i) : []);
  const order = [...known(raw.order), ...CARDS.filter((c) => !known(raw.order).includes(c))];
  const n = raw.news || {};
  const topics = Array.isArray(n.topics) ? [...new Set(n.topics.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, TOPIC_MAX) : NEWS_DEFAULT.topics;
  const sources = { ...NEWS_DEFAULT.sources, ...(n.sources && typeof n.sources === 'object' ? n.sources : {}) };
  const count = [4, 8, 12, 20].includes(n.count) ? n.count : NEWS_DEFAULT.count;
  return { order, hidden: known(raw.hidden), news: { topics, sources, count } };
}

export function loadPanelCache(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || 'null') || {};
    const part = (p) => (p && typeof p === 'object' ? p : {});
    return { github: part(raw.github), news: part(raw.news), ghUser: typeof raw.ghUser === 'string' ? raw.ghUser : '' };
  } catch {
    return { github: {}, news: {}, ghUser: '' };
  }
}

export function savePanelCache(c, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(c)); } catch { /* sin espacio */ }
}

// ——— GitHub ———
export const GH_DAYS = 84; // 12 semanas

/** Usuario de GitHub válido o '' (para quien no tiene token). */
export function cleanGhUser(s) {
  const u = String(s || '').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').split('/')[0];
  return /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u) ? u : '';
}

/**
 * Repositorios con actividad reciente y sus commits por día (de las últimas 12 semanas).
 * Con token: los tuyos y en los que colaboras, privados incluidos. Sin token: los públicos
 * del usuario. Devuelve [{ full, name, private, language, url, pushedAt, days: {día: n} }].
 */
export async function fetchRecentRepos({ token = '', login = '', user = '', fetchFn, now = new Date(), max = 6 } = {}) {
  const who = login || user;
  if (!token && !who) throw new Error('Falta tu usuario de GitHub.');
  const list = token
    ? await githubApi('/user/repos?sort=pushed&per_page=12&affiliation=owner,collaborator', { token, fetchFn })
    : await githubApi(`/users/${encodeURIComponent(who)}/repos?sort=pushed&per_page=12`, { token, fetchFn });
  const since = new Date(now.getTime() - GH_DAYS * 864e5);
  const recent = (Array.isArray(list) ? list : []).filter((r) => !r.archived && Date.parse(r.pushed_at) >= since.getTime()).slice(0, max);
  const q = new URLSearchParams({ since: since.toISOString(), per_page: '100' });
  if (who) q.set('author', who);
  return Promise.all(recent.map(async (r) => {
    const commits = await githubApi(`/repos/${r.full_name}/commits?${q}`, { token, fetchFn }).catch(() => []);
    const days = {};
    for (const c of Array.isArray(commits) ? commits : []) {
      if ((c.parents || []).length > 1) continue;
      const at = c.commit?.author?.date || c.commit?.committer?.date;
      if (!at) continue;
      const d = toKey(new Date(at));
      days[d] = (days[d] || 0) + 1;
    }
    return { full: r.full_name, name: r.name, private: !!r.private, language: r.language || null, url: r.html_url, pushedAt: r.pushed_at, days };
  }));
}

const sumDays = (days, from, to) => Object.entries(days || {}).reduce((s, [d, n]) => (d >= from && d <= to ? s + n : s), 0);

/** Cuentas del dashboard de GitHub: repos ordenados por commits de la semana, totales y mapa. */
export function repoStats(repos = [], today) {
  const from7 = addDays(today, -6);
  const list = repos.map((r) => ({
    ...r,
    week: sumDays(r.days, from7, today),
    total: sumDays(r.days, addDays(today, -GH_DAYS + 1), today),
    spark: Array.from({ length: 14 }, (_, i) => r.days?.[addDays(today, i - 13)] || 0),
  })).sort((a, b) => b.week - a.week || String(b.pushedAt).localeCompare(String(a.pushedAt)));
  const heat = {};
  for (const r of repos) for (const [d, n] of Object.entries(r.days || {})) heat[d] = (heat[d] || 0) + n;
  return {
    repos: list,
    week: list.reduce((s, r) => s + r.week, 0),
    total: list.reduce((s, r) => s + r.total, 0),
    active: list.filter((r) => r.week > 0).length,
    heat,
  };
}

/** Nivel 0-4 de un día con n commits (como las casillas del mapa). */
export const heatLevel = (n) => (n <= 0 ? 0 : n <= 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

// ——— Agentes ———
const tokensOf = (s) => (s.tokensIn || 0) + (s.tokensOut || 0);
export const ACTIVE_MIN = 20;

export function sessionMins(s) {
  const end = Date.parse(s.ended || s.updated);
  const start = Date.parse(s.started);
  return Number.isFinite(end - start) ? Math.max(1, Math.round((end - start) / 60000)) : 0;
}

/** Sesión que sigue abierta: sin fin y con actividad en los últimos 20 minutos. */
export const isActive = (s, now = new Date()) => !s.ended && now.getTime() - Date.parse(s.updated) < ACTIVE_MIN * 60000;

/**
 * Resumen de las sesiones de un periodo (días hacia atrás desde hoy, 1 = solo hoy).
 * Devuelve { list, count, tokens, minutes, byTool: {tool: tokens}, active }.
 */
export function agentStats(sessions = [], { today, days = 1, now = new Date() } = {}) {
  const from = addDays(today, -days + 1);
  const list = sessions.filter((s) => {
    const d = toKey(new Date(s.updated || s.started));
    return d >= from && d <= today;
  }).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  const byTool = {};
  for (const s of list) byTool[s.tool] = (byTool[s.tool] || 0) + tokensOf(s);
  return {
    list,
    count: list.length,
    tokens: list.reduce((n, s) => n + tokensOf(s), 0),
    minutes: list.reduce((n, s) => n + sessionMins(s), 0),
    byTool,
    active: sessions.filter((s) => isActive(s, now)).sort((a, b) => String(b.updated).localeCompare(String(a.updated)))[0] || null,
  };
}

export { tokensOf };

/** 12 345 → «12k»; 1 234 567 → «1,2 M». */
export function shortTokens(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',').replace(',0', '')} M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

/** 185 → «3 h 05»; 40 → «40 min». */
export function shortMinutes(m) {
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

// ——— Noticias ———
const tag = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const httpUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : null);

/** Titulares de Hacker News y DEV para los temas elegidos, de los últimos 3 días. */
export async function fetchNews(cfg, { fetchFn = globalThis.fetch, now = new Date() } = {}) {
  const since = Math.floor(now.getTime() / 1000) - 3 * 86400;
  const jobs = [];
  for (const topic of cfg.topics) {
    if (cfg.sources.hn) {
      const q = new URLSearchParams({ query: topic, tags: 'story', numericFilters: `created_at_i>${since}`, hitsPerPage: '8' });
      jobs.push(fetchFn(`https://hn.algolia.com/api/v1/search?${q}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HN ${r.status}`))))
        .then((d) => (d.hits || []).map((h) => ({
          topic, source: 'hn', title: String(h.title || '').trim(), at: h.created_at,
          url: httpUrl(h.url) || `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`,
          discuss: `https://news.ycombinator.com/item?id=${encodeURIComponent(h.objectID)}`, score: h.points || 0, comments: h.num_comments || 0,
        }))));
    }
    if (cfg.sources.devto && tag(topic)) {
      jobs.push(fetchFn(`https://dev.to/api/articles?tag=${encodeURIComponent(tag(topic))}&top=3&per_page=8`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`DEV ${r.status}`))))
        .then((d) => (Array.isArray(d) ? d : []).map((a) => ({
          topic, source: 'devto', title: String(a.title || '').trim(), at: a.published_at, url: httpUrl(a.url),
          discuss: httpUrl(a.url), score: a.public_reactions_count ?? a.positive_reactions_count ?? 0, comments: a.comments_count || 0, desc: String(a.description || '').trim().slice(0, 200),
        }))));
    }
  }
  const res = await Promise.allSettled(jobs);
  const ok = res.filter((r) => r.status === 'fulfilled');
  if (jobs.length && !ok.length) throw new Error('No se han podido traer noticias.');
  return mergeNews(ok.flatMap((r) => r.value), cfg.count);
}

/** La misma noticia con otro seguimiento (utm_…, ref) o con barra final cuenta como repetida. */
function urlKey(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|ref$|source$)/i.test(k)) x.searchParams.delete(k);
    return `${x.host}${x.pathname.replace(/\/$/, '')}${x.search}`.toLowerCase();
  } catch { return String(u).toLowerCase(); }
}

/** Quita repetidos y los que no tienen enlace; ordena por interés y se queda con `count`. */
export function mergeNews(items, count = 8) {
  const seen = new Set();
  const out = [];
  for (const it of [...items].sort((a, b) => b.score - a.score)) {
    if (!it.title || !it.url) continue;
    const k = urlKey(it.url);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out.slice(0, count);
}

/** Clave de la configuración de noticias, para saber si lo guardado sigue valiendo. */
export const newsKey = (cfg) => JSON.stringify([cfg.topics, cfg.sources, cfg.count]);
