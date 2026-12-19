import { useMemo, useState } from 'preact/hooks';
import type { ScreenProps } from '../../core/types';
import { toV1, updateModule } from '../../core/state';
import { addDays, mondayOf, WEEKDAYS, weekday } from '../../core/dates';
import { dayCell } from '../../core/map';
import { download } from '../../ui/download';
import * as L1 from '../../../../js/logic.js';
import * as MD from '../../../../js/export-md.js';
import * as VAULT from '../../../../js/vault.js';
import { shortDate } from '../rutina/Screen';
import { NOTE_MAX, setNote, type NotasState } from './index';

const { weekSummary, canEdit } = L1 as any;
const { weekMarkdown, dayMarkdown, weekId } = MD as any;
const { vaultSupported, writeToVault } = VAULT as any;
const pct = (p: number) => `${Math.round(p * 100)} %`;

export function NotasScreen({ ctx, today, store, onDone }: ScreenProps) {
  const thisMonday = mondayOf(today);
  const [monday, setMonday] = useState(thisMonday);
  const v1 = useMemo(() => toV1(ctx.state), [ctx.state]);
  const w = useMemo(() => weekSummary(v1, monday, today), [v1, monday, today]);
  const notes = ctx.get<NotasState>('notas')!.notes;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const toVault = async () => {
    try {
      const path = await writeToVault('Semanas', `${weekId(monday)}.md`, weekMarkdown(v1, monday, today));
      await writeToVault('Días', `${today}.md`, dayMarkdown(v1, today, today));
      onDone(`Guardado en ${String(path).split('/').slice(0, -2).join('/')}`);
    } catch (err: any) {
      if (err?.name !== 'AbortError') onDone('No se pudo guardar en esa carpeta');
    }
  };
  return (
    <>
      <div class="row" style="align-items:center">
        <div class="month">
          <button class="btn" aria-label="Semana anterior" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
          <h2>Semana del {shortDate(monday)}</h2>
          <button class="btn" aria-label="Semana siguiente" disabled={monday >= thisMonday} onClick={() => setMonday(addDays(monday, 7))}>›</button>
        </div>
      </div>
      <div class="kpis">
        <div class="card hi"><span class="muted">Programado hecho</span><span class="big amber">{w.avg === null ? '—' : pct(w.avg)}</span></div>
        <div class="card"><span class="muted">Logros</span><span class="big">{w.wins.length}</span></div>
        <div class="card"><span class="muted">Hitos cerrados</span><span class="big">{w.closed.length}</span></div>
      </div>
      <section class="stack">
        <h2>Días</h2>
        {days.map((k) => {
          if (k > today) return null;
          const c = dayCell(ctx, k, today);
          const status = c.kind === 'done' ? `${pct(c.pct)} · ${c.complete} de ${c.scheduled}` : c.kind === 'rest' ? 'Descanso' : '';
          return (
            <div class="dayrow">
              <div class="row"><b style="text-transform:capitalize">{WEEKDAYS[weekday(k)]} {Number(k.slice(8))}</b><span class="muted">{status}</span></div>
              {canEdit(k, today)
                ? <NoteField key={k} day={k} saved={notes[k] || ''} store={store} onDone={onDone} />
                : <p class={notes[k] ? '' : 'muted'} style="margin:0;font-size:14px">{notes[k] || 'Sin nota'}</p>}
            </div>
          );
        })}
      </section>
      {w.moved.length > 0 && (
        <section class="stack">
          <h2>Se movió</h2>
          {w.moved.map((m: any) => (
            <div class="card">
              <b>{m.project.name}</b> <span class="muted">· {m.wins.length} {m.wins.length === 1 ? 'logro' : 'logros'}{m.milestones.length ? ` · ${m.milestones.length} ${m.milestones.length === 1 ? 'hito cerrado' : 'hitos cerrados'}` : ''}</span>
              <ul class="ul">{[...m.milestones.map((h: any) => <li>Hito cerrado: {h.name}</li>), ...m.wins.slice(0, 4).map((x: any) => <li>{x.text}</li>)]}</ul>
            </div>
          ))}
        </section>
      )}
      {w.stalled.length > 0 && (
        <section class="stack">
          <h2>Se paró</h2>
          {w.stalled.map((x: any) => <div class="card"><b>{x.project.name}</b> <span class="muted stale">· {x.days} días sin actividad</span></div>)}
        </section>
      )}
      <section class="stack">
        <h2>Llevar a Obsidian</h2>
        <div class="quick">
          {vaultSupported() && <button class="btn primary" onClick={toVault}>Guardar en el vault</button>}
          <button class="btn" onClick={() => download(`${weekId(monday)}.md`, weekMarkdown(v1, monday, today), 'text/markdown')}>Semana .md</button>
          <button class="btn" onClick={() => download(`${today}.md`, dayMarkdown(v1, today, today), 'text/markdown')}>Hoy .md</button>
        </div>
        <p class="muted" style="margin:0">{vaultSupported() ? 'Elige la carpeta de tu vault una vez: Entropía escribe en «Entropía/Semanas» y «Entropía/Días».' : 'En Chrome o Edge de escritorio puedes guardarlo directamente en la carpeta de tu vault.'}</p>
      </section>
    </>
  );
}

function NoteField({ day, saved, store, onDone }: { day: string; saved: string; store: ScreenProps['store']; onDone: ScreenProps['onDone'] }) {
  const [text, setText] = useState(saved);
  const commit = () => {
    if (text.trim() === saved) return;
    if (store.update((s) => updateModule<NotasState>(s, 'notas', (n) => setNote(n, day, text)))) onDone(text.trim() ? 'Nota guardada' : 'Nota borrada');
  };
  return (
    <input class="input" maxLength={NOTE_MAX} placeholder="Una línea para recordar el día" aria-label={`Nota del ${day}`} value={text}
      onInput={(e) => setText(e.currentTarget.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} />
  );
}
