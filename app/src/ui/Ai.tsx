import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { listModels } from '../../../js/ai-providers.js';
import { currentPick, detectProvider, maskKey, PROVIDERS, providerName, preferredModel, usageSummary } from '../../../js/ai-keys.js';
import { specialties } from '../../../js/ai-models.js';
import { archiveCurrent, deleteSession, resumeSession, sessionList, removeMemory } from '../../../js/ai-sessions.js';
import { CONFIRM_MODES, CONTEXT_MODES } from '../../../js/ai-agent.js';
import { canRecord, pickTranscriber, startDictation, startRecording, transcribeBlob } from '../../../js/ai-voice.js';
import { moduleForTool, getModule } from '../core/registry';
import { uid } from '../core/state';
import type { Store } from '../core/store';
import { applyTool, undoTool, type AiStore, type ChatMsg, type Proposal } from '../ai/bridge';
import { Icon, ICONS } from './Icon';
import { Sheet } from './Sheet';

const SUGGESTIONS = ['¿Cuánto llevo gastado este mes?', 'Planifica mi día', 'Resumen de la semana', 'Ordena mis gastos por categoría'];

/**
 * En el móvil, el chat ocupa solo la parte visible de la pantalla: al abrir el teclado
 * se encoge en vez de empujar la página, y la página de debajo no se desplaza.
 */
function fitViewport(): () => void {
  const root = document.documentElement;
  const vv = window.visualViewport;
  root.classList.add('fijo');
  const fit = () => {
    if (!vv) return;
    root.style.setProperty('--vv-h', `${vv.height}px`);
    root.style.setProperty('--vv-top', `${vv.offsetTop}px`);
  };
  fit();
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);
  return () => {
    vv?.removeEventListener('resize', fit);
    vv?.removeEventListener('scroll', fit);
    root.classList.remove('fijo');
    root.style.removeProperty('--vv-h');
    root.style.removeProperty('--vv-top');
  };
}

/** Markdown mínimo y seguro: párrafos, listas, negrita, cursiva y código. Sin HTML del modelo. */
function Md({ text }: { text: string }) {
  const inline = (t: string) => {
    const out: (string | JSX.Element)[] = [];
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
    let last = 0;
    for (const m of t.matchAll(re)) {
      if (m.index! > last) out.push(t.slice(last, m.index));
      const s = m[0];
      out.push(s.startsWith('`') ? <code>{s.slice(1, -1)}</code> : s.startsWith('**') ? <strong>{s.slice(2, -2)}</strong> : <em>{s.slice(1, -1)}</em>);
      last = m.index! + s.length;
    }
    out.push(t.slice(last));
    return out;
  };
  return (
    <>
      {String(text || '').trim().split(/\n{2,}/).map((block) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
          const items = lines.map((l) => <li>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>);
          return /^\s*\d/.test(lines[0]) ? <ol>{items}</ol> : <ul>{items}</ul>;
        }
        return <p>{lines.map((l, i) => <>{i > 0 && <br />}{inline(l)}</>)}</p>;
      })}
    </>
  );
}

function ProposalCard({ p, store, ai, today, onDone }: { p: Proposal; store: Store; ai: AiStore; today: string; onDone: (m: string) => void }) {
  const mod = moduleForTool(p.tool);
  const status = { pending: 'Por confirmar', applied: 'Aplicado', dismissed: 'Descartado', failed: 'No se pudo aplicar', undone: 'Deshecho' }[p.status];
  const applyIt = () => { const r = applyTool(store, p, today); ai.touch(); onDone(r.ok ? (r.msg || 'Aplicado') : (r.error || 'No se pudo aplicar')); };
  return (
    <div class={`pcard${p.status === 'pending' ? ' pending' : ''}`}>
      <div class="prow">
        <span class={`mchip${p.status === 'applied' ? ' on' : ''}`}>{mod ? getModule(mod.id)?.name : 'Entropía'}</span>
        <span class="muted">{status}</span>
      </div>
      <div class="ptitle">{p.title}</div>
      {p.lines?.length > 0 && <ul class="plines">{p.lines.map((l) => <li>{l}</li>)}</ul>}
      {p.error && <p class="error">{p.error}</p>}
      <div class="pact">
        {p.status === 'pending' && <>
          <button class="btn primary" onClick={applyIt}>Aplicar</button>
          <button class="btn" onClick={() => { p.status = 'dismissed'; ai.touch(); }}>Descartar</button>
        </>}
        {p.status === 'applied' && p.patch && <button class="btn" onClick={() => { undoTool(store, p); ai.touch(); onDone('Cambio deshecho'); }}>Deshacer</button>}
        {mod && p.status === 'applied' && getModule(mod.id)?.Screen && <a class="btn link" href={`#/m/${mod.id}`}>Ver en {getModule(mod.id)!.name}</a>}
      </div>
    </div>
  );
}

export function AiScreen({ store, ai, today, onDone }: { store: Store; ai: AiStore; today: string; onDone: (m: string) => void }) {
  const [, force] = useState(0);
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<null | 'models' | 'keys' | 'history'>(null);
  const [rec, setRec] = useState<any>(null);
  const [voiceMsg, setVoiceMsg] = useState('');
  const chat = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ai.subscribe(() => force((n) => n + 1)), [ai]);
  useEffect(() => { const c = chat.current; if (c) c.scrollTop = c.scrollHeight; }, [ai.data.chat.length, ai.busy]);
  const hasKeys = ai.data.keys.length > 0;
  useEffect(() => (hasKeys ? fitViewport() : undefined), [hasKeys]);
  // El cuadro de texto crece con lo escrito hasta su altura máxima.
  useEffect(() => { const t = input.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; } }, [draft]);
  const d = ai.data;
  const pick = currentPick(d);
  const key = pick && d.keys.find((k: any) => k.id === pick.keyId);
  const send = (t: string) => { setDraft(''); ai.send(t, store, today); };

  const mic = async () => {
    if (rec) {
      if (rec.dictation) { rec.stop(); return; }
      const blob = await rec.stop();
      setRec(null);
      const k = pickTranscriber(d.keys, pick?.keyId || null);
      setVoiceMsg('Transcribiendo…');
      try { const r: any = await transcribeBlob(blob, k); setVoiceMsg(''); const t = String(r?.text || '').trim(); if (t) send(t); } catch (e: any) { setVoiceMsg(e.message || 'No se pudo transcribir.'); }
      return;
    }
    const k = pickTranscriber(d.keys, pick?.keyId || null);
    try {
      if (canRecord() && k) { setRec(await startRecording()); setVoiceMsg('Grabando… toca otra vez para enviar'); return; }
      const dict = startDictation((t: string) => setDraft(t), (t: string) => { setRec(null); setVoiceMsg(''); if (t) send(t); });
      if (dict) { setRec(dict); setVoiceMsg('Escuchando…'); } else setVoiceMsg('Este navegador no puede usar el micrófono.');
    } catch (e: any) { setVoiceMsg(e.message || 'No se pudo abrir el micrófono.'); }
  };

  if (!d.keys.length) {
    return (
      <>
        <div class="aihead plain"><a href="#/" class="back" aria-label="Volver a Inicio"><Icon d={ICONS.back} color="var(--text)" /></a><h1>IA</h1></div>
        <p class="muted" style="font-size:14px">Para hablar con Entropía, añade una clave de un proveedor de IA. Se guarda solo en este dispositivo y las llamadas van directas al proveedor.</p>
        <KeysPanel ai={ai} onDone={onDone} />
      </>
    );
  }

  return (
    <div class="aiwrap">
      <div class="aihead">
        <a href="#/" class="back" aria-label="Volver a Inicio"><Icon d={ICONS.back} color="var(--text)" /></a>
        <button class="mpick" onClick={() => setSheet('models')} aria-label="Cambiar de modelo">
          <b>Entropía</b>
          <span class="muted">{key ? `${providerName(key.provider, true)} · ${key.models.find((m: any) => m.id === pick!.model)?.name || pick!.model}` : 'Elige un modelo'}</span>
        </button>
        <button class="btn" onClick={() => setSheet('history')}>Historial</button>
        <button class="btn" onClick={() => { ai.stop(); ai.set(archiveCurrent(d)); }} disabled={!d.chat.length}>Nueva</button>
      </div>

      <div class="chat" ref={chat} aria-live="polite">
        {d.chat.length === 0 && <p class="muted">Pide o apunta lo que quieras: «me he gastado 12,50 en la cena», «marca agua como hecha», «¿cómo voy esta semana?».</p>}
        {d.chat.map((m: ChatMsg) => (
          <div class={`msg ${m.role}`}>
            {m.text && (m.role === 'user' ? <p>{m.text}</p> : <Md text={m.text} />)}
            {m.memories?.map((x) => <p class="muted">{x.action === 'saved' ? 'Recordado' : 'Olvidado'}: {x.text}</p>)}
            {m.proposals?.map((p) => <ProposalCard p={p} store={store} ai={ai} today={today} onDone={onDone} />)}
            {m.role === 'error' && <button class="btn" onClick={() => ai.send('', store, today, true)}>Reintentar</button>}
          </div>
        ))}
        {ai.busy && <div class="msg assistant"><p class="muted">Pensando… <button class="btn" onClick={() => ai.stop()}>Parar</button></p></div>}
      </div>

      {!d.chat.length && (
        <div class="quick">{SUGGESTIONS.map((s) => <button class="chipbtn" onClick={() => send(s)}>{s}</button>)}</div>
      )}
      {voiceMsg && <p class="muted" role="status">{voiceMsg}</p>}

      <form class="aiinput" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <label class="sr" for="ai-in">Mensaje</label>
        <textarea id="ai-in" ref={input} rows={1} placeholder="Escribe o usa el micro…" value={draft} disabled={ai.busy}
          onInput={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(draft); } }} />
        {draft.trim()
          ? <button class="mic" type="submit" aria-label="Enviar" disabled={ai.busy}><Icon d={ICONS.send} color="#0E0D0C" size={18} /></button>
          : <button class={`mic${rec ? ' rec' : ''}`} type="button" aria-label={rec ? 'Parar y enviar' : 'Hablar'} onClick={mic}><Icon d={rec ? ICONS.stop : ICONS.mic} color="#0E0D0C" size={18} /></button>}
      </form>

      {sheet === 'models' && <ModelsSheet ai={ai} onClose={() => setSheet(null)} onKeys={() => setSheet('keys')} />}
      {sheet === 'keys' && <Sheet title="Claves y ajustes de la IA" onClose={() => setSheet(null)}><KeysPanel ai={ai} onDone={onDone} /><AiSettings store={store} ai={ai} /></Sheet>}
      {sheet === 'history' && <HistorySheet ai={ai} onClose={() => setSheet(null)} />}
    </div>
  );
}

function ModelsSheet({ ai, onClose, onKeys }: { ai: AiStore; onClose: () => void; onKeys: () => void }) {
  const [q, setQ] = useState('');
  const d = ai.data;
  const pick = currentPick(d);
  const close = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
  return (
    <Sheet title="Modelo" onClose={onClose}>
      <input class="input" placeholder="Buscar modelo" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      {d.keys.map((k: any) => {
        const models = (k.models || []).filter((m: any) => !q || `${m.name} ${m.id}`.toLowerCase().includes(q.toLowerCase()))
          .sort((a: any, b: any) => Number(!!b.free) - Number(!!a.free));
        return (
          <section class="stack">
            <h2>{providerName(k.provider)} <span class="muted">{maskKey(k.key)}</span></h2>
            {models.slice(0, 60).map((m: any) => {
              const on = pick?.keyId === k.id && pick?.model === m.id;
              return (
                <button class={`mov${on ? ' sel' : ''}`} onClick={() => { ai.set({ ...d, pick: { keyId: k.id, model: m.id } }); close(); }} aria-pressed={on}>
                  <span class="t">{m.name}<span class="sub">{[m.free ? 'gratis' : '', ...(m.tags || [])].filter(Boolean).join(' · ')}</span></span>
                  {on && <Icon d={ICONS.check} color="var(--amber)" size={18} />}
                </button>
              );
            })}
          </section>
        );
      })}
      <button class="btn block" onClick={onKeys}>Claves y ajustes</button>
    </Sheet>
  );
}

function KeysPanel({ ai, onDone }: { ai: AiStore; onDone: (m: string) => void }) {
  const [key, setKey] = useState('');
  const [provider, setProvider] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [del, setDel] = useState<string | null>(null);
  const d = ai.data;
  const detected = detectProvider(key);
  const prov = provider || detected || '';
  const add = async (e: Event) => {
    e.preventDefault();
    const k = key.trim();
    if (!k) return;
    if (!prov) { setError('No reconozco el proveedor de esta clave. Elígelo en la lista.'); return; }
    if (d.keys.some((x: any) => x.key === k)) { setError('Esa clave ya está guardada.'); return; }
    setBusy(true); setError('');
    try {
      const raw = await listModels(prov, k);
      if (!raw.length) throw new Error('La clave funciona, pero no tiene modelos de chat disponibles.');
      const models = raw.map((m: any) => ({ id: m.id, name: m.name, tags: specialties(prov, m), ...(m.free ? { free: true } : {}), ...(m.audio ? { audio: true } : {}) }));
      const entry = { id: uid(), provider: prov, key: k, models, addedAt: new Date().toISOString(), fetchedAt: new Date().toISOString() };
      const next = { ...ai.data, keys: [...ai.data.keys, entry] };
      if (!currentPick(ai.data)) next.pick = { keyId: entry.id, model: preferredModel(prov, models) };
      ai.set(next);
      setKey(''); setProvider('');
      onDone(`Clave de ${providerName(prov, true)} añadida: ${models.length} modelos`);
    } catch (err: any) { setError(err.message || 'No se pudo comprobar la clave.'); }
    setBusy(false);
  };
  return (
    <section class="stack">
      {d.keys.map((k: any) => (
        <div class="mov static">
          <span class="t">{providerName(k.provider)}<span class="sub">{maskKey(k.key)} · {k.models?.length || 0} modelos</span></span>
          <button class="btn danger" onClick={() => {
            if (del !== k.id) { setDel(k.id); return; }
            ai.set({ ...d, keys: d.keys.filter((x: any) => x.id !== k.id), pick: d.pick?.keyId === k.id ? null : d.pick });
            setDel(null);
          }}>{del === k.id ? 'Toca otra vez' : 'Quitar'}</button>
        </div>
      ))}
      <form class="form" onSubmit={add}>
        <label>Añadir clave
          <input class="input" type="password" autoComplete="off" placeholder="sk-or-…, sk-ant-…, AIza…" value={key} onInput={(e) => { setKey(e.currentTarget.value); setError(''); }} />
        </label>
        <label>Proveedor
          <select class="input" value={prov} onChange={(e) => setProvider(e.currentTarget.value)}>
            <option value="">{detected ? providerName(detected) : 'Se detecta al pegarla'}</option>
            {Object.entries(PROVIDERS).map(([id, p]: any) => <option value={id}>{p.name}</option>)}
          </select>
        </label>
        {prov && <p class="muted">Consíguela en <a href={(PROVIDERS as any)[prov].site} target="_blank" rel="noopener">{(PROVIDERS as any)[prov].site.replace('https://', '')}</a></p>}
        {error && <p class="error" role="alert">{error}</p>}
        <button class="btn primary block" type="submit" disabled={busy || !key.trim()}>{busy ? 'Comprobando…' : 'Añadir'}</button>
      </form>
    </section>
  );
}

function AiSettings({ store, ai }: { store: Store; ai: AiStore }) {
  const s = store.state.core.settings as Record<string, any>;
  const set = (k: string, v: string) => store.update((st) => ({ ...st, core: { ...st.core, settings: { ...st.core.settings, [k]: v } } }));
  const u = usageSummary(ai.data.usage);
  const [, force] = useState(0);
  return (
    <section class="stack">
      <label class="form">Pedir confirmación
        <select class="input" value={s.aiConfirm || 'importantes'} onChange={(e) => set('aiConfirm', e.currentTarget.value)}>
          {Object.entries(CONFIRM_MODES).map(([id, t]: any) => <option value={id}>{t}</option>)}
        </select>
      </label>
      <label class="form">Contexto que recibe la IA
        <select class="input" value={s.aiContext || 'minimo'} onChange={(e) => set('aiContext', e.currentTarget.value)}>
          {Object.entries(CONTEXT_MODES).map(([id, t]: any) => <option value={id}>{t}</option>)}
        </select>
      </label>
      <p class="muted">Consumo: hoy {u.today.requests} peticiones, últimos 30 días {u.last30.requests}{u.last30.cost ? ` (${u.last30.cost.toFixed(2)} $)` : ''}.</p>
      {ai.data.memory.length > 0 && <h2>Lo que recuerda</h2>}
      {ai.data.memory.map((m: any) => (
        <div class="mov static"><span class="t">{m.text}</span>
          <button class="btn" onClick={() => { ai.set(removeMemory(ai.data, m.id).ai); force((n) => n + 1); }}>Olvidar</button></div>
      ))}
    </section>
  );
}

function HistorySheet({ ai, onClose }: { ai: AiStore; onClose: () => void }) {
  const list = sessionList(ai.data);
  const close = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
  return (
    <Sheet title="Conversaciones" onClose={onClose}>
      {list.length === 0 && <p class="muted">Aún no hay conversaciones guardadas.</p>}
      {list.map((s: any) => (
        <div class="mov static">
          <button class="t linkish" onClick={() => { if (!s.current) ai.set(resumeSession(ai.data, s.id)); close(); }}>
            {s.title}<span class="sub">{s.current ? 'Abierta ahora' : (s.updated || '').slice(0, 10)} · {s.count} mensajes</span>
          </button>
          {!s.current && <button class="btn" onClick={() => ai.set(deleteSession(ai.data, s.id))}>Borrar</button>}
        </div>
      ))}
    </Sheet>
  );
}
