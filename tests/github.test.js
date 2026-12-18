import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, upsertProject } from '../js/store.js';
import { parseRepo, githubProjects, sinceDay, activityToWins, mergeWins, syncGithub } from '../js/github.js';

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
  assert.equal(r.gh.synced.p1, now.toISOString());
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
