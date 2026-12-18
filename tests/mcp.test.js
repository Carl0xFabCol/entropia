import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { emptyState, upsertProject, upsertMilestone, addWin } from '../js/store.js';
import { prepareOp, applyOp, applyOps, parseInbox, runTool, stateFileText, readStateFile, viewState, INBOX_APP } from '../js/bridge.js';
import { handle, fileStore, bridgeDir } from '../mcp/server.js';

const today = '2026-12-18';
function base() {
  let s = { ...emptyState(), goals: [{ id: 'g1', name: 'Ingresos', color: 'ambar' }], settings: { onboarded: true } };
  s = upsertProject(s, { id: 'p1', name: 'Entropía', goalId: 'g1', links: { repo: 'https://github.com/a/entropia' }, created: '2026-11-01' });
  s = upsertMilestone(s, { id: 'm1', projectId: 'p1', name: 'Publicar v1', date: '2026-12-31', done: null });
  return s;
}

test('addWin con ref no duplica: actualiza el logro', () => {
  let s = addWin(base(), { date: today, text: '1 commit', projectId: 'p1', source: 'github', ref: 'r1' });
  s = addWin(s, { date: today, text: '2 commits', projectId: 'p1', source: 'github', ref: 'r1' });
  assert.equal(s.wins.length, 1);
  assert.equal(s.wins[0].text, '2 commits');
  assert.equal(addWin(s, { date: today, text: '2 commits', projectId: 'p1', ref: 'r1' }), s);
});

test('prepareOp valida y deja fechas e ids resueltos', () => {
  const s = base();
  assert.match(prepareOp(s, 'registrar_logro', {}, today).error, /texto/);
  assert.match(prepareOp(s, 'registrar_logro', { texto: 'x', fecha: '2026-12-19' }, today).error, /futura/);
  assert.match(prepareOp(s, 'registrar_logro', { texto: 'x', fecha: '2026-10-01' }, today).error, /30 días/);
  assert.match(prepareOp(s, 'registrar_logro', { texto: 'x', proyecto: 'nada' }, today).error, /Entropía \(p1\)/);
  const ok = prepareOp(s, 'registrar_logro', { texto: 'Versión 0.12', proyecto: 'entrop', enlace: 'javascript:alert(1)' }, today).op;
  assert.deepEqual([ok.args.fecha, ok.args.proyecto, ok.args.enlace, ok.args.fuente], [today, 'p1', null, 'mcp']);
  const h = prepareOp(s, 'crear_hito', { proyecto: 'Entropía', nombre: 'MCP' }, today).op;
  assert.ok(h.args.id);
  assert.match(prepareOp(s, 'actualizar_hito', { id: 'm1' }, today).error, /nada/);
  assert.equal(prepareOp(s, 'actualizar_hito', { id: 'm1', estado: 'conseguido' }, today).op.args.dia, today);
});

test('applyOps aplica en orden, no repite lo ya visto y separa los fallos', () => {
  const s = base();
  const hito = prepareOp(s, 'crear_hito', { proyecto: 'p1', nombre: 'MCP' }, today).op;
  const view = viewState(s, [hito]);
  const cerrar = prepareOp(view, 'actualizar_hito', { id: hito.args.id, estado: 'conseguido' }, today).op;
  const logro = prepareOp(s, 'registrar_logro', { texto: 'Hecho', proyecto: 'p1' }, today).op;
  const roto = { ...logro, id: 'x', args: { ...logro.args, proyecto: 'borrado' } };
  const r = applyOps(s, [hito, cerrar, logro, roto]);
  assert.equal(r.applied.length, 3);
  assert.equal(r.failed.length, 1);
  assert.equal(r.state.milestones.find((m) => m.id === hito.args.id).done, today);
  assert.equal(r.state.wins[0].source, 'mcp');
  const again = applyOps(r.state, [logro], new Set([logro.id]));
  assert.equal(again.state.wins.length, 1);
  assert.equal(applyOp(r.state, hito).state, r.state, 'crear el mismo hito dos veces no hace nada');
});

test('bandeja y foto: se leen sin fallar', () => {
  assert.deepEqual(parseInbox('basura').ops, []);
  assert.deepEqual(parseInbox(JSON.stringify({ app: INBOX_APP, ops: [{ id: 'a', tool: 'borrar_todo', args: {} }] })).ops, []);
  const r = readStateFile(stateFileText(base()));
  assert.equal(r.ok, true);
  assert.equal(r.state.projects[0].name, 'Entropía');
  assert.equal(readStateFile('{}').ok, false);
});

test('runTool: lecturas incluyen lo pendiente', () => {
  const s = base();
  const w = runTool('registrar_logro', { texto: 'Servidor MCP', proyecto: 'p1' }, { state: s, today });
  assert.ok(w.op);
  const list = JSON.parse(runTool('listar_proyectos', {}, { state: s, ops: [w.op], today }).text.split('\n\n(')[0]);
  assert.equal(list[0].logros_recientes[0].texto, 'Servidor MCP');
  assert.equal(list[0].hitos[0].nombre, 'Publicar v1');
  assert.match(runTool('resumen', {}, { state: s, today }).text, /Entropía/);
  assert.match(runTool('pendientes', {}, { state: s, ops: [w.op], today }).text, /Servidor MCP/);
  assert.ok(runTool('nada', {}, { state: s, today }).error);
});

function tempBridge() {
  const vault = mkdtempSync(join(tmpdir(), 'entropia-'));
  const dir = join(vault, 'Entropía');
  mkdirSync(dir);
  writeFileSync(join(dir, 'estado.json'), stateFileText(base()));
  return { vault, dir };
}

test('servidor: initialize, tools/list y tools/call escriben en la bandeja', async () => {
  const { vault, dir } = tempBridge();
  assert.equal(bridgeDir(['--dir', vault], {}), dir);
  const store = fileStore(dir);
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, store);
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, store), null);
  const tools = (await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, store)).result.tools;
  assert.ok(tools.find((t) => t.name === 'registrar_logro' && !t.annotations.readOnlyHint));
  assert.ok(tools.find((t) => t.name === 'resumen' && t.annotations.readOnlyHint));
  const call = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'registrar_logro', arguments: { texto: 'PR #16', proyecto: 'Entropía' } } }, store, { today: () => today });
  assert.equal(call.result.isError, undefined);
  const inbox = JSON.parse(readFileSync(join(dir, 'bandeja.json'), 'utf8'));
  assert.equal(inbox.ops.length, 1);
  const bad = await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'crear_hito', arguments: {} } }, store);
  assert.equal(bad.result.isError, true);
  assert.equal((await handle({ jsonrpc: '2.0', id: 5, method: 'otra/cosa' }, store)).error.code, -32601);
});

test('servidor: sin estado.json lo explica', async () => {
  const vault = mkdtempSync(join(tmpdir(), 'entropia-'));
  const r = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'resumen' } }, fileStore(vault));
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /Agentes externos/);
});

test('servidor por stdio de principio a fin', async () => {
  const { vault } = tempBridge();
  const child = spawn(process.execPath, ['mcp/server.js', '--dir', vault], { stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = [];
  let buf = '';
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { lines.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'listar_proyectos', arguments: {} } });
  for (let i = 0; i < 50 && lines.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
  child.kill();
  assert.equal(lines.length, 2);
  assert.equal(lines[0].result.serverInfo.name, 'entropia');
  assert.match(lines[1].result.content[0].text, /Publicar v1/);
});
