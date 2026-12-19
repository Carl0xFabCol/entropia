import { useState } from 'preact/hooks';
import type { ScreenProps } from '../../core/types';
import { viaV1 } from '../../core/legacy';
import { addDays, MONTHS, WEEKDAYS, weekday, fromKey } from '../../core/dates';
import { uid } from '../../core/state';
import { Sheet } from '../../ui/Sheet';
import * as V1 from '../../../../js/store.js';

// Reglas de la v1 (js/store.js); los parámetros opcionales de JS se infieren mal, por eso `any`.
const { currentBreak, endBreak, isPausedNow, pauseEnd, removeItem, startBreak, togglePause, upsertItem } = V1 as any;
import type { ProyectosState } from '../proyectos/logic';
import { AUTO_SOURCES, daysOn, type Item, type RutinaState } from './logic';

const INITIALS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const shortDate = (k: string) => `${Number(k.slice(8, 10))} ${MONTHS[Number(k.slice(5, 7)) - 1].slice(0, 3)}`;
const longDate = (k: string) => `${WEEKDAYS[weekday(k)]} ${fromKey(k).getDate()} de ${MONTHS[Number(k.slice(5, 7)) - 1]}`;
const closeSheet = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();

export function scheduleText(it: Item, today: string): string {
  if (it.kind === 'event') return it.date ? longDate(it.date) : 'Sin fecha';
  const days = daysOn(it, today);
  if (days.length === 7) return 'Todos los días';
  if (days.join() === '0,1,2,3,4') return 'De lunes a viernes';
  if (days.join() === '5,6') return 'Fines de semana';
  return days.map((d) => INITIALS[d]).join(' · ');
}

export function RutinaScreen({ ctx, today, store, onDone }: ScreenProps) {
  const s = ctx.get<RutinaState>('rutina')!;
  const projects = ctx.get<ProyectosState>('proyectos')?.projects || [];
  const goals = ctx.core.goals;
  const [sheet, setSheet] = useState<{ id?: string } | null>(null);
  const live = s.items.filter((i) => !i.archived);
  const habits = live.filter((i) => i.kind === 'habit' && !isPausedNow(i, today));
  const paused = live.filter((i) => i.kind === 'habit' && isPausedNow(i, today));
  const events = live.filter((i) => i.kind === 'event' && (i.date || '') >= today).sort((a, b) => ((a.date || '') < (b.date || '') ? -1 : 1));
  const past = live.filter((i) => i.kind === 'event' && (i.date || '') < today).sort((a, b) => ((a.date || '') > (b.date || '') ? -1 : 1));
  const archived = s.items.filter((i) => i.archived);
  const where = (it: Item) => projects.find((p) => p.id === it.projectId)?.name || goals.find((g) => g.id === it.goalId)?.name || '';
  const row = (it: Item) => {
    const meta = [scheduleText(it, today), it.time, it.auto ? `Sola · ${AUTO_SOURCES[it.auto]?.name || it.auto}` : '', where(it)].filter(Boolean).join(' · ');
    return (
      <button class="mov" onClick={() => setSheet({ id: it.id })} aria-label={`Editar ${it.name}`}>
        <span class="t">{it.name}<span class="sub">{meta}</span></span>
        {it.target ? <span class="chip">{it.target} {it.unit}</span> : null}
      </button>
    );
  };
  return (
    <>
      <div class="row" style="align-items:center">
        <h2>Tareas</h2>
        <button class="btn primary" onClick={() => setSheet({})}>Nueva tarea</button>
      </div>
      <section class="stack">
        <div class="eyebrow">Se repiten</div>
        {habits.length === 0 && <p class="muted">Ninguna. Crea una para empezar a pintar el mapa.</p>}
        {habits.map(row)}
      </section>
      {events.length > 0 && <section class="stack"><div class="eyebrow">Una vez</div>{events.map(row)}</section>}
      {paused.length > 0 && <section class="stack"><div class="eyebrow">En pausa</div>{paused.map(row)}</section>}
      {(past.length > 0 || archived.length > 0) && (
        <details class="stack">
          <summary class="eyebrow">Pasadas y archivadas ({past.length + archived.length})</summary>
          {past.map(row)}
          {archived.map((it) => (
            <div class="mov static"><span class="t">{it.name}<span class="sub">Archivada{it.end ? ` el ${shortDate(addDays(it.end as string, 1))}` : ''}: su historial sigue en el mapa</span></span></div>
          ))}
        </details>
      )}
      <Vacaciones s={s} today={today} store={store} onDone={onDone} />
      {sheet && <ItemSheet ctx={ctx} today={today} store={store} onDone={onDone} id={sheet.id} onClose={() => setSheet(null)} />}
    </>
  );
}

function Vacaciones({ s, today, store, onDone }: { s: RutinaState; today: string; store: ScreenProps['store']; onDone: ScreenProps['onDone'] }) {
  const b = currentBreak({ breaks: s.breaks } as any, today) as RutinaState['breaks'][number] | null;
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const start = (e: Event) => {
    e.preventDefault();
    let err = '';
    viaV1(store, (v1) => { const r = startBreak(v1, from, to || null, today); err = r.error || ''; return r.state || v1; });
    if (err) { setError(err); return; }
    setError('');
    onDone(from > today ? `Vacaciones programadas desde el ${shortDate(from)}` : 'Vacaciones empezadas: tus hábitos descansan');
  };
  return (
    <section class="card stack">
      <h2>Vacaciones</h2>
      {b ? (
        <>
          <p class="muted" style="font-size:13px;margin:0">
            {b.from > today ? `Programadas del ${shortDate(b.from)}${b.to ? ` al ${shortDate(b.to)}` : ' en adelante'}.` : `Estás de vacaciones${b.to ? ` hasta el ${shortDate(b.to)}` : ', sin fecha de vuelta'}.`}
            {' '}Tus hábitos no cuentan esos días; los eventos sí.
          </p>
          <button class="btn block" onClick={() => { viaV1(store, (v1) => endBreak(v1, b.id, today)); onDone(b.from > today ? 'Vacaciones canceladas' : 'Bienvenido de vuelta'); }}>
            {b.from > today ? 'Cancelar vacaciones' : 'He vuelto: terminar vacaciones'}
          </button>
        </>
      ) : (
        <form class="form" onSubmit={start}>
          <p class="muted" style="font-size:13px;margin:0">Pausa todos tus hábitos a la vez (un viaje, una enfermedad). Esos días no cuentan como fallo.</p>
          <div class="two">
            <label>Desde<input class="input" type="date" min={addDays(today, -1)} value={from} onInput={(e) => setFrom(e.currentTarget.value)} required /></label>
            <label>Hasta (opcional)<input class="input" type="date" min={from} value={to} onInput={(e) => setTo(e.currentTarget.value)} /></label>
          </div>
          {error && <p class="error" role="alert">{error}</p>}
          <button class="btn block" type="submit">Empezar vacaciones</button>
        </form>
      )}
    </section>
  );
}

export function ItemSheet({ ctx, today, store, onDone, id, projectId: pid0, onClose }: ScreenProps & { id?: string; projectId?: string | null; onClose: () => void }) {
  const s = ctx.get<RutinaState>('rutina')!;
  const projects = (ctx.get<ProyectosState>('proyectos')?.projects || []).filter((p) => !p.archived);
  const goals = ctx.core.goals;
  const old = id ? s.items.find((i) => i.id === id) : undefined;
  const [kind, setKind] = useState<'habit' | 'event'>(old?.kind || 'habit');
  const [name, setName] = useState(old?.name || '');
  const [days, setDays] = useState<number[]>(old ? daysOn(old, today) : [0, 1, 2, 3, 4, 5, 6]);
  const [date, setDate] = useState(old?.date || today);
  const [time, setTime] = useState(old?.time || '');
  const [auto, setAuto] = useState(old?.auto || '');
  const [qty, setQty] = useState(!!old?.target);
  const [target, setTarget] = useState(String(old?.target || 8));
  const [unit, setUnit] = useState(old?.unit || 'vasos');
  const [projectId, setProjectId] = useState(old ? old.projectId || '' : pid0 || '');
  const [goalId, setGoalId] = useState(old?.goalId || '');
  const [until, setUntil] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const paused = old && old.kind === 'habit' && isPausedNow(old, today);

  const save = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) { setError('Ponle un nombre.'); return; }
    if (kind === 'habit' && !days.length) { setError('Elige al menos un día.'); return; }
    if (kind === 'event' && !date) { setError('Elige la fecha.'); return; }
    let schedule = old?.schedule || (kind === 'habit' ? [{ from: today, days }] : undefined);
    if (old && kind === 'habit' && days.join() !== daysOn(old, today).join()) {
      // Los días nuevos cuentan desde hoy; el pasado queda como estaba (igual que en la v1).
      schedule = [...(old.schedule || [{ from: old.start!, days: old.days || [] }]).filter((x) => x.from < today), { from: today, days }];
    }
    const proj = projects.find((p) => p.id === projectId);
    const t = qty ? Math.max(1, Math.min(9999, Math.round(Number(target) || 1))) : null;
    const item = {
      ...(old || { id: uid(), start: today, end: null, pauses: [] }),
      kind, name: name.trim().slice(0, 60), projectId: projectId || null,
      goalId: proj ? proj.goalId : goalId || null,
      days: kind === 'habit' ? [...days].sort() : [], schedule,
      date: kind === 'event' ? date : undefined, time: time || null,
      target: t, unit: qty ? unit.trim().slice(0, 20) : '', auto: AUTO_SOURCES[auto] ? auto : null,
    };
    viaV1(store, (v1) => upsertItem(v1, item));
    onDone(old ? 'Tarea guardada' : item.auto ? `Tarea creada: se marca sola con ${AUTO_SOURCES[item.auto].name}` : kind === 'habit' ? 'Tarea creada: empieza a contar hoy' : 'Tarea creada');
    closeSheet();
  };
  const pause = () => {
    viaV1(store, (v1) => togglePause(v1, old!.id, today, until || null));
    onDone(paused ? 'Tarea reanudada' : until ? `En pausa hasta el ${shortDate(until)}` : 'Tarea en pausa');
    closeSheet();
  };
  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    viaV1(store, (v1) => removeItem(v1, old!.id, today));
    onDone('Tarea eliminada');
    closeSheet();
  };
  const toggleDay = (d: number) => { setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]); setError(''); };
  const end = old && paused ? pauseEnd(old, today) : null;
  return (
    <Sheet title={old ? 'Editar tarea' : 'Nueva tarea'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        {!old && (
          <div class="seg" role="group" aria-label="Ritmo">
            <button type="button" class={kind === 'habit' ? 'on' : ''} aria-pressed={kind === 'habit'} onClick={() => setKind('habit')}>Se repite</button>
            <button type="button" class={kind === 'event' ? 'on' : ''} aria-pressed={kind === 'event'} onClick={() => setKind('event')}>Una vez</button>
          </div>
        )}
        <label>Nombre
          <input class="input" maxLength={60} autoComplete="off" required value={name} placeholder={kind === 'habit' ? 'Leer 20 páginas' : 'Inscribirme en la carrera'}
            onInput={(e) => { setName(e.currentTarget.value); setError(''); }} autoFocus={!old} />
        </label>
        {kind === 'habit' ? (
          <fieldset>
            <legend>Qué días</legend>
            <div class="daypick">
              {INITIALS.map((d, i) => (
                <button type="button" class={days.includes(i) ? 'on' : ''} aria-pressed={days.includes(i)} aria-label={WEEKDAYS[i]} onClick={() => toggleDay(i)}>{d}</button>
              ))}
            </div>
          </fieldset>
        ) : (
          <label>Fecha<input class="input" type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} required /></label>
        )}
        <label>Hora (opcional)<input class="input" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></label>
        <fieldset>
          <legend>Cómo se cumple</legend>
          <div class="quick">
            {[['', 'A mano'], ...Object.entries(AUTO_SOURCES).map(([k, v]) => [k, v.name])].map(([k, n]) => (
              <button type="button" class={`chipbtn${auto === k ? ' on' : ''}`} aria-pressed={auto === k} onClick={() => setAuto(k)}>{n}</button>
            ))}
          </div>
          <p class="muted" style="margin:6px 0 0">{auto === 'github' ? 'Se marca sola con tus commits en el repositorio del proyecto (o en cualquiera, si no tiene proyecto).' : auto ? `Se marca sola cuando llega una sesión de ${AUTO_SOURCES[auto].name}. Necesita el servidor de Entropía.` : 'La marcas tú: sí o no, o una cantidad.'}</p>
        </fieldset>
        <fieldset>
          <legend>Meta</legend>
          <div class="seg" role="group" aria-label="Meta">
            <button type="button" class={!qty ? 'on' : ''} aria-pressed={!qty} onClick={() => setQty(false)}>Sí / no</button>
            <button type="button" class={qty ? 'on' : ''} aria-pressed={qty} onClick={() => setQty(true)}>Cantidad</button>
          </div>
          {qty && (
            <div class="two" style="margin-top:10px">
              <label>Cantidad<input class="input" type="number" inputMode="numeric" min={1} max={9999} value={target} onInput={(e) => setTarget(e.currentTarget.value)} /></label>
              <label>Unidad<input class="input" maxLength={20} value={unit} onInput={(e) => setUnit(e.currentTarget.value)} /></label>
            </div>
          )}
        </fieldset>
        {projects.length > 0 && (
          <label>Proyecto
            <select class="input" value={projectId} onChange={(e) => setProjectId(e.currentTarget.value)}>
              <option value="">Ninguno: es de mi vida personal</option>
              {projects.map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {!projectId && goals.length > 0 && (
          <label>Objetivo
            <select class="input" value={goalId} onChange={(e) => setGoalId(e.currentTarget.value)}>
              <option value="">Sin objetivo</option>
              {goals.map((g) => <option value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Crear'}</button>
        {old && old.kind === 'habit' && !old.archived && (paused ? (
          <>
            <button type="button" class="btn block" onClick={pause}>Reanudar tarea</button>
            <p class="muted" style="margin:0">{end ? `En pausa hasta el ${shortDate(end)}; después vuelve sola.` : 'En pausa sin fecha de vuelta.'}</p>
          </>
        ) : (
          <div class="two" style="align-items:end">
            <button type="button" class="btn block" onClick={pause}>Pausar tarea</button>
            <label>Hasta (opcional)<input class="input" type="date" min={today} value={until} onInput={(e) => setUntil(e.currentTarget.value)} /></label>
          </div>
        ))}
        {old && <button type="button" class="btn danger block" onClick={remove}>{confirm ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>}
        {old && confirm && <p class="muted" style="margin:0">Si ya tiene días marcados, se archiva: deja de programarse desde hoy y su historial sigue en el mapa.</p>}
      </form>
    </Sheet>
  );
}
