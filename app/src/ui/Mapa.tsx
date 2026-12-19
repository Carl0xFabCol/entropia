import { useState } from 'preact/hooks';
import { allModules, getModule } from '../core/registry';
import { isEnabled, makeCtx } from '../core/state';
import { addDays, fromKey, MONTHS, WEEKDAYS, weekday } from '../core/dates';
import { dayCell } from '../core/map';
import type { Ctx, TodayItem } from '../core/types';
import type { Store } from '../core/store';
import { fmtMoney, type FinanzasState } from '../modules/finanzas/logic';
import type { NotasState } from '../modules/notas';
import { canEdit } from '../modules/rutina/logic';
import { cellClass, layerMaxOf } from './MiniMap';
import { Icon, ICONS } from './Icon';
import { Sheet } from './Sheet';

const pad = (n: number) => String(n).padStart(2, '0');
const longDate = (k: string) => `${WEEKDAYS[weekday(k)]} ${fromKey(k).getDate()} de ${MONTHS[Number(k.slice(5, 7)) - 1]} de ${k.slice(0, 4)}`;

/** El mapa del año, mes a mes, con el detalle de cada día. */
export function Mapa({ ctx, today, store, onDone }: { ctx: Ctx; today: string; store: Store; onDone: (msg: string) => void }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [only, setOnly] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const layers = allModules().filter((m) => isEnabled(ctx.state, m.id) && m.dayLayer);
  const keys: string[] = [];
  for (let k = `${year}-01-01`; k <= `${year}-12-31`; k = addDays(k, 1)) keys.push(k);
  const max = layerMaxOf(ctx, keys, today, only);
  const past = keys.filter((k) => k <= today).map((k) => dayCell(ctx, k, today));
  const counted = past.filter((c) => c.kind === 'done');
  const avg = counted.length ? counted.reduce((a, c) => a + c.pct, 0) / counted.length : null;
  const perfect = counted.filter((c) => c.pct >= 1).length;
  return (
    <>
      <div style="display:flex;align-items:center;gap:8px">
        <a href="#/" class="back" aria-label="Volver a Inicio"><Icon d={ICONS.back} color="var(--text)" /></a>
        <h1 style="flex:1;margin:0">Mapa</h1>
        <div class="month">
          <button class="btn" aria-label="Año anterior" onClick={() => setYear(year - 1)}>‹</button>
          <h2>{year}</h2>
          <button class="btn" aria-label="Año siguiente" disabled={year >= Number(today.slice(0, 4))} onClick={() => setYear(year + 1)}>›</button>
        </div>
      </div>
      <div class="quick" role="group" aria-label="Capa del mapa">
        <button class={`chipbtn${!only ? ' on' : ''}`} aria-pressed={!only} onClick={() => setOnly(null)}>Todo</button>
        {layers.map((m) => <button class={`chipbtn${only === m.id ? ' on' : ''}`} aria-pressed={only === m.id} onClick={() => setOnly(m.id)}>{m.name}</button>)}
      </div>
      {!only && (
        <div class="kpis">
          <div class="card hi"><span class="muted">Media</span><span class="big amber">{avg === null ? '—' : `${Math.round(avg * 100)} %`}</span></div>
          <div class="card"><span class="muted">Días al 100 %</span><span class="big">{perfect}</span></div>
          <div class="card"><span class="muted">Días con tareas</span><span class="big">{counted.length}</span></div>
        </div>
      )}
      <div class="year">
        {MONTHS.map((name, mi) => {
          const first = `${year}-${pad(mi + 1)}-01`;
          const days = keys.filter((k) => k.slice(5, 7) === pad(mi + 1));
          return (
            <div class="mon">
              <div class="muted" style="text-transform:capitalize">{name}</div>
              <div class="mgrid">
                {Array.from({ length: weekday(first) }, () => <span />)}
                {days.map((k) => (
                  <button class={cellClass(ctx, k, today, only, max)} aria-label={longDate(k)} onClick={() => setDay(k)} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p class="muted" style="margin:0">Toca un día para ver qué pasó. Sin tareas programadas, el día es de descanso, no un fallo.</p>
      {day && <DaySheet key={day} day={day} ctx={ctx} today={today} store={store} onDone={onDone} onClose={() => setDay(null)} />}
    </>
  );
}

function DaySheet({ day, ctx, today, store, onDone, onClose }: { day: string; ctx: Ctx; today: string; store: Store; onDone: (msg: string) => void; onClose: () => void }) {
  const [, force] = useState(0);
  const live = makeCtx(store.state);
  const mods = allModules().filter((m) => isEnabled(live.state, m.id));
  const items = mods.flatMap((m) => m.today?.(live, day, today) || []);
  const c = dayCell(live, day, today);
  const wins = live.core.log.wins.filter((w) => w.date === day);
  const note = live.get<NotasState>('notas')?.notes[day];
  const money = (live.get<FinanzasState>('finanzas')?.money || []).filter((m) => m.date === day);
  const editable = canEdit(day, today);
  const tap = (it: TodayItem) => {
    const m = getModule(it.moduleId);
    if (!editable || !m?.tap || it.kind === 'auto') return;
    if (store.update((s) => m.tap!(s, it.id, day, today))) { onDone(it.done ? `«${it.text}» desmarcado` : `«${it.text}» actualizado`); force((n) => n + 1); }
  };
  const status = c.kind === 'done' ? `${Math.round(c.pct * 100)} % · ${c.complete} de ${c.scheduled} ${c.scheduled === 1 ? 'tarea' : 'tareas'}`
    : c.kind === 'future' ? `Por venir: ${c.scheduled} ${c.scheduled === 1 ? 'tarea' : 'tareas'}` : day > today ? 'Por venir' : 'Descanso: nada programado';
  return (
    <Sheet title={longDate(day)} onClose={onClose}>
      <p class="muted" style="margin:0;font-size:13px">{status}</p>
      {items.length > 0 && (
        <div class="tasks">
          {items.map((it) => (
            <button class={`task${it.done ? ' done' : ''}`} disabled={!editable || it.kind === 'auto'} onClick={() => tap(it)}>
              <span class={`box${it.done ? ' on' : ''}`}>{it.done && <Icon d={ICONS.check} color="#0E0D0C" size={14} />}</span>
              <span class="t">{it.text}{it.kind === 'count' && <span class="sub">{it.value || 0} de {it.target} {it.unit}</span>}</span>
              <span class="chip">{getModule(it.moduleId)?.name}</span>
            </button>
          ))}
        </div>
      )}
      {wins.length > 0 && <div class="stack"><div class="eyebrow">Logros</div>{wins.map((w) => <div style="font-size:14px">{w.text}</div>)}</div>}
      {money.length > 0 && <div class="stack"><div class="eyebrow">Dinero</div>{money.map((m) => <div class="row" style="font-size:14px"><span>{m.note || m.category}</span><span class={m.kind === 'ingreso' ? 'amber' : ''}>{fmtMoney(m.amount, m.kind)}</span></div>)}</div>}
      {note && <div class="stack"><div class="eyebrow">Nota</div><p style="margin:0;font-size:14px">{note}</p></div>}
      {!items.length && !wins.length && !money.length && !note && <p class="muted" style="margin:0">Nada apuntado este día.</p>}
      {!editable && items.length > 0 && day < today && <p class="muted" style="margin:0">Solo se marcan hoy y ayer, para que el mapa cuente lo que de verdad pasó.</p>}
    </Sheet>
  );
}
