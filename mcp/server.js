#!/usr/bin/env node
// Servidor MCP de Entropía (stdio, sin dependencias).
//
// Deja que agentes externos (Claude Code, Claude Desktop, Cursor…) lean tus proyectos y
// apunten logros e hitos. Trabaja sobre la carpeta puente que Entropía comparte desde
// Ajustes → Agentes externos: lee «estado.json» y escribe los cambios en «bandeja.json»;
// la app los aplica al abrirse.
//
// Uso:  node mcp/server.js --dir "/ruta/a/tu/vault"     (o la variable ENTROPIA_DIR)
// La ruta puede ser la carpeta del vault o su subcarpeta «Entropía».
import { readFileSync, writeFileSync, renameSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { BRIDGE_TOOLS, STATE_FILE, INBOX_FILE, parseInbox, inboxText, readStateFile, runTool } from '../js/bridge.js';
import { todayKey } from '../js/dates.js';

const VERSION = '0.1.0';
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export function bridgeDir(argv = process.argv.slice(2), env = process.env) {
  const i = argv.indexOf('--dir');
  const raw = (i >= 0 ? argv[i + 1] : null) || env.ENTROPIA_DIR || '';
  if (!raw) return null;
  const base = resolve(raw);
  for (const sub of ['Entropía', 'Entropi\u0301a', 'Entropia']) { // NFC, NFD (macOS) y sin tilde
    const p = join(base, sub);
    if (existsSync(p) && statSync(p).isDirectory()) return p;
  }
  return base;
}

/** Archivos de la carpeta puente. Separado para poder probarlo con una carpeta temporal. */
export function fileStore(dir) {
  const read = (name) => { try { return readFileSync(join(dir, name), 'utf8'); } catch { return null; } };
  return {
    readState: () => {
      const text = read(STATE_FILE);
      if (text === null) return { ok: false, error: `No encuentro ${STATE_FILE} en ${dir}. Abre Entropía → Ajustes → Agentes externos y conecta esta carpeta.` };
      return readStateFile(text);
    },
    readInbox: () => parseInbox(read(INBOX_FILE)),
    // Se vuelve a leer justo antes de escribir por si la app vació la bandeja mientras tanto.
    addOp: (op) => {
      const fresh = parseInbox(read(INBOX_FILE));
      const tmp = join(dir, `${INBOX_FILE}.${process.pid}.tmp`);
      writeFileSync(tmp, inboxText({ ...fresh, ops: [...fresh.ops, op] }));
      renameSync(tmp, join(dir, INBOX_FILE));
    },
  };
}

const toolList = (extra = []) => [...BRIDGE_TOOLS, ...extra].map(({ name, title, description, inputSchema, write }) => ({
  name, title, description, inputSchema,
  annotations: { readOnlyHint: !write, destructiveHint: false, idempotentHint: !write, openWorldHint: false },
}));

/**
 * Responde a un mensaje JSON-RPC. Devuelve la respuesta o null si es una notificación.
 * Lo usan el servidor local (archivos) y el remoto (Cloudflare): `store` puede ser asíncrono.
 * `extra` añade herramientas propias del servidor: { tools: [...], run(name, args) }.
 */
export async function handle(msg, store, { today = todayKey, extra = null } = {}) {
  const reply = (result) => ({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(-32600, 'Petición no válida');
  const isNote = msg.id === undefined || msg.id === null;
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'entropia', title: 'Entropía', version: VERSION },
        instructions: 'Entropía guarda los hábitos, proyectos, hitos y logros de una persona. Llama a «resumen» o «listar_proyectos» para conocer los ids. Registra como logro lo que ya se ha conseguido (commits, PRs, versiones), con «ref» para no duplicar. Los cambios se ven en la app la próxima vez que se abra.',
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: toolList(extra?.tools) });
    case 'tools/call': {
      const { name, arguments: args = {} } = msg.params || {};
      if (extra?.tools?.some((t) => t.name === name)) {
        const r = await extra.run(name, args);
        return reply({ content: [{ type: 'text', text: r.error || r.text }], ...(r.error ? { isError: true } : {}) });
      }
      const st = await store.readState();
      if (!st.ok) return reply({ content: [{ type: 'text', text: st.error }], isError: true });
      const inbox = await store.readInbox();
      const r = runTool(name, args, { state: st.state, ops: inbox.ops, today: today(), exportedAt: st.exportedAt });
      if (r.error) return reply({ content: [{ type: 'text', text: r.error }], isError: true });
      if (r.op) await store.addOp(r.op);
      return reply({ content: [{ type: 'text', text: r.text }] });
    }
    default:
      if (isNote) return null; // notifications/initialized, notifications/cancelled…
      return fail(-32601, `Método no encontrado: ${msg.method}`);
  }
}

function main() {
  const dir = bridgeDir();
  if (!dir) {
    process.stderr.write('Falta la carpeta puente: node mcp/server.js --dir "/ruta/al/vault" (o ENTROPIA_DIR).\n');
    process.exit(1);
  }
  const store = fileStore(dir);
  process.stderr.write(`Entropía MCP ${VERSION} · carpeta ${dir}\n`);
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON no válido' } })}\n`);
      return;
    }
    handle(msg, store).catch((err) => ({ jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32603, message: err?.message || 'Error interno' } }))
      .then((out) => { if (out) process.stdout.write(`${JSON.stringify(out)}\n`); });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
