import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, upsertProject } from '../js/store.js';
import { parseRepo, githubProjects, sinceDay, activityToWins, mergeWins, syncGithub, reposOf, cleanRepo, projectsWithRepo, listRepos, linkRepo, unlinkRepo, importRepo, releasesToWins, mergeMilestones, fetchRepoDetail } from '../js/github.js';
import { projectRepos } from '../js/logic.js';

const today = '2026-12-18';

test('parseRepo entiende los enlaces habituales', () => {
  assert.equal(parseRepo('https://github.com/Carl0xFabCol/entropia'), 'Carl0xFabCol/entropia');
  assert.equal(parseRepo('github.com/a/b.git'), 'a/b');
  assert.equal(parseRepo('https://github.com/a/b/pull/3'), 'a/b');
  assert.equal(parseRepo('https://gitlab.com/a/b'), null);
  assert.equal(parseRepo(''), null);
});

test('sinceDay: 7 días la primera vez, el día de la última después, 30 como mucho', () => {
  assert.equal(sinceDay(null, today), '2026-12-12');
  assert.equal(sinceDay(new Date(2026, 11, 17, 10).toISOString(), today), '2026-12-17');
  assert.equal(sinceDay(new Date(2026, 0, 1).toISOString(), today), '2026-11-18');
});

const local = (d, h) => new Date(2026, 11, d, h).toISOString();

test('activityToWins: un logro por día con commits y uno por PR', () => {
  const wins = activityToWins({
    commits: [{ sha: '1', message: 'Arranca MCP', at: local(17, 10) }, { sha: '2', message: 'Tests', at: local(17, 12) }, { sha: '3', message: 'Fix', at: local(18, 9), url: 'https://github.com/a/b/commit/3' }],
    prs: [{ number: 16, title: 'Servidor MCP', at: local(18, 11), url: 'https://github.com/a/b/pull/16' }],
  }, { repo: 'a/b', projectId: 'p1', today });
  assert.equal(wins.length, 3);
  assert.equal(wins[0].text, '2 commits en b: «Tests»');
  assert.equal(wins[0].ref, 'github:a/b:commits:2026-12-17');
  assert.equal(wins[1].url, 'https://github.com/a/b/commit/3');
  assert.equal(wins.find((w) => w.ref === 'github:a/b#16').text, 'PR #16 fusionado en b: Servidor MCP');
});

test('mergeWins no duplica al sincronizar otra vez', () => {
  const w = [{ date: today, text: '1 commit en b', projectId: 'p1', source: 'github', ref: 'x' }];
  const a = mergeWins(emptyState(), w);
  assert.equal(a.added, 1);
  const b = mergeWins(a.state, [{ ...w[0], text: '2 commits en b' }]);
  assert.deepEqual([b.added, b.updated, b.state.wins.length], [0, 1, 1]);
});

test('syncGithub usa la API con token y guarda cuándo sincronizó', async () => {
  let s = upsertProject(emptyState(), { id: 'p1', name: 'Entropía', links: { repo: 'https://github.com/a/b' } });
  s = upsertProject(s, { id: 'p2', name: 'Sin repo', links: {} });
  assert.equal(githubProjects(s).length, 1);
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push([url, opts.headers.Authorization]);
    const body = url.endsWith('/user') ? { login: 'yo' }
      : url.includes('/commits?') ? [{ sha: '1', parents: [{}], html_url: 'https://github.com/a/b/commit/1', commit: { message: 'Hola\n\ncuerpo', author: { date: local(18, 9) } } },
        { sha: '2', parents: [{}, {}], commit: { message: 'Merge', author: { date: local(18, 10) } } }]
        : [{ number: 1, title: 'X', merged_at: local(18, 11), user: { login: 'otro' } }];
    return { ok: true, status: 200, json: async () => body };
  };
  const now = new Date(2026, 11, 18, 12);
  const r = await syncGithub(s, { token: 't', login: '', synced: {} }, { today, now, fetchFn });
  assert.deepEqual(r.errors, []);
  assert.equal(r.gh.login, 'yo');
  assert.equal(r.added, 0, 'los commits van al registro, no a logros; sin PR de otros');
  assert.deepEqual(r.state.activity.github, { 'a/b': { [today]: 1 } }, 'sin contar el merge');
  assert.equal(r.gh.synced['p1:a/b'], now.toISOString());
  assert.ok(calls.some(([u]) => u.includes('author=yo')));
  assert.ok(calls.every(([, a]) => a === 'Bearer t'));
});

test('syncGithub informa del error sin romper', async () => {
  const s = upsertProject(emptyState(), { id: 'p1', name: 'E', links: { repo: 'https://github.com/a/b' } });
  const r = await syncGithub(s, { token: '', login: '', synced: {} }, { today, fetchFn: async () => ({ ok: false, status: 404 }) });
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0].error, /No encuentro/);
  assert.equal(r.state, s);
});

// ——— Varios repos por proyecto y pestaña Repositorios ———

const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });

test('reposOf junta repos y el enlace antiguo sin repetir', () => {
  assert.equal(cleanRepo('a/b'), 'a/b');
  assert.equal(cleanRepo('https://github.com/a/b'), 'a/b');
  assert.equal(cleanRepo('hola'), null);
  assert.deepEqual(reposOf({ repos: ['a/b', 'A/B', 'a/c'], links: { repo: 'https://github.com/a/d' } }), ['a/b', 'a/c', 'a/d']);
  let s = upsertProject(emptyState(), { id: 'p1', name: 'E', repos: ['a/b', 'a/c'] });
  assert.equal(githubProjects(s).length, 2);
  assert.deepEqual([...projectRepos(s, 'p1')], ['a/b', 'a/c']);
  assert.equal(projectsWithRepo(s, 'A/C')[0].id, 'p1');
});

test('linkRepo y unlinkRepo pasan el enlace antiguo a la lista', () => {
  let s = upsertProject(emptyState(), { id: 'p1', name: 'E', links: { repo: 'https://github.com/a/b', obsidian: 'obsidian://x' } });
  s = linkRepo(s, 'p1', 'a/c', { releases: true, milestones: false });
  const p = s.projects[0];
  assert.deepEqual(p.repos, ['a/b', 'a/c']);
  assert.equal(p.links.repo, undefined);
  assert.equal(p.links.obsidian, 'obsidian://x');
  assert.deepEqual(p.gh, { releases: true, milestones: false });
  assert.deepEqual(linkRepo(s, 'p1', 'A/C').projects[0].repos, ['a/b', 'a/c'], 'sin duplicar');
  assert.deepEqual(unlinkRepo(s, 'p1', 'a/b').projects[0].repos, ['a/c']);
});

test('listRepos pagina con token y usa el usuario sin él', async () => {
  const urls = [];
  const repo = (i) => ({ full_name: `yo/r${i}`, name: `r${i}`, owner: { login: 'yo' }, private: i % 2 === 0, pushed_at: `2026-12-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00Z`, html_url: `https://github.com/yo/r${i}` });
  const fetchFn = async (url) => {
    urls.push(url);
    const page = Number(new URL(url).searchParams.get('page'));
    return json(page === 1 ? Array.from({ length: 100 }, (_, i) => repo(i)) : [repo(100)]);
  };
  const list = await listRepos({ token: 't', fetchFn });
  assert.equal(list.length, 101);
  assert.equal(urls.length, 2);
  assert.ok(urls[0].includes('/user/repos?') && urls[0].includes('affiliation='));
  assert.ok(list[0].pushed >= list[1].pushed);
  urls.length = 0;
  await listRepos({ user: 'yo', fetchFn: async (u) => { urls.push(u); return json([]); } });
  assert.ok(urls[0].includes('/users/yo/repos'));
  await assert.rejects(listRepos({}), /usuario/);
});

test('releasesToWins y mergeMilestones no duplican', () => {
  const wins = releasesToWins([{ tag: 'v1.0', name: 'Primera', at: local(17, 10), url: 'https://github.com/a/b/releases/v1.0' }, { tag: 'v1.1-rc', at: local(18, 1), pre: true }], { repo: 'a/b', projectId: 'p1', today });
  assert.equal(wins.length, 1);
  assert.equal(wins[0].text, 'Release v1.0 «Primera» publicada en b');
  let s = upsertProject(emptyState(), { id: 'p1', name: 'E' });
  const ms = [{ number: 3, title: 'Beta', state: 'open', due: '2027-01-15T08:00:00Z' }];
  s = mergeMilestones(s, ms, { repo: 'a/b', projectId: 'p1' });
  assert.equal(s.milestones.length, 1);
  assert.equal(s.milestones[0].date, '2027-01-15');
  assert.equal(mergeMilestones(s, ms, { repo: 'a/b', projectId: 'p1' }), s, 'sin cambios');
  s = mergeMilestones(s, [{ ...ms[0], state: 'closed', closed: local(18, 9) }], { repo: 'a/b', projectId: 'p1' });
  assert.equal(s.milestones.length, 1);
  assert.equal(s.milestones[0].done, today);
});

test('importRepo enlaza y trae commits, PR, releases e hitos', async () => {
  let s = upsertProject(emptyState(), { id: 'p1', name: 'portfolio' });
  const fetchFn = async (url) => {
    if (url.includes('/commits?')) return json([{ parents: [{}], commit: { author: { date: local(17, 10) } } }, { parents: [{}], commit: { author: { date: local(17, 11) } } }]);
    if (url.includes('/pulls?')) return json([{ number: 4, title: 'Blog', merged_at: local(16, 9), user: { login: 'yo' }, html_url: 'https://github.com/a/b/pull/4' }, { number: 5, title: 'Nada', merged_at: null }]);
    if (url.includes('/releases?')) return json([{ tag_name: 'v1.0', published_at: local(18, 9), html_url: 'https://github.com/a/b/releases/v1.0' }]);
    if (url.includes('/milestones?')) return json([{ number: 1, title: 'Lanzar', state: 'open', due_on: null }]);
    return json([]);
  };
  const r = await importRepo(s, 'a/b', 'p1', { commits: true, prs: true, releases: true, milestones: true }, { token: 't', login: 'yo', fetchFn, today });
  assert.equal(r.commits, 2);
  assert.equal(r.wins, 2);
  assert.equal(r.milestones, 1);
  assert.deepEqual(r.state.projects[0].repos, ['a/b']);
  assert.deepEqual(r.state.activity.github['a/b'], { '2026-12-17': 2 });
  assert.equal(r.state.wins.filter((w) => w.projectId === 'p1').length, 2);
});

test('fetchRepoDetail aguanta lo que falle', async () => {
  const fetchFn = async (url) => {
    if (url.endsWith('/repos/a/b')) return json({ full_name: 'a/b', name: 'b', owner: { login: 'a' }, html_url: 'https://github.com/a/b' });
    if (url.includes('/actions/')) return json({}, 404);
    if (url.includes('/stats/')) return json({}, 202);
    if (url.includes('/issues?')) return json([{ number: 1, title: 'Issue' }, { number: 2, title: 'PR', pull_request: {} }]);
    return json([]);
  };
  const d = await fetchRepoDetail('a/b', { fetchFn });
  assert.equal(d.repo.full, 'a/b');
  assert.equal(d.issues.length, 1);
  assert.deepEqual(d.runs, []);
  assert.equal(d.weeks, null);
});

test('botón «Conectar con GitHub»: guardar, caducar, volver y quitar', async () => {
  const { connectedGithub, disconnectedGithub, needsRefresh, readGithubReturn, installUrl } = await import('../js/github.js');
  const now = Date.parse('2026-12-18T12:00:00Z');
  const gh = connectedGithub({ token: 'viejo', synced: { p: 'x' } }, { token: 'ghu', refresh: 'ghr', expires: '2026-12-18T12:03:00Z', login: 'carl' });
  assert.equal(gh.via, 'app');
  assert.deepEqual(gh.synced, { p: 'x' });
  assert.equal(needsRefresh(gh, now), true, 'caduca en menos de 5 minutos');
  assert.equal(needsRefresh({ ...gh, expires: '2026-12-18T20:00:00Z' }, now), false);
  assert.equal(needsRefresh({ token: 'ghp', via: '' }, now), false, 'un token a mano no se renueva');
  const off = disconnectedGithub(gh);
  assert.equal(off.token, '');
  assert.equal(off.via, '');
  assert.deepEqual(off.synced, { p: 'x' });
  const r = readGithubReturn('https://a.test/entropia/?github=t_1#ajustes');
  assert.equal(r.ticket, 't_1');
  assert.equal(r.clean, 'https://a.test/entropia/#ajustes');
  assert.equal(readGithubReturn('https://a.test/entropia/?installation_id=5&setup_action=install').installed, true);
  assert.equal(readGithubReturn('https://a.test/entropia/'), null);
  assert.equal(installUrl('entropia-app'), 'https://github.com/apps/entropia-app/installations/new');
});
