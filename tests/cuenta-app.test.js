import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeStates, firstSyncPlan, readReturn, deviceLabel, markedDays } from '../js/account.js';
import { syncRemote } from '../js/remote.js';
import { emptyState, upsertItem, setLog, setNote, upsertProject } from '../js/store.js';
import { stateFileText } from '../js/bridge.js';
import { handleRequest } from '../server/src/core.js';
import { memoryStore } from './memory-store.js';

const base = () => ({ ...emptyState(), settings: { onboarded: true } });
const habit = (s, id, name) => upsertItem(s, { id, kind: 'habit', name, schedule: [{ from: '2026-12-01', days: [0, 1, 2, 3, 4, 5, 6] }], created: '2026-12-01' });

test('juntar: une por id, suma días y notas, gana este dispositivo', () => {
  let mine = habit(base(), 'a', 'Meditar (aquí)');
  mine = setLog(mine, '2026-12-10', 'a', true);
  mine = setNote(mine, '2026-12-10', 'nota de aquí');
  let theirs = habit(habit(base(), 'a', 'Meditar (cuenta)'), 'b', 'Leer');
  theirs = setLog(theirs, '2026-12-10', 'b', true);
  theirs = setLog(theirs, '2026-12-11', 'b', true);
  theirs = setNote(theirs, '2026-12-11', 'nota de la cuenta');
  theirs = upsertProject(theirs, { id: 'p', name: 'Web', links: {} });
  const m = mergeStates(mine, theirs);
  assert.deepEqual(m.items.map((i) => i.name).sort(), ['Leer', 'Meditar (aquí)']);
  assert.deepEqual(m.logs['2026-12-10'], { a: true, b: true });
  assert.equal(m.notes['2026-12-10'], 'nota de aquí');
  assert.equal(m.notes['2026-12-11'], 'nota de la cuenta');
  assert.equal(m.projects[0].name, 'Web');
  assert.equal(markedDays(m), 2);
});

test('qué hacer al entrar', () => {
  const full = setLog(habit(base(), 'a', 'X'), '2026-12-10', 'a', true);
  assert.equal(firstSyncPlan(full, null, true), 'subir');
  assert.equal(firstSyncPlan(emptyState(), { state: full }, false), 'bajar');
  assert.equal(firstSyncPlan(full, { state: full }, true), 'preguntar');
  assert.equal(firstSyncPlan(full, { state: full }, false), 'bajar', 'sin terminar la bienvenida, lo del dispositivo no cuenta');
  assert.equal(firstSyncPlan(emptyState(), null, false), 'nada');
});

test('vuelta del correo o de Google/GitHub', () => {
  assert.equal(readReturn('https://x.test/entropia/#hoy'), null);
  const r = readReturn('https://x.test/entropia/?acceso=t_abc#hoy');
  assert.equal(r.ticket, 't_abc');
  assert.equal(r.clean, 'https://x.test/entropia/#hoy');
  assert.equal(readReturn('https://x.test/?acceso_error=Cancelado').error, 'Cancelado');
  assert.equal(readReturn('https://x.test/?vinculado=github').linked, 'github');
});

test('nombre del dispositivo', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'), 'Chrome en Windows');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari en iPhone');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'), 'Chrome en Android');
});

test('sincronizar entre dispositivos: baja si aquí no cambió nada, junta si cambiaron los dos', async () => {
  const st = memoryStore();
  const env = { ENTROPIA_TOKEN: 'token-de-prueba-largo-123456' };
  const fetchFn = (url, init) => handleRequest(new Request(url, init), env, st);
  const r0 = { url: 'https://s.test', token: env.ENTROPIA_TOKEN, seen: [], sessions: [], messages: [] };
  // A sube lo suyo.
  const a = setLog(habit(base(), 'a', 'Meditar'), '2026-12-10', 'a', true);
  const ra = await syncRemote(a, r0, { fetchFn, now: new Date('2026-12-18T10:00:00Z') });
  // B ya sincronizó antes (10:00) y no ha cambiado nada: se trae lo de A tal cual.
  const b = base();
  await st.forUser('owner').writeState(stateFileText(setLog(a, '2026-12-11', 'a', true), new Date('2026-12-18T11:00:00Z')));
  const rb = await syncRemote(b, { ...r0, at: '2026-12-18T10:00:00.000Z', baseAt: '2026-12-18T10:00:00.000Z' }, { fetchFn, changedAt: '2026-12-18T09:00:00Z', now: new Date('2026-12-18T12:00:00Z') });
  assert.equal(rb.pulled, 'bajado');
  assert.ok(rb.state.logs['2026-12-11'].a);
  // A cambió algo desde su última vez y el servidor también: se juntan.
  const a2 = setNote(ra.state, '2026-12-12', 'nota de A');
  const ra2 = await syncRemote(a2, ra.remote, { fetchFn, changedAt: '2026-12-18T12:30:00Z', now: new Date('2026-12-18T13:00:00Z') });
  assert.equal(ra2.pulled, 'juntado');
  assert.ok(ra2.state.logs['2026-12-11'].a, 'trae lo del otro dispositivo');
  assert.equal(ra2.state.notes['2026-12-12'], 'nota de A', 'y conserva lo suyo');
  // Nada nuevo en el servidor: no se toca.
  const ra3 = await syncRemote(ra2.state, ra2.remote, { fetchFn, changedAt: '2026-12-18T13:30:00Z', now: new Date('2026-12-18T14:00:00Z') });
  assert.equal(ra3.pulled, null);
});
