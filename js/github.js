// Conector con GitHub: trae los commits y los PR fusionados de los repositorios enlazados a
// tus proyectos y los apunta como logros. Va directo del navegador a la API de GitHub
// (admite CORS). Sin token sirve para repositorios públicos (60 consultas por hora); con un
// token de solo lectura, también para los privados y solo con tus commits.
import { addDays, toKey, todayKey } from './dates.js';
import { addWin, WIN_MAX, recordActivity, uid } from './store.js';

const KEY = 'entropia:github';
const API = 'https://api.github.com';
export const FIRST_DAYS = 7; // la primera vez se miran los últimos 7 días
export const MAX_DAYS = 30;

export function loadGithub(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || 'null') || {};
    const txt = (v) => (typeof v === 'string' ? v : '');
    return {
      token: txt(raw.token), login: txt(raw.login), synced: raw.synced && typeof raw.synced === 'object' ? raw.synced : {}, at: txt(raw.at) || null, error: txt(raw.error) || null,
      // Con el botón «Conectar con GitHub» (via 'app') el token puede caducar y se renueva con `refresh`.
      via: raw.via === 'app' ? 'app' : '', refresh: txt(raw.refresh) || null, expires: txt(raw.expires) || null,
    };
  } catch {
    return { token: '', login: '', synced: {} };
  }
}

export function saveGithub(gh, storage = globalThis.localStorage) {
  try { storage.setItem(KEY, JSON.stringify(gh)); } catch { /* sin espacio */ }
}

/** Guarda lo que devuelve el botón «Conectar con GitHub» (sustituye a un token pegado a mano). */
export function connectedGithub(gh, { token, refresh = null, expires = null, login = '' }) {
  return { ...gh, token, refresh, expires, login: login || '', via: 'app', error: null };
}

/** Quita la conexión (botón o token a mano); lo ya sincronizado se recuerda. */
export const disconnectedGithub = (gh) => ({ ...gh, token: '', login: '', refresh: null, expires: null, via: '' });

/** El token del botón caduca (o caducará en 5 minutos) y hay con qué renovarlo. */
export function needsRefresh(gh, now = Date.now()) {
  return !!(gh.token && gh.via === 'app' && gh.refresh && gh.expires && Date.parse(gh.expires) - now < 5 * 60_000);
}

/** Lee ?github=…, ?github_error=… y la vuelta de elegir repos (?installation_id=…) de la dirección. */
export function readGithubReturn(href) {
  const u = new URL(href);
  const keys = ['github', 'github_error', 'installation_id', 'setup_action', 'code', 'state'];
  const ticket = u.searchParams.get('github');
  const error = u.searchParams.get('github_error');
  const installed = u.searchParams.get('installation_id') || u.searchParams.get('setup_action');
  if (!ticket && !error && !installed) return null;
  for (const k of keys) u.searchParams.delete(k);
  return { ticket, error, installed: !!installed, clean: u.toString() };
}

/** Instalaciones de la GitHub App que ve este token (0 = aún no has elegido repos). null si no se sabe. */
export async function countInstallations(token, fetchFn) {
  try { const r = await githubApi('/user/installations?per_page=1', { token, fetchFn }); return Number.isFinite(r?.total_count) ? r.total_count : null; } catch { return null; }
}

/** Dónde elegir qué repos ve Entropía: la página de la GitHub App, o la lista de apps instaladas. */
export const installUrl = (slug) => (slug ? `https://github.com/apps/${encodeURIComponent(slug)}/installations/new` : 'https://github.com/settings/installations');

/** «dueño/repo» de un enlace de GitHub, o null. */
export function parseRepo(url) {
  const m = String(url || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** «dueño/repo» a partir de «dueño/repo» o de un enlace de GitHub, o null. */
export function cleanRepo(v) {
  const s = String(v || '').trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(s)) return s.replace(/\.git$/i, '');
  return parseRepo(s);
}

/** Repositorios de un proyecto, sin repetir: `repos` y, de proyectos antiguos, `links.repo`. */
export function reposOf(p) {
  const out = [];
  const seen = new Set();
  for (const v of [...(Array.isArray(p?.repos) ? p.repos : []), p?.links?.repo]) {
    const r = cleanRepo(v);
    if (r && !seen.has(r.toLowerCase())) { seen.add(r.toLowerCase()); out.push(r); }
  }
  return out;
}

/** Proyectos activos con repositorio de GitHub: [{ project, repo }], uno por repo. */
export function githubProjects(state) {
  return (state.projects || []).filter((p) => !p.archived).flatMap((p) => reposOf(p).map((repo) => ({ project: p, repo })));
}

/** Proyectos (activos o no) que tienen este repositorio. */
export function projectsWithRepo(state, repo) {
  const r = String(repo || '').toLowerCase();
  return (state.projects || []).filter((p) => reposOf(p).some((x) => x.toLowerCase() === r));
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
      const key = `${project.id}:${repo.toLowerCase()}`;
      const act = await fetchActivity(repo, { since: sinceDay(next.synced[key] || next.synced[project.id], today), token: next.token, login: next.login, fetchFn });
      // Los commits van al registro (cuántos por día); los PR fusionados siguen siendo logros.
      s = recordActivity(s, 'github', { [repo]: commitsByDay(act.commits, today) });
      const r = mergeWins(s, activityToWins({ prs: act.prs }, { repo, projectId: project.id, today }));
      s = r.state;
      added += r.added;
      updated += r.updated;
      // Releases e hitos, si se pidieron al llevar el repo al proyecto.
      if (project.gh?.releases || project.gh?.milestones) {
        const extra = await fetchReleasesAndMilestones(repo, { token: next.token, fetchFn, releases: project.gh.releases, milestones: project.gh.milestones });
        const rw = mergeWins(s, releasesToWins(extra.releases, { repo, projectId: project.id, today }));
        s = rw.state;
        added += rw.added;
        s = mergeMilestones(s, extra.milestones, { repo, projectId: project.id });
      }
      next.synced[key] = now.toISOString();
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

// ——— Repositorios de la cuenta (pestaña Repositorios de Proyectos) ———

const REPOS_KEY = 'entropia:repos';

/** Lista de repos guardada (caché, no va en la copia): { at, who, list }. */
export function loadRepoCache(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(REPOS_KEY) || 'null');
    if (raw && Array.isArray(raw.list)) return { at: raw.at || null, who: raw.who || '', list: raw.list };
  } catch { /* nada */ }
  return { at: null, who: '', list: [] };
}

export function saveRepoCache(c, storage = globalThis.localStorage) {
  try { storage.setItem(REPOS_KEY, JSON.stringify(c)); } catch { /* sin espacio */ }
}

/** Lo que guardamos de cada repo de la API. */
export function slimRepo(r) {
  return {
    full: r.full_name, name: r.name, owner: r.owner?.login || r.full_name.split('/')[0], desc: String(r.description || '').slice(0, 200),
    private: !!r.private, fork: !!r.fork, archived: !!r.archived, language: r.language || null, topics: Array.isArray(r.topics) ? r.topics.slice(0, 8) : [],
    stars: r.stargazers_count || 0, issues: r.open_issues_count || 0, pushed: r.pushed_at || null, created: r.created_at || null,
    url: r.html_url, branch: r.default_branch || 'main',
  };
}

/**
 * Todos los repos de la cuenta. Con token: los tuyos, de tus organizaciones y en los que
 * colaboras, privados incluidos (un token «fine-grained» solo ve los que eligiste al crearlo).
 * Sin token: los públicos del usuario. Ordenados por último push.
 */
export async function listRepos({ token = '', user = '', fetchFn, maxPages = 10 } = {}) {
  if (!token && !user) throw new GithubError('Falta tu usuario de GitHub o un token.', 400);
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const path = token
      ? `/user/repos?sort=pushed&per_page=100&page=${page}&affiliation=owner,collaborator,organization_member`
      : `/users/${encodeURIComponent(user)}/repos?sort=pushed&per_page=100&page=${page}`;
    const list = await githubApi(path, { token, fetchFn });
    if (!Array.isArray(list) || !list.length) break;
    out.push(...list.filter((r) => r && r.full_name).map(slimRepo));
    if (list.length < 100) break;
  }
  return out.sort((a, b) => String(b.pushed || '').localeCompare(String(a.pushed || '')));
}

const soft = (p) => p.catch(() => null);

/**
 * Detalle de un repo para su pantalla: lenguajes, PR, releases, issues, milestones,
 * ejecuciones de Actions y commits por semana del último año. Lo que falle queda en null.
 */
export async function fetchRepoDetail(repo, { token = '', fetchFn } = {}) {
  const api = (path) => githubApi(`/repos/${repo}${path}`, { token, fetchFn });
  const [info, languages, pulls, releases, issues, milestones, runs, weeks] = await Promise.all([
    api(''), soft(api('/languages')), soft(api('/pulls?state=all&sort=updated&direction=desc&per_page=30')),
    soft(api('/releases?per_page=20')), soft(api('/issues?state=open&per_page=30')), soft(api('/milestones?state=all&per_page=30')),
    soft(api('/actions/runs?per_page=10')), soft(api('/stats/commit_activity')),
  ]);
  const arr = (x) => (Array.isArray(x) ? x : []);
  return {
    repo: slimRepo(info),
    languages: languages && typeof languages === 'object' && !Array.isArray(languages) ? languages : {},
    pulls: arr(pulls).map((p) => ({ number: p.number, title: String(p.title || ''), state: p.merged_at ? 'merged' : p.state, at: p.merged_at || p.closed_at || p.updated_at || p.created_at, created: p.created_at, url: p.html_url, user: p.user?.login || '', draft: !!p.draft })),
    releases: arr(releases).filter((r) => !r.draft).map(slimRelease),
    issues: arr(issues).filter((i) => !i.pull_request).map((i) => ({ number: i.number, title: String(i.title || ''), at: i.created_at, url: i.html_url, comments: i.comments || 0 })),
    milestones: arr(milestones).map(slimMilestone),
    runs: arr(runs?.workflow_runs).map((r) => ({ id: r.id, name: r.name || r.path || 'Workflow', status: r.status, conclusion: r.conclusion, at: r.run_started_at || r.created_at, url: r.html_url, branch: r.head_branch || '' })),
    // 202 mientras GitHub lo calcula: llega como objeto vacío.
    weeks: Array.isArray(weeks) ? weeks.map((w) => ({ week: w.week, days: Array.isArray(w.days) ? w.days : [], total: w.total || 0 })) : null,
  };
}

function slimRelease(r) {
  return { id: r.id, tag: String(r.tag_name || ''), name: String(r.name || r.tag_name || ''), at: r.published_at || r.created_at, url: r.html_url, pre: !!r.prerelease };
}

function slimMilestone(m) {
  return { number: m.number, title: String(m.title || ''), state: m.state, due: m.due_on || null, closed: m.closed_at || null, open: m.open_issues || 0, done: m.closed_issues || 0, url: m.html_url };
}

/** Releases publicadas y milestones de un repo (para la sincronización periódica). */
export async function fetchReleasesAndMilestones(repo, { token = '', fetchFn, releases = true, milestones = true } = {}) {
  const api = (path) => githubApi(`/repos/${repo}${path}`, { token, fetchFn });
  const [rel, ms] = await Promise.all([
    releases ? soft(api('/releases?per_page=50')) : null,
    milestones ? soft(api('/milestones?state=all&per_page=50')) : null,
  ]);
  return {
    releases: (Array.isArray(rel) ? rel : []).filter((r) => !r.draft).map(slimRelease),
    milestones: (Array.isArray(ms) ? ms : []).map(slimMilestone),
  };
}

/** Un logro por release publicada. */
export function releasesToWins(releases = [], { repo, projectId = null, today = todayKey() }) {
  const name = repo.split('/')[1];
  return releases.filter((r) => r.at && !r.pre).map((r) => {
    const label = r.name && r.name !== r.tag ? `${r.tag} «${r.name}»` : r.tag;
    return { date: toKey(new Date(r.at)), projectId, source: 'github', ref: `github:${repo}@${r.tag}`, url: r.url, text: clip(`Release ${label} publicada en ${name}`, WIN_MAX) };
  }).filter((w) => w.date <= today);
}

/** Milestones → hitos del proyecto (sin duplicar: `ref`). Se cierran y se renombran solos. */
export function mergeMilestones(state, milestones = [], { repo, projectId }) {
  let list = state.milestones || [];
  let changed = false;
  for (const m of milestones) {
    if (!m.title) continue;
    const ref = `github:${repo}:ms:${m.number}`;
    const date = m.due ? toKey(new Date(m.due)) : null;
    const done = m.state === 'closed' ? toKey(new Date(m.closed || Date.now())) : null;
    const old = list.find((x) => x.ref === ref);
    if (old) {
      const upd = { ...old, name: m.title.slice(0, 80), date, done, projectId };
      if (upd.name !== old.name || upd.date !== old.date || upd.done !== old.done || upd.projectId !== old.projectId) {
        list = list.map((x) => (x === old ? upd : x));
        changed = true;
      }
    } else {
      list = [...list, { id: uid(), projectId, name: m.title.slice(0, 80), date, done, ref }];
      changed = true;
    }
  }
  return changed ? { ...state, milestones: list } : state;
}

/** Commits por día de un repo (solo los tuyos si hay `login`), desde `since` o desde el principio. */
export async function fetchCommitDays(repo, { since = null, token = '', login = '', fetchFn, maxPages = 30, today = todayKey() } = {}) {
  const days = {};
  for (let page = 1; page <= maxPages; page++) {
    const q = new URLSearchParams({ per_page: '100', page: String(page) });
    if (since) q.set('since', new Date(`${since}T00:00:00`).toISOString());
    if (login) q.set('author', login);
    const list = await githubApi(`/repos/${repo}/commits?${q}`, { token, fetchFn });
    if (!Array.isArray(list) || !list.length) break;
    for (const c of list) {
      if ((c.parents || []).length > 1) continue;
      const at = c.commit?.author?.date || c.commit?.committer?.date;
      if (!at) continue;
      const d = toKey(new Date(at));
      if (d <= today) days[d] = (days[d] || 0) + 1;
    }
    if (list.length < 100) break;
  }
  return days;
}

/** PR fusionadas de un repo (tuyas si hay `login`), de la más reciente hacia atrás. */
export async function fetchMergedPrs(repo, { since = null, token = '', login = '', fetchFn, maxPages = 5 } = {}) {
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const list = await githubApi(`/repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, { token, fetchFn });
    if (!Array.isArray(list) || !list.length) break;
    for (const p of list) {
      if (!p.merged_at) continue;
      if (since && toKey(new Date(p.merged_at)) < since) continue;
      if (login && p.user?.login?.toLowerCase() !== login.toLowerCase()) continue;
      out.push({ number: p.number, title: String(p.title || '').trim(), at: p.merged_at, url: p.html_url });
    }
    if (list.length < 100) break;
  }
  return out;
}

export const IMPORT_DEFAULTS = { commits: true, prs: true, releases: true, milestones: true };

/**
 * Lleva un repo a un proyecto: lo añade a `repos` y trae lo elegido en `opts`
 * ({ commits, prs, releases, milestones }) desde `since` (YYYY-MM-DD) o desde el principio.
 * Devuelve { state, commits, wins, milestones }.
 */
export async function importRepo(state, repo, projectId, opts = IMPORT_DEFAULTS, { since = null, token = '', login = '', fetchFn, today = todayKey() } = {}) {
  let s = linkRepo(state, projectId, repo, opts);
  const out = { commits: 0, wins: 0, milestones: 0 };
  if (opts.commits) {
    const days = await fetchCommitDays(repo, { since, token, login, fetchFn, today });
    out.commits = Object.values(days).reduce((a, b) => a + b, 0);
    s = recordActivity(s, 'github', { [repo]: days });
  }
  if (opts.prs) {
    const prs = await fetchMergedPrs(repo, { since, token, login, fetchFn });
    const r = mergeWins(s, activityToWins({ prs }, { repo, projectId, today }));
    s = r.state;
    out.wins += r.added;
  }
  if (opts.releases || opts.milestones) {
    const extra = await fetchReleasesAndMilestones(repo, { token, fetchFn, releases: opts.releases, milestones: opts.milestones });
    const r = mergeWins(s, releasesToWins(extra.releases.filter((x) => !since || toKey(new Date(x.at)) >= since), { repo, projectId, today }));
    s = r.state;
    out.wins += r.added;
    const before = (s.milestones || []).length;
    s = mergeMilestones(s, extra.milestones, { repo, projectId });
    out.milestones = (s.milestones || []).length - before;
  }
  return { state: s, ...out };
}

/** Añade un repo a un proyecto (y recuerda qué traer de él en cada sincronización). */
export function linkRepo(state, projectId, repo, opts = null) {
  return {
    ...state,
    projects: (state.projects || []).map((p) => {
      if (p.id !== projectId) return p;
      const repos = reposOf(p);
      const has = repos.some((r) => r.toLowerCase() === repo.toLowerCase());
      const links = { ...(p.links || {}) };
      delete links.repo;
      const gh = opts ? { releases: !!(opts.releases || p.gh?.releases), milestones: !!(opts.milestones || p.gh?.milestones) } : p.gh;
      return { ...p, links, repos: has ? repos : [...repos, repo], ...(gh ? { gh } : {}) };
    }),
  };
}

/** Quita un repo de un proyecto. Lo traído (commits, logros, hitos) se queda. */
export function unlinkRepo(state, projectId, repo) {
  return {
    ...state,
    projects: (state.projects || []).map((p) => {
      if (p.id !== projectId) return p;
      const links = { ...(p.links || {}) };
      delete links.repo;
      return { ...p, links, repos: reposOf(p).filter((r) => r.toLowerCase() !== repo.toLowerCase()) };
    }),
  };
}
