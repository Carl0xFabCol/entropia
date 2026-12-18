import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, upsertProject, upsertItem, recordActivity, normalize, removeItem } from '../js/store.js';
import { dayStats, sourceValue, autoValue } from '../js/logic.js';
import { withSessions, leveler, seriesStats, series, laneValue, unlinkedRepos } from '../js/activity.js';
import { scanYears, fetchYear, importHistory } from '../js/github.js';

const today = '2026-12-18';

function base() {
  let s = upsertProject(emptyState(), { id: 'p1', name: 'Entropía', links: { repo: 'https://github.com/A/b' } });
  s = upsertProject(s, { id: 'p2', name: 'Otro', links: {} });
  return s;
}

test('recordActivity: max no borra historia y set sustituye', () => {
  let s = recordActivity(base(), 'github', { 'A/b': { '2026-12-17': 3 } });
  s = recordActivity(s, 'github', { 'A/b': { '2026-12-17': 1, '2026-12-18': 2 } });
  assert.deepEqual(s.activity.github['A/b'], { '2026-12-17': 3, '2026-12-18': 2 });
  s = recordActivity(s, 'github', { 'A/b': { '2026-12-17': 1 } }, 'set');
  assert.equal(s.activity.github['A/b']['2026-12-17'], 1);
  assert.equal(recordActivity(s, 'github', { 'A/b': { '2026-12-17': 1 } }, 'set'), s, 'sin cambios devuelve el mismo estado');
});

test('normalize conserva el registro y limpia lo que no encaja', () => {
  const s = normalize({ activity: { github: { 'a/b': { '2026-12-01': 2, malo: 3, '2026-12-02': -1 } }, roto: 5 } });
  assert.deepEqual(s.activity, { github: { 'a/b': { '2026-12-01': 2 } } });
});

test('sourceValue: GitHub por repositorio del proyecto (sin distinguir mayúsculas) y sesiones por proyecto', () => {
  let s = recordActivity(base(), 'github', { 'a/B': { [today]: 4 }, 'x/y': { [today]: 2 } });
  s = withSessions(s, [
    { tool: 'claude-code', projectId: 'p1', started: `${today}T09:00:00`, updated: `${today}T10:00:00` },
    { tool: 'claude-code', projectId: null, started: `${today}T11:00:00`, updated: `${today}T11:30:00` },
    { tool: 'codex', projectId: 'p1', started: `${today}T12:00:00`, updated: `${today}T12:10:00` },
  ]);
  assert.equal(sourceValue(s, 'github', today, 'p1'), 4);
  assert.equal(sourceValue(s, 'github', today), 6);
  assert.equal(sourceValue(s, 'claude-code', today, 'p1'), 1);
  assert.equal(sourceValue(s, 'claude-code', today), 2);
  assert.equal(sourceValue(s, 'codex', today, 'p2'), 0);
  // Volver a pasar las mismas sesiones no las cuenta dos veces.
  assert.equal(withSessions(s, [{ tool: 'codex', projectId: 'p1', started: `${today}T12:00:00` }]), s);
});

test('una tarea automática se cumple sola y sube el color del día', () => {
  let s = upsertItem(base(), { id: 't1', name: 'Al menos un commit', kind: 'habit', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-12-01', projectId: 'p1', auto: 'github', pauses: [] });
  s = upsertItem(s, { id: 't2', name: 'Leer', kind: 'habit', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-12-01', pauses: [] });
  assert.equal(dayStats(s, today, today).pct, 0);
  s = recordActivity(s, 'github', { 'A/b': { [today]: 3 } });
  const st = dayStats(s, today, today);
  assert.equal(st.pct, 0.5);
  assert.equal(st.log.t1, 3);
  assert.equal(autoValue(s, s.items[0], today), 3);
  assert.equal(laneValue(s, 'tareas', today, today), 1);
  assert.equal(laneValue(s, 'todo', today, today), 4);
  // Borrarla con días pasados la archiva en vez de quitar su historia.
  const r = removeItem(s, 't1', today);
  assert.equal(r.items.find((i) => i.id === 't1').archived, true);
});

test('leveler reparte en cuartiles y seriesStats cuenta racha', () => {
  const lv = leveler([0, 1, 2, 3, 4, 10, 20, 30]);
  assert.deepEqual([0, 1, 3, 10, 30].map(lv), [0, 1, 2, 3, 4]);
  assert.deepEqual(seriesStats([{ v: 1 }, { v: 2 }, { v: 0 }, { v: 5 }]), { total: 8, active: 3, streak: 2 });
});

test('series y repos sin enlazar', () => {
  const s = recordActivity(base(), 'github', { 'A/b': { '2026-12-17': 1 }, 'c/d': { '2026-12-16': 5 } });
  assert.deepEqual(series(s, 'github', '2026-12-16', '2026-12-18', today).map((x) => x.v), [5, 1, 0]);
  assert.deepEqual(unlinkedRepos(s, new Set(['a/b'])), [{ repo: 'c/d', commits: 5 }]);
});

function gql(handler) {
  const calls = [];
  const fetchFn = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body);
    return { ok: true, status: 200, json: async () => ({ data: handler(body) }) };
  };
  return { calls, fetchFn };
}

test('scanYears: años con actividad y commits de cada uno', async () => {
  const { fetchFn } = gql((b) => (b.query.includes('contributionYears')
    ? { viewer: { login: 'yo', contributionsCollection: { contributionYears: [2024, 2026, 2025] } } }
    : { viewer: { y2026: { totalCommitContributions: 900, restrictedContributionsCount: 3 }, y2025: { totalCommitContributions: 400, restrictedContributionsCount: 0 }, y2024: { totalCommitContributions: 12, restrictedContributionsCount: 0 } } }));
  const r = await scanYears({ token: 't', fetchFn });
  assert.equal(r.login, 'yo');
  assert.deepEqual(r.years.map((y) => [y.year, y.commits]), [[2026, 900], [2025, 400], [2024, 12]]);
});

test('scanYears sin token avisa', async () => {
  await assert.rejects(() => scanYears({ token: '' }), /token/);
});

test('fetchYear pide más páginas solo cuando hacen falta e importHistory lo guarda', async () => {
  const page = (after) => ({
    viewer: { contributionsCollection: { commitContributionsByRepository: [
      { repository: { nameWithOwner: 'A/b' }, contributions: after
        ? { pageInfo: { hasNextPage: false }, nodes: [{ occurredAt: '2025-03-02T08:00:00Z', commitCount: 2 }] }
        : { pageInfo: { hasNextPage: true, endCursor: 'c1' }, nodes: [{ occurredAt: '2025-03-01T08:00:00Z', commitCount: 5 }] } },
      { repository: { nameWithOwner: 'c/d' }, contributions: { pageInfo: { hasNextPage: false }, nodes: after ? [] : [{ occurredAt: '2025-03-01T08:00:00Z', commitCount: 1 }] } },
    ] } },
  });
  const { calls, fetchFn } = gql((b) => page(b.variables.after));
  const data = await fetchYear(2025, { token: 't', fetchFn });
  assert.deepEqual(data, { 'A/b': { '2025-03-01': 5, '2025-03-02': 2 }, 'c/d': { '2025-03-01': 1 } });
  assert.equal(calls.length, 2);
  const seen = [];
  const r = await importHistory(base(), [2025], { token: 't', fetchFn, onYear: (y) => seen.push(y) });
  assert.deepEqual(seen, [2025]);
  assert.deepEqual(r.repos, { 'A/b': 7, 'c/d': 1 });
  assert.equal(r.days, 2);
  assert.equal(r.state.activity.github['A/b']['2025-03-01'], 5);
});
