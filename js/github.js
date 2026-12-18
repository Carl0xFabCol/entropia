// Conector con GitHub: trae los commits y los PR fusionados de los repositorios enlazados a
// tus proyectos y los apunta como logros. Va directo del navegador a la API de GitHub
// (admite CORS). Sin token sirve para repositorios públicos (60 consultas por hora); con un
// token de solo lectura, también para los privados y solo con tus commits.
import { addDays, toKey, todayKey } from './dates.js';
import { addWin, WIN_MAX } from './store.js';

const KEY = 'entropia:github';
const API = 'https://api.github.com';
export const FIRST_DAYS = 7; // la primera vez se miran los últimos 7 días
export const MAX_DAYS = 30;

export function loadGithub(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || 'null') || {};
    const txt = (v) => (typeof v === 'string' ? v : '');
    return { token: txt(raw.token), login: txt(raw.login), synced: raw.synced && typeof raw.synced === 'object' ? raw.synced : {}, at: txt(raw.at) || null, error: txt(raw.error) || null };
  } catch {
    return { token: '', login: '', synced: {} };
  }
}

export function saveGithub(gh, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(gh)); } catch { /* sin espacio */ }
}

/** «dueño/repo» de un enlace de GitHub, o null. */
export function parseRepo(url) {
  const m = String(url || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Proyectos activos con repositorio de GitHub: [{ project, repo }]. */
export function githubProjects(state) {
  return (state.projects || []).filter((p) => !p.archived).map((p) => ({ project: p, repo: parseRepo(p.links?.repo) })).filter((x) => x.repo);
}

/** Desde qué día pedir: el día de la última sincronización (completo) o los últimos 7 días. */
export function sinceDay(lastIso, today) {
  const floor = addDays(today, -MAX_DAYS);
  if (!lastIso) return addDays(today, -FIRST_DAYS + 1);
  const d = toKey(new Date(lastIso));
  return d < floor ? floor : d;
}

class GithubError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function githubApi(path, { token, fetchFn = globalThis.fetch }) {
  const res = await fetchFn(`${API}${path}`, {
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.ok) return res.json();
  if (res.status === 401) throw new GithubError('GitHub no acepta el token. Revísalo en Ajustes.', 401);
  if (res.status === 403 || res.status === 429) throw new GithubError('GitHub ha puesto un límite de consultas. Prueba dentro de un rato o añade un token.', res.status);
  if (res.status === 404) throw new GithubError('No encuentro el repositorio (si es privado, hace falta un token con acceso).', 404);
  if (res.status === 409) return []; // repositorio vacío
  throw new GithubError(`GitHub ha respondido ${res.status}.`, res.status);
}

/** Quién es el dueño del token, para contar solo sus commits. */
export async function whoAmI(token, fetchFn) {
  const u = await githubApi('/user', { token, fetchFn });
  return u?.login || '';
}

/** Commits (sin los de fusión) y PR fusionados desde `since` (YYYY-MM-DD, hora local). */
export async function fetchActivity(repo, { since, token = '', login = '', fetchFn } = {}) {
  const sinceIso = new Date(`${since}T00:00:00`).toISOString();
  const q = new URLSearchParams({ since: sinceIso, per_page: '100' });
  if (login) q.set('author', login);
  const [commits, pulls] = await Promise.all([
    githubApi(`/repos/${repo}/commits?${q}`, { token, fetchFn }),
    githubApi(`/repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=50`, { token, fetchFn }),
  ]);
  return {
    commits: (Array.isArray(commits) ? commits : []).filter((c) => (c.parents || []).length < 2).map((c) => ({
      sha: c.sha, message: String(c.commit?.message || '').split('\n')[0].trim(), at: c.commit?.author?.date || c.commit?.committer?.date, url: c.html_url,
    })).filter((c) => c.at),
    prs: (Array.isArray(pulls) ? pulls : []).filter((p) => p.merged_at && p.merged_at >= sinceIso && (!login || p.user?.login?.toLowerCase() === login.toLowerCase()))
      .map((p) => ({ number: p.number, title: String(p.title || '').trim(), at: p.merged_at, url: p.html_url })),
  };
}

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Convierte la actividad en logros: uno por PR fusionado y uno por día con los commits de
 * ese día (se reescribe si luego hay más). `ref` evita duplicados entre sincronizaciones.
 */
export function activityToWins({ commits = [], prs = [] }, { repo, projectId = null, today = todayKey() }) {
  const name = repo.split('/')[1];
  const wins = [];
  const byDay = new Map();
  for (const c of commits) {
    const day = toKey(new Date(c.at));
    if (day > today) continue;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(c);
  }
  for (const [day, list] of byDay) {
    list.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const n = list.length;
    const head = n === 1 ? `1 commit en ${name}` : `${n} commits en ${name}`;
    const last = list[n - 1];
    wins.push({
      date: day, projectId, source: 'github', ref: `github:${repo}:commits:${day}`, url: n === 1 ? last.url : `https://github.com/${repo}/commits`,
      text: clip(last.message ? `${head}: «${last.message}»` : head, WIN_MAX),
    });
  }
  for (const p of prs) {
    const day = toKey(new Date(p.at));
    if (day > today) continue;
    wins.push({ date: day, projectId, source: 'github', ref: `github:${repo}#${p.number}`, url: p.url, text: clip(`PR #${p.number} fusionado en ${name}: ${p.title}`, WIN_MAX) });
  }
  return wins.sort((a, b) => a.date.localeCompare(b.date));
}

/** Mete los logros en el estado sin duplicar. Devuelve { state, added, updated }. */
export function mergeWins(state, wins) {
  let s = state;
  let added = 0;
  let updated = 0;
  for (const w of wins) {
    const had = (s.wins || []).some((x) => x.ref === w.ref);
    const next = addWin(s, w);
    if (next !== s) { if (had) updated++; else added++; }
    s = next;
  }
  return { state: s, added, updated };
}

/**
 * Sincroniza todos los proyectos con repositorio de GitHub.
 * Devuelve { state, gh, added, updated, errors: [{ project, error }] }.
 */
export async function syncGithub(state, gh, { today = todayKey(), now = new Date(), fetchFn } = {}) {
  let s = state;
  const next = { ...gh, synced: { ...gh.synced } };
  let added = 0;
  let updated = 0;
  const errors = [];
  if (next.token && !next.login) {
    try { next.login = await whoAmI(next.token, fetchFn); } catch (err) { return { state, gh, added, updated, errors: [{ project: null, error: err.message }] }; }
  }
  for (const { project, repo } of githubProjects(s)) {
    try {
      const act = await fetchActivity(repo, { since: sinceDay(next.synced[project.id], today), token: next.token, login: next.login, fetchFn });
      const r = mergeWins(s, activityToWins(act, { repo, projectId: project.id, today }));
      s = r.state;
      added += r.added;
      updated += r.updated;
      next.synced[project.id] = now.toISOString();
    } catch (err) {
      errors.push({ project, error: err.message || 'No se pudo hablar con GitHub.' });
    }
  }
  return { state: s, gh: next, added, updated, errors };
}
