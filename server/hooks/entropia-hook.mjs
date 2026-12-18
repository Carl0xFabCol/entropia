#!/usr/bin/env node
// Hook de Entropía para Claude Code y Codex (sin dependencias).
//
// Avisa al servidor de Entropía de cada sesión (proyecto, rama, turnos, tokens, última
// respuesta) y, al empezar una sesión o al escribir un mensaje en Claude Code, le pasa a
// Claude los mensajes que hayas dejado desde la app para ese proyecto.
//
// Configuración: variables ENTROPIA_URL y ENTROPIA_TOKEN, o el archivo
// ~/.entropia/servidor.json con { "url": "https://…", "token": "…" }.
// Nunca hace fallar al agente: si algo va mal, termina sin decir nada.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TIMEOUT = 4000;

export function config(env = process.env) {
  let file = {};
  try { file = JSON.parse(readFileSync(join(homedir(), '.entropia', 'servidor.json'), 'utf8')); } catch { /* sin archivo */ }
  const url = String(env.ENTROPIA_URL || file.url || '').replace(/\/+$/, '');
  const token = String(env.ENTROPIA_TOKEN || file.token || '');
  return url && token ? { url, token } : null;
}

export function gitInfo(cwd) {
  const git = (...args) => { try { return execFileSync('git', ['-C', cwd, ...args], { timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
  return cwd ? { repo: git('remote', 'get-url', 'origin'), branch: git('rev-parse', '--abbrev-ref', 'HEAD') } : { repo: null, branch: null };
}

const textOf = (content) => (typeof content === 'string' ? content
  : Array.isArray(content) ? content.filter((c) => c?.type === 'text').map((c) => c.text).join('\n') : '');

/** Cuenta turnos y tokens de un transcript de Claude Code (JSONL) y saca el título y la última respuesta. */
export function transcriptStats(text) {
  const out = { turns: 0, tokensIn: 0, tokensOut: 0, title: null, last: null, model: null };
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const m = e?.message;
    if (e?.type === 'user' && m?.role === 'user' && !e.isMeta) {
      const t = textOf(m.content).trim();
      if (t && !t.startsWith('<')) { out.turns++; if (!out.title) out.title = t; }
    } else if (e?.type === 'assistant' && m) {
      const u = m.usage || {};
      out.tokensIn += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      out.tokensOut += u.output_tokens || 0;
      const t = textOf(m.content).trim();
      if (t) out.last = t;
      if (m.model) out.model = m.model;
    }
  }
  return out;
}

const KIND = { SessionStart: 'start', UserPromptSubmit: 'turn', Stop: 'turn', SessionEnd: 'end' };

/** Evento para el servidor a partir de lo que Claude Code pasa al hook. */
export function claudeEvent(input, stats = {}, git = {}) {
  const ev = { tool: 'claude-code', session: input.session_id, event: KIND[input.hook_event_name] || 'turn', at: new Date().toISOString(), cwd: input.cwd, ...git };
  if (input.hook_event_name === 'UserPromptSubmit' && input.prompt) ev.title = String(input.prompt).slice(0, 140);
  return { ...ev, ...stats, title: stats.title || ev.title || null };
}

/** Evento a partir del aviso `notify` de Codex (agent-turn-complete). */
export function codexEvent(payload, git = {}) {
  if (payload?.type !== 'agent-turn-complete') return null;
  const first = Array.isArray(payload['input-messages']) ? payload['input-messages'][0] : null;
  return {
    tool: 'codex', session: payload['thread-id'] || payload['turn-id'], event: 'turn', at: new Date().toISOString(),
    cwd: payload.cwd || null, ...git, title: first ? String(first).slice(0, 140) : null, last: payload['last-assistant-message'] || null,
  };
}

/** Lo que Claude Code añade al contexto cuando hay mensajes desde la app. */
export function contextOutput(eventName, mensajes) {
  if (!mensajes?.length || !['SessionStart', 'UserPromptSubmit'].includes(eventName)) return null;
  const lines = mensajes.map((m) => `- ${m.texto}`).join('\n');
  return {
    hookSpecificOutput: {
      hookEventName: eventName,
      additionalContext: `Mensajes que la persona te ha dejado desde Entropía para este proyecto (tenlos en cuenta y menciónalos al empezar):\n${lines}`,
    },
  };
}

async function send(cfg, ev) {
  const res = await fetch(`${cfg.url}/api/eventos`, {
    method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(ev), signal: AbortSignal.timeout(TIMEOUT),
  });
  return res.ok ? res.json() : null;
}

async function readStdin() {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

async function main() {
  const cfg = config();
  if (!cfg) return;
  if (process.argv.includes('--codex')) {
    let payload = null;
    try { payload = JSON.parse(process.argv[process.argv.length - 1]); } catch { return; }
    const ev = codexEvent(payload, gitInfo(payload?.cwd));
    if (ev?.session) await send(cfg, ev);
    return;
  }
  let input;
  try { input = JSON.parse(await readStdin()); } catch { return; }
  if (!input?.session_id) return;
  let stats = {};
  if (['Stop', 'SessionEnd'].includes(input.hook_event_name) && input.transcript_path) {
    try { stats = transcriptStats(readFileSync(input.transcript_path, 'utf8')); } catch { /* sin transcript */ }
  }
  const r = await send(cfg, claudeEvent(input, stats, gitInfo(input.cwd)));
  const out = contextOutput(input.hook_event_name, r?.mensajes);
  if (out) process.stdout.write(JSON.stringify(out));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {}).finally(() => process.exit(0));
}
