import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelConfig, CARDS, cleanGhUser, fetchRecentRepos, repoStats, heatLevel, agentStats, isActive, shortTokens, shortMinutes, fetchNews, mergeNews, NEWS_DEFAULT } from '../js/panel.js';
import { toKey, addDays } from '../js/dates.js';

const json = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

test('panelConfig: orden completo, sin repetidos ni desconocidos', () => {
  const c = panelConfig({ panel: { order: ['noticias', 'xx', 'noticias', 'github'], hidden: ['finanzas', 'nada'] } });
  assert.deepEqual(c.order, ['noticias', 'github', ...CARDS.filter((x) => !['noticias', 'github'].includes(x))]);
  assert.deepEqual(c.hidden, ['finanzas']);
  assert.deepEqual(c.news, NEWS_DEFAULT);
  const d = panelConfig({});
  assert.deepEqual(d.order, CARDS);
  const n = panelConfig({ panel: { news: { topics: [' Rust ', 'rust', '', 'Go'], sources: { hn: false }, count: 99 } } }).news;
  assert.deepEqual(n.topics, ['Rust', 'rust', 'Go']);
  assert.equal(n.sources.hn, false);
  assert.equal(n.sources.devto, true);
  assert.equal(n.count, 8);
});

test('cleanGhUser acepta @usuario y enlaces, rechaza basura', () => {
  assert.equal(cleanGhUser('@Carl0xFabCol'), 'Carl0xFabCol');
  assert.equal(cleanGhUser('https://github.com/octo-cat/repo'), 'octo-cat');
  assert.equal(cleanGhUser('no vale'), '');
  assert.equal(cleanGhUser('-malo'), '');
});

test('fetchRecentRepos: con token usa /user/repos, filtra antiguos y cuenta commits por día', async () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push({ url, auth: opts.headers.Authorization });
    if (url.includes('/user/repos')) return json([
      { full_name: 'a/uno', name: 'uno', private: true, language: 'JavaScript', html_url: 'https://github.com/a/uno', pushed_at: '2026-12-18T10:00:00Z' },
      { full_name: 'a/viejo', name: 'viejo', pushed_at: '2025-01-01T00:00:00Z' },
      { full_name: 'a/arch', name: 'arch', archived: true, pushed_at: '2026-12-17T00:00:00Z' },
    ]);
    if (url.includes('/repos/a/uno/commits')) return json([
      { parents: [{}], commit: { author: { date: '2026-12-18T09:00:00Z' } } },
      { parents: [{}], commit: { author: { date: '2026-12-18T08:00:00Z' } } },
      { parents: [{}, {}], commit: { author: { date: '2026-12-18T07:00:00Z' } } },
      { parents: [{}], commit: { author: { date: '2026-12-10T08:00:00Z' } } },
    ]);
    return json([], 404);
  };
  const repos = await fetchRecentRepos({ token: 't', login: 'a', fetchFn, now });
  assert.equal(repos.length, 1);
  assert.equal(repos[0].full, 'a/uno');
  assert.equal(repos[0].private, true);
  const d18 = toKey(new Date('2026-12-18T09:00:00Z'));
  assert.equal(repos[0].days[d18], 2);
  assert.ok(calls[1].url.includes('author=a'));
  assert.equal(calls[0].auth, 'Bearer t');
});

test('fetchRecentRepos: sin token pide el usuario', async () => {
  await assert.rejects(() => fetchRecentRepos({ fetchFn: async () => json([]) }), /usuario/);
  let url = '';
  await fetchRecentRepos({ user: 'octo', fetchFn: async (u) => { url = u; return json([]); } });
  assert.match(url, /\/users\/octo\/repos/);
});

test('repoStats ordena por commits de la semana y suma el mapa', () => {
  const today = '2026-12-18';
  const s = repoStats([
    { name: 'poco', pushedAt: '2026-12-18T10:00:00Z', days: { '2026-12-18': 1, '2026-11-01': 5 } },
    { name: 'mucho', pushedAt: '2026-12-17T10:00:00Z', days: { '2026-12-17': 4, '2026-12-12': 3 } },
  ], today);
  assert.deepEqual(s.repos.map((r) => r.name), ['mucho', 'poco']);
  assert.equal(s.week, 8);
  assert.equal(s.active, 2);
  assert.equal(s.total, 13);
  assert.equal(s.heat['2026-12-18'], 1);
  assert.equal(s.repos[0].spark.length, 14);
  assert.equal(s.repos[0].spark[12], 4);
  assert.deepEqual([0, 1, 2, 4, 9].map(heatLevel), [0, 1, 2, 3, 4]);
});

test('agentStats: hoy, tokens, minutos, por agente y sesión activa', () => {
  const now = new Date('2026-12-18T12:00:00');
  const today = toKey(now);
  const iso = (h, m = 0, d = 0) => new Date(2026, 11, 18 + d, h, m).toISOString();
  const sessions = [
    { id: '1', tool: 'claude-code', projectId: 'p', started: iso(10), updated: iso(11, 50), ended: null, tokensIn: 1000, tokensOut: 500 },
    { id: '2', tool: 'codex', projectId: null, started: iso(8), updated: iso(8, 30), ended: iso(8, 30), tokensIn: 200, tokensOut: 100 },
    { id: '3', tool: 'codex', started: iso(8, 0, -3), updated: iso(9, 0, -3), ended: iso(9, 0, -3), tokensIn: 50, tokensOut: 50 },
  ];
  const a = agentStats(sessions, { today, now });
  assert.equal(a.count, 2);
  assert.equal(a.tokens, 1800);
  assert.equal(a.minutes, 110 + 30);
  assert.deepEqual(a.byTool, { 'claude-code': 1500, codex: 300 });
  assert.equal(a.active.id, '1');
  assert.equal(agentStats(sessions, { today, now, days: 7 }).count, 3);
  assert.equal(isActive({ ended: null, updated: iso(11) }, now), false);
});

test('formatos cortos', () => {
  assert.equal(shortTokens(950), '950');
  assert.equal(shortTokens(412300), '412k');
  assert.equal(shortTokens(1250000), '1,3 M');
  assert.equal(shortTokens(2000000), '2 M');
  assert.equal(shortMinutes(40), '40 min');
  assert.equal(shortMinutes(185), '3 h 05');
});

test('fetchNews junta Hacker News y DEV, quita repetidos y aguanta una fuente caída', async () => {
  const fetchFn = async (url) => {
    if (url.startsWith('https://hn.algolia.com')) return json({ hits: [
      { objectID: '1', title: 'Uno', url: 'https://ej.com/a', points: 300, created_at: '2026-12-18T08:00:00Z' },
      { objectID: '2', title: 'Ask HN', url: null, points: 50, created_at: '2026-12-18T08:00:00Z' },
      { objectID: '3', title: 'Malo', url: 'javascript:alert(1)', points: 10 },
    ] });
    return json(null, 500);
  };
  const cfg = { topics: ['AI'], sources: { hn: true, devto: true }, count: 8 };
  const items = await fetchNews(cfg, { fetchFn });
  assert.deepEqual(items.map((i) => i.title), ['Uno', 'Ask HN', 'Malo']);
  assert.equal(items[1].url, 'https://news.ycombinator.com/item?id=2');
  assert.equal(items[2].url, 'https://news.ycombinator.com/item?id=3');
  await assert.rejects(() => fetchNews(cfg, { fetchFn: async () => json(null, 500) }), /noticias/);
  const m = mergeNews([{ title: 'a', url: 'https://x.com/1/', score: 1 }, { title: 'b', url: 'https://x.com/1?ref=y', score: 5 }], 8);
  assert.deepEqual(m.map((x) => x.title), ['b']);
});
