import { useState } from 'preact/hooks';
import { allModules, getModule } from '../core/registry';
import { isEnabled, makeCtx, setEnabled, updateModule } from '../core/state';
import { NOTE_MAX, setNote, type NotasState } from '../modules/notas';
import { addDays, shortLongDate } from '../core/dates';
import { dayCell } from '../core/map';
import type { Ctx, TodayItem } from '../core/types';
import type { Store } from '../core/store';
import { MiniMap } from './MiniMap';
import { Icon, ICONS } from './Icon';

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

export function Inicio({ ctx, today, store, onDone }: { ctx: Ctx; today: string; store: Store; onDone: (msg: string) => void }) {
  const [day, setDay] = useState<'hoy' | 'ayer'>('hoy');
  const key = day === 'hoy' ? today : addDays(today, -1);
  const mods = allModules().filter((m) => isEnabled(ctx.state, m.id));
  const items = mods.flatMap((m) => m.today?.(ctx, key, today) || []);
  const cell = dayCell(ctx, today, today);
  const name = (id: string) => getModule(id)?.name || id;
  const tap = (it: TodayItem) => {
    const m = getModule(it.moduleId);
    if (!m?.tap || it.kind === 'auto') return;
    if (store.update((s) => m.tap!(s, it.id, key, today))) {
      const after = getModule(it.moduleId)!.today!(makeCtx(store.state), key, today).find((x) => x.id === it.id);
      onDone(after?.done ? `«${it.text}» hecho` : after && after.value ? `«${it.text}»: ${after.value} de ${after.target}` : `«${it.text}» desmarcado`);
    }
  };
  return (
    <>
      <div>
        <div class="eyebrow">{shortLongDate(today)}</div>
        <h1>{greeting()}</h1>
      </div>
      {!(ctx.get<any>('rutina')?.items?.length) && !(ctx.get<any>('proyectos')?.projects?.length) && (
        <section class="card hi stack">
          <h2>Empieza aquí</h2>
          <p class="muted" style="margin:0;font-size:13px">Entropía pinta cada día según lo que cumples. Crea una tarea que se repita, pídeselo a la IA o trae tus datos de otro dispositivo.</p>
          <div class="quick">
            <a class="btn primary" style="display:inline-flex;align-items:center" href="#/m/rutina">Crear una tarea</a>
            <a class="btn" style="display:inline-flex;align-items:center" href="#/ia">Pedírselo a la IA</a>
            <a class="btn" style="display:inline-flex;align-items:center" href="#/ajustes">Restaurar una copia</a>
          </div>
        </section>
      )}
      <a href="#/mapa" class="card mapcard" aria-label="Abrir el mapa del año">
        <div class="row">
          <h2>Últimas 18 semanas</h2>
          <span class="muted">{cell.scheduled ? `Hoy ${cell.complete} de ${cell.scheduled} · ${Math.round(cell.pct * 100)} %` : 'Hoy descansas'}</span>
        </div>
        <MiniMap ctx={ctx} today={today} />
      </a>
      <section class="tasks" aria-labelledby="hoy">
        <div class="row">
          <h2 id="hoy">{day === 'hoy' ? 'Lo que toca hoy' : 'Lo que tocaba ayer'}</h2>
          <div class="seg" role="group" aria-label="Día">
            <button class={day === 'hoy' ? 'on' : ''} aria-pressed={day === 'hoy'} onClick={() => setDay('hoy')}>Hoy</button>
            <button class={day === 'ayer' ? 'on' : ''} aria-pressed={day === 'ayer'} onClick={() => setDay('ayer')}>Ayer</button>
          </div>
        </div>
        {items.length === 0 && <p class="muted">Nada programado {day === 'hoy' ? 'hoy' : 'ayer'}. También cuenta.</p>}
        {items.map((it) => {
          const auto = it.kind === 'auto';
          const count = it.kind === 'count';
          const label = count ? `${it.value || 0} de ${it.target}${it.unit ? ` ${it.unit}` : ''}` : auto ? 'se cumple sola' : '';
          return (
            <button class={`task${it.done ? ' done' : ''}`} disabled={auto} onClick={() => tap(it)}
              aria-label={`${it.text}${label ? `, ${label}` : ''}, ${it.done ? 'hecha' : 'pendiente'}`}>
              <span class={`box${it.done ? ' on' : ''}${count && !it.done && it.value ? ' part' : ''}`}>
                {it.done ? <Icon d={ICONS.check} color="#0E0D0C" size={14} /> : count ? <Icon d={ICONS.plus} color="var(--amber)" size={14} /> : null}
              </span>
              <span class="t">{it.text}{label && <span class="sub">{label}</span>}</span>
              <span class="chip">{name(it.moduleId)}</span>
            </button>
          );
        })}
      </section>
      {isEnabled(ctx.state, 'notas') && <DayNote key={key} ctx={ctx} day={key} isToday={day === 'hoy'} store={store} onDone={onDone} />}
      <div class="grid2">
        {mods.filter((m) => m.Widget).map((m) => {
          const W = m.Widget!;
          return <a href={`#/m/${m.id}`} class="card widget"><W ctx={ctx} today={today} /></a>;
        })}
      </div>
    </>
  );
}

/** Nota del día: una línea, se guarda al salir del campo o con Intro. */
function DayNote({ ctx, day, isToday, store, onDone }: { ctx: Ctx; day: string; isToday: boolean; store: Store; onDone: (msg: string) => void }) {
  const saved = ctx.get<NotasState>('notas')?.notes[day] || '';
  const [text, setText] = useState(saved);
  const commit = () => {
    if (text.trim() === saved) return;
    if (store.update((s) => updateModule<NotasState>(s, 'notas', (n) => setNote(n, day, text)))) onDone(text.trim() ? 'Nota guardada' : 'Nota borrada');
  };
  return (
    <label class="note">
      <span class="muted">Nota {isToday ? 'de hoy' : 'de ayer'}</span>
      <input class="input" maxLength={NOTE_MAX} placeholder="Una línea para recordar el día" value={text}
        onInput={(e) => setText(e.currentTarget.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} />
    </label>
  );
}

export function Modulos({ ctx, store }: { ctx: Ctx; store: Store }) {
  const mods = allModules();
  const on = mods.filter((m) => isEnabled(ctx.state, m.id));
  const off = mods.filter((m) => !isEnabled(ctx.state, m.id));
  const toggle = (id: string, v: boolean) => store.update((s) => setEnabled(s, id, v));
  return (
    <>
      <div>
        <div class="row" style="align-items:center"><h1>Módulos</h1><a href="#/ajustes" class="back" style="margin:0 -10px 0 0" aria-label="Ajustes"><Icon d={ICONS.gear} color="var(--text)" /></a></div>
        <p class="muted" style="font-size:13px;margin:4px 0 0">Activa solo lo que usas. Cada módulo aparece en Inicio, en la IA y en el mapa.</p>
      </div>
      <div class="eyebrow">Activos</div>
      <div class="grid2">
        {on.map((m) => (
          <a href={`#/m/${m.id}`} class="card tile">
            <span class="ico"><Icon d={m.icon} color="var(--amber)" size={20} /></span>
            <span style="font-weight:600">{m.name}</span>
            <span class="muted">{m.description}</span>
          </a>
        ))}
      </div>
      <div class="eyebrow">Apagados</div>
      {off.length === 0 && <p class="muted">Todos los módulos que hay están activos. Los nuevos (Salud, Contactos, Documentos…) llegarán aquí.</p>}
      {off.map((m) => (
        <div class="list-row">
          <span class="ico"><Icon d={m.icon} size={20} /></span>
          <span style="flex:1;min-width:0"><b style="font-size:14px">{m.name}</b><br /><span class="muted">{m.description}</span></span>
          <button class="btn" onClick={() => toggle(m.id, true)}>Activar</button>
        </div>
      ))}
    </>
  );
}

export function ModuleScreen({ id, ctx, store, today, onDone }: { id: string; ctx: Ctx; store: Store; today: string; onDone: (msg: string) => void }) {
  const m = getModule(id);
  if (!m) return <p>No existe ese módulo. <a href="#/modulos">Volver a Módulos</a></p>;
  const S = m.Screen;
  return (
    <>
      <div style="display:flex;align-items:center;gap:8px">
        <a href="#/modulos" class="back" aria-label="Volver a Módulos"><Icon d={ICONS.back} color="var(--text)" /></a>
        <h1 style="flex:1;margin:0">{m.name}</h1>
        <button class="btn on" onClick={() => { store.update((s) => setEnabled(s, id, false)); location.hash = '#/modulos'; }}>Apagar</button>
      </div>
      {m.dayLayer && (
        <div class="card">
          <h2>{m.id === 'rutina' ? 'Cumplimiento' : 'Capa del mapa'}</h2>
          <span class="muted">{m.id === 'rutina' ? 'Lo programado y lo cumplido cada día' : 'Días con actividad de este módulo'}</span>
          <MiniMap ctx={ctx} today={today} only={id} />
        </div>
      )}
      {S ? <S ctx={ctx} today={today} store={store} onDone={onDone} /> : <p class="preview">La pantalla completa de {m.name} llega en la fase 2. Mientras, está en la <a href="./antigua/">versión anterior</a>.</p>}
    </>
  );
}
