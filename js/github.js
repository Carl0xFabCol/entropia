// Conector con GitHub: trae los commits y los PR fusionados de los repositorios enlazados a
// tus proyectos y los apunta como logros. Va directo del navegador a la API de GitHub
// (admite CORS). Sin token sirve para repositorios públicos (60 consultas por hora); con un
// token de solo lectura, también para los privados y solo con tus commits.
import { addDays, toKey, todayKey } from './dates.js';
import { addWin, WIN_MAX, recordActivity } from './store.js';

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
      // Los commits van al registro (cuántos por día); los PR fusionados siguen siendo logros.
      s = recordActivity(s, 'github', { [repo]: commitsByDay(act.commits, today) });
      const r = mergeWins(s, activityToWins({ prs: act.prs }, { repo, projectId: project.id, today }));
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

/** { día: commits } a partir de la lista de commits (día en hora local). */
export function commitsByDay(commits = [], today = todayKey()) {
  const out = {};
  for (const c of commits) {
    const d = toKey(new Date(c.at));
    if (d <= today) out[d] = (out[d] || 0) + 1;
  }
  return out;
}

// ——— Historial completo (calendario de contribuciones, API GraphQL) ———
// Necesita token: GitHub no deja usar GraphQL sin él. Cuenta lo mismo que el calendario de
// tu perfil: commits hechos con un correo de tu cuenta, en la rama principal de cada repo.

export async function githubGraphql(query, variables, { token, fetchFn = globalThis.fetch }) {
  if (!token) throw new GithubError('Para traer el historial hace falta un token de GitHub.', 401);
  const res = await fetchFn(`${API}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401) throw new GithubError('GitHub no acepta el token. Revísalo en Ajustes.', 401);
  if (res.status === 403 || res.status === 429) throw new GithubError('GitHub ha puesto un límite de consultas. Prueba dentro de un rato.', res.status);
  if (!res.ok) throw new GithubError(`GitHub ha respondido ${res.status}.`, res.status);
  const body = await res.json();
  if (body?.errors?.length && !body.data) throw new GithubError(String(body.errors[0].message || 'GitHub no ha entendido la consulta.'), 400);
  return body.data;
}

const yearRange = (y) => ({ from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` });

/**
 * Prelectura: en qué años hay actividad y cuántos commits tiene cada uno.
 * Devuelve { login, years: [{ year, commits, private }] } del más reciente al más antiguo.
 */
export async function scanYears({ token, fetchFn } = {}) {
  const first = await githubGraphql('query { viewer { login contributionsCollection { contributionYears } } }', {}, { token, fetchFn });
  const login = first?.viewer?.login || '';
  const years = (first?.viewer?.contributionsCollection?.contributionYears || []).filter(Number.isInteger).sort((a, b) => b - a).slice(0, 20);
  if (!years.length) return { login, years: [] };
  const parts = years.map((y) => `y${y}: contributionsCollection(from: "${yearRange(y).from}", to: "${yearRange(y).to}") { totalCommitContributions restrictedContributionsCount }`);
  const data = await githubGraphql(`query { viewer { ${parts.join(' ')} } }`, {}, { token, fetchFn });
  return {
    login,
    years: years.map((y) => {
      const c = data?.viewer?.[`y${y}`] || {};
      return { year: y, commits: c.totalCommitContributions || 0, private: c.restrictedContributionsCount || 0 };
    }),
  };
}

const YEAR_QUERY = `query($from: DateTime!, $to: DateTime!, $after: String) {
  viewer { contributionsCollection(from: $from, to: $to) {
    commitContributionsByRepository(maxRepositories: 100) {
      repository { nameWithOwner }
      contributions(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes { occurredAt commitCount } }
    }
  } }
}`;

/**
 * Commits por repositorio y día de un año: { 'dueño/repo': { día: commits } }.
 * Cada repositorio trae hasta 100 días por consulta; si tiene más, se piden las páginas
 * siguientes solo para él.
 */
export async function fetchYear(year, { token, fetchFn } = {}) {
  const vars = yearRange(year);
  const out = {};
  const add = (repo, nodes) => {
    const row = (out[repo] ||= {});
    for (const n of nodes || []) {
      const d = String(n.occurredAt || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && n.commitCount > 0) row[d] = (row[d] || 0) + n.commitCount;
    }
  };
  const first = await githubGraphql(YEAR_QUERY, { ...vars, after: null }, { token, fetchFn });
  const list = first?.viewer?.contributionsCollection?.commitContributionsByRepository || [];
  for (const entry of list) {
    const repo = entry?.repository?.nameWithOwner;
    if (!repo) continue;
    add(repo, entry.contributions?.nodes);
    let page = entry.contributions?.pageInfo;
    for (let i = 0; page?.hasNextPage && i < 5; i++) {
      const more = await githubGraphql(YEAR_QUERY, { ...vars, after: page.endCursor }, { token, fetchFn });
      const again = (more?.viewer?.contributionsCollection?.commitContributionsByRepository || []).find((e) => e?.repository?.nameWithOwner === repo);
      if (!again) break;
      add(repo, again.contributions?.nodes);
      page = again.contributions?.pageInfo;
    }
  }
  return out;
}

/**
 * Trae los años elegidos y los mete en el registro. `onYear(year)` avisa del progreso.
 * Devuelve { state, repos: { 'dueño/repo': commits }, days }.
 */
export async function importHistory(state, years, { token, fetchFn, onYear } = {}) {
  let s = state;
  const repos = {};
  const days = new Set();
  for (const y of years) {
    onYear?.(y);
    const data = await fetchYear(y, { token, fetchFn });
    for (const [repo, row] of Object.entries(data)) {
      for (const [d, n] of Object.entries(row)) { repos[repo] = (repos[repo] || 0) + n; days.add(d); }
    }
    s = recordActivity(s, 'github', data);
  }
  return { state: s, repos, days: days.size };
}
