// La IA de la versión nueva reutiliza el agente de la anterior (js/ai-*.js), que trabaja
// sobre datos con forma v1: se le pasa toV1(estado) y lo que devuelve vuelve con fromV1.
import { apply as applyV1, applyPatch, diffPatch, runAgent as runAgentJs } from '../../../js/ai-agent.js';

const runAgent = runAgentJs as (opts: any) => Promise<any>;
import { addUsage, currentPick, loadAi, saveAi } from '../../../js/ai-keys.js';
import { addMemory, memoryBlock, removeMemory } from '../../../js/ai-sessions.js';
import { v2from } from '../core/legacy';
import { allModules, moduleForTool } from '../core/registry';
import { toV1, uid } from '../core/state';
import type { Store } from '../core/store';
import type { StateV2 } from '../core/types';

export interface Proposal { id: string; tool: string; args: any; title: string; lines: string[]; status: 'pending' | 'applied' | 'dismissed' | 'failed' | 'undone'; error?: string; patch?: any }
export interface ChatMsg { id: string; role: 'user' | 'assistant' | 'error'; text: string; at?: string; model?: string; proposals?: Proposal[]; memories?: { id: string; text: string; action: string }[] }
export interface AiData { keys: any[]; pick: { keyId: string; model: string } | null; chat: ChatMsg[]; usage: any[]; health: any; sessions: any[]; memory: any[]; sessionId: string | null; sessionTitle: string | null }


/** Aplica una herramienta de la IA. Devuelve el parche para deshacerla, o el error. */
export function applyTool(store: Store, p: Proposal, today: string): { ok: boolean; msg?: string; error?: string } {
  const before = toV1(store.state);
  const r = applyV1(before, p.tool, p.args, today);
  if (r.error) { p.status = 'failed'; p.error = r.error; return { ok: false, error: r.error }; }
  p.status = 'applied';
  p.patch = diffPatch(before, r.state);
  store.update((s) => v2from(r.state, s));
  return { ok: true, msg: r.msg };
}

/** Deshace un cambio de la IA tocando solo lo que cambió, sin pisar lo que pasó después. */
export function undoTool(store: Store, p: Proposal): void {
  if (p.status !== 'applied' || !p.patch) return;
  const patch = p.patch;
  store.update((s) => v2from(applyPatch(toV1(s), patch), s));
  p.status = 'undone';
}

/** Datos de la IA (claves, chat, historial, memoria) en `entropia:ia`, compartidos con la versión anterior. */
export class AiStore {
  data: AiData = loadAi();
  busy = false;
  private abort: AbortController | null = null;
  private listeners = new Set<() => void>();
  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  set(next: AiData) { this.data = next; saveAi(next); this.emit(); }
  emit() { for (const fn of this.listeners) fn(); }
  reload() { if (!this.busy) { this.data = loadAi(); this.emit(); } }
  stop() { this.abort?.abort(); }

  /** Manda un mensaje al agente. Lo rápido se aplica al momento (con Deshacer); lo importante queda como tarjeta. */
  async send(text: string, store: Store, today: string, retry = false): Promise<void> {
    const pick = currentPick(this.data);
    const k = pick && this.data.keys.find((x) => x.id === pick.keyId);
    const t = text.trim();
    if ((!t && !retry) || this.busy || !k) return;
    if (!retry) this.data = { ...this.data, chat: [...this.data.chat, { id: uid(), role: 'user', text: t, at: new Date().toISOString() }] };
    this.busy = true;
    this.set(this.data);
    const controller = new AbortController();
    this.abort = controller;
    const settings = store.state.core.settings as Record<string, any>;
    try {
      const out = await runAgent({
        provider: k.provider, key: k.key, model: pick.model, state: () => toV1(store.state), today, chat: this.data.chat, signal: controller.signal,
        mode: settings.aiConfirm || 'importantes',
        context: settings.aiContext || 'minimo',
        // Solo las herramientas de los módulos encendidos (las del núcleo, siempre).
        allow: (name: string) => { const m = moduleForTool(name); return !m || store.state.core.enabled.includes(m.id); },
        modules: allModules().filter((m) => store.state.core.enabled.includes(m.id)).map((m) => m.name).join(', '),
        applyNow: (p: Proposal) => {
          const r = applyTool(store, p, today);
          return r.ok ? { ok: true } : { error: r.error };
        },
        memory: {
          block: memoryBlock(this.data.memory),
          remember: (txt: string) => { const r = addMemory(this.data, txt); this.data = r.ai; return r; },
          forget: (id: string) => { const r = removeMemory(this.data, id); this.data = r.ai; return r; },
        },
      });
      this.data = addUsage(this.data, { provider: k.provider, model: pick.model, ...out.usage });
      if (controller.signal.aborted) return;
      this.data = {
        ...this.data,
        chat: [...this.data.chat, {
          id: uid(), role: 'assistant', model: pick.model, at: new Date().toISOString(), proposals: out.proposals,
          ...(out.memories?.length ? { memories: out.memories } : {}),
          text: out.text || (out.proposals.length || out.memories?.length ? '' : 'No he recibido respuesta. Prueba otra vez o con otro modelo.'),
        }],
      };
    } catch (err: any) {
      if (err?.usage?.requests) this.data = addUsage(this.data, { provider: k.provider, model: pick.model, ...err.usage });
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      this.data = { ...this.data, chat: [...this.data.chat, { id: uid(), role: 'error', model: pick.model, text: err?.message || 'Algo ha fallado al hablar con la IA.' }] };
    } finally {
      if (this.abort === controller) { this.busy = false; this.abort = null; }
      this.set(this.data);
    }
  }

  /** Guarda el cambio de estado de una tarjeta (aplicada, descartada, deshecha). */
  touch() { this.set({ ...this.data, chat: [...this.data.chat] }); }
}
