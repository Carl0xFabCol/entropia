import { useState } from 'preact/hooks';
import type { ScreenProps } from '../../core/types';
import { updateModule, uid } from '../../core/state';
import { addDays, MONTHS } from '../../core/dates';
import { Sheet } from '../../ui/Sheet';
import { viaV1 } from '../../core/legacy';
import * as M1 from '../../../../js/money.js';
import * as V1 from '../../../../js/store.js';

const { setCategories, CAT_COLORS: COLORS, OTHER: OTRAS, CAT_MAX } = M1 as any;
const { upsertAsset, deleteAsset } = V1 as any;
import type { ProyectosState } from '../proyectos/logic';
import {
  addMonths, assetSummary, categories, deleteMovement, fmtMoney, monthSummary, parseAmount, upsertMovement,
  type FinanzasState, type Kind, type Movement,
} from './logic';

const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const shortDay = (k: string) => `${Number(k.slice(8, 10))} ${MONTHS[Number(k.slice(5, 7)) - 1].slice(0, 3)}`;

export function FinanzasScreen({ ctx, today, store, onDone }: ScreenProps) {
  const s = ctx.get<FinanzasState>('finanzas')!;
  const [ym, setYm] = useState(today.slice(0, 7));
  const [tab, setTab] = useState<'resumen' | 'movimientos' | 'patrimonio'>('resumen');
  const [sheet, setSheet] = useState<{ id?: string; kind?: Kind } | null>(null);
  const [asset, setAsset] = useState<{ id?: string } | null>(null);
  const [cats2, setCats2] = useState(false);
  const sum = monthSummary(s, ym);
  const top = sum.cats.gasto[0]?.total || 1;
  const cats = categories(s, 'gasto');
  const color = (name: string) => cats.find((c) => c.name === name)?.color || '#A39C93';
  const assets = assetSummary(s);
  const row = (m: Movement) => (
    <button class="mov" onClick={() => setSheet({ id: m.id })} aria-label={`Editar ${m.note || m.category}, ${fmtMoney(m.amount, m.kind)}`}>
      <span class="t">{m.note || m.category}<span class="sub">{m.category} · {shortDay(m.date)}{m.via === 'ia' ? ' · con IA' : ''}</span></span>
      <span class={m.kind === 'ingreso' ? 'in' : ''}>{fmtMoney(m.amount, m.kind)}</span>
    </button>
  );
  return (
    <>
      <div class="seg full" role="tablist" aria-label="Secciones de Finanzas">
          {(['resumen', 'movimientos', 'patrimonio'] as const).map((t) => (
            <button role="tab" aria-selected={tab === t} class={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
      </div>

      <div class="row" style="align-items:center">
        {tab !== 'patrimonio' ? (
          <div class="month">
            <button class="btn" aria-label="Mes anterior" onClick={() => setYm(addMonths(ym, -1))}>‹</button>
            <h2 style="text-transform:capitalize">{monthName(ym)}</h2>
            <button class="btn" aria-label="Mes siguiente" disabled={ym >= today.slice(0, 7)} onClick={() => setYm(addMonths(ym, 1))}>›</button>
          </div>
        ) : <h2>Patrimonio</h2>}
        {tab === 'patrimonio'
          ? <button class="btn primary" onClick={() => setAsset({})}>Añadir</button>
          : <button class="btn primary" onClick={() => setSheet({ kind: 'gasto' })}>Apuntar</button>}
      </div>

      {tab === 'resumen' && (
        <>
          <div class="kpis">
            <div class="card"><span class="muted">Ingresos</span><span class="big">{fmtMoney(sum.ingresos, null, true)}</span></div>
            <div class="card"><span class="muted">Gastos</span><span class="big">{fmtMoney(sum.gastos, null, true)}</span></div>
            <div class="card hi"><span class="muted">Neto</span><span class="big amber">{fmtMoney(sum.balance, sum.balance >= 0 ? 'ingreso' : null, true)}</span></div>
          </div>
          <section class="stack">
            <h2>Gastos por categoría</h2>
            {sum.cats.gasto.length === 0 && <p class="muted">Sin gastos este mes.</p>}
            {sum.cats.gasto.map((c) => (
              <div class="catrow">
                <span class="cn">{c.name}</span>
                <span class="bar"><span style={{ width: `${Math.round((c.total / top) * 100)}%`, background: color(c.name) }} /></span>
                <span class="muted ca">{fmtMoney(c.total, null, true)}</span>
              </div>
            ))}
          </section>
          <section class="stack">
            <h2>Últimos movimientos</h2>
            {sum.list.length === 0 && <p class="muted">Nada apuntado este mes.</p>}
            {sum.list.slice(0, 5).map(row)}
            {sum.list.length > 5 && <button class="btn" onClick={() => setTab('movimientos')}>Ver los {sum.list.length}</button>}
          </section>
        </>
      )}

      {tab === 'movimientos' && (
        <section class="stack">
          {sum.list.length === 0 && <p class="muted">Nada apuntado este mes.</p>}
          {sum.list.map(row)}
        </section>
      )}

      {tab === 'patrimonio' && (
        <>
          <div class="kpis">
            <div class="card"><span class="muted">Activos</span><span class="big">{fmtMoney(assets.activos, null, true)}</span></div>
            <div class="card"><span class="muted">Deudas</span><span class="big">{fmtMoney(assets.deudas, null, true)}</span></div>
            <div class="card hi"><span class="muted">Neto</span><span class="big amber">{fmtMoney(assets.neto, null, true)}</span></div>
          </div>
          <section class="stack">
            {assets.list.length === 0 && <p class="muted">Aún no hay cuentas ni deudas.</p>}
            {assets.list.map((a) => (
              <button class="mov" onClick={() => setAsset({ id: a.id })} aria-label={`Editar ${a.name}`}><span class="t">{a.name}<span class="sub">{a.kind === 'deuda' ? 'Deuda' : a.category}{a.updated ? ` · al ${shortDay(String(a.updated))}` : ''}</span></span><span>{fmtMoney(a.kind === 'deuda' ? -a.value : a.value)}</span></button>
            ))}
          </section>
        </>
      )}

      <button class="btn" style="align-self:flex-start" onClick={() => setCats2(true)}>Categorías</button>
      {asset && <AssetSheet ctx={ctx} today={today} store={store} onDone={onDone} id={asset.id} onClose={() => setAsset(null)} />}
      {cats2 && <CatsSheet ctx={ctx} today={today} store={store} onDone={onDone} onClose={() => setCats2(false)} />}
      {sheet && (
        <MoneySheet ctx={ctx} today={today} store={store} onDone={onDone} id={sheet.id} kind={sheet.kind}
          onClose={() => setSheet(null)} onSaved={(date) => setYm(date.slice(0, 7))} />
      )}
    </>
  );
}

function MoneySheet({ ctx, today, store, onDone, id, kind: k0, onClose, onSaved }: ScreenProps & { id?: string; kind?: Kind; onClose: () => void; onSaved: (date: string) => void }) {
  const s = ctx.get<FinanzasState>('finanzas')!;
  const old = id ? s.money.find((m) => m.id === id) : undefined;
  const projects = (ctx.get<ProyectosState>('proyectos')?.projects || []).filter((p) => !p.archived || p.id === old?.projectId);
  const [kind, setKind] = useState<Kind>(old?.kind || k0 || 'gasto');
  const [amount, setAmount] = useState(old ? (old.amount / 100).toFixed(2).replace('.', ',') : '');
  const [date, setDate] = useState(old?.date || today);
  const [cat, setCat] = useState<Record<Kind, string>>({ gasto: old?.kind === 'gasto' ? old.category : '', ingreso: old?.kind === 'ingreso' ? old.category : '' });
  const [note, setNote] = useState(old?.note || '');
  const [projectId, setProjectId] = useState(old?.projectId || '');
  const [error, setError] = useState('');
  const cats = categories(s, kind);
  const category = cat[kind] || cats[0].name;
  const close = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();

  const save = (e: Event) => {
    e.preventDefault();
    const cents = parseAmount(amount);
    if (!cents) { setError('Escribe un importe, por ejemplo 2,40.'); return; }
    const m: Movement = { ...(old || { id: uid(), at: new Date().toISOString(), via: 'manual' }), kind, amount: cents, date: date || today, category, note, projectId: projectId || null } as Movement;
    store.update((st) => updateModule<FinanzasState>(st, 'finanzas', (f) => upsertMovement(f, m)));
    onSaved(m.date);
    onDone(old ? 'Movimiento guardado' : `${kind === 'gasto' ? 'Gasto' : 'Ingreso'} apuntado: ${fmtMoney(cents, kind)}`);
    close();
  };
  const remove = () => {
    store.update((st) => updateModule<FinanzasState>(st, 'finanzas', (f) => deleteMovement(f, old!.id)));
    onDone('Movimiento eliminado');
    close();
  };
  return (
    <Sheet title={old ? 'Editar movimiento' : 'Apuntar'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <div class="seg" role="group" aria-label="Tipo">
          {(['gasto', 'ingreso'] as const).map((k) => (
            <button type="button" class={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'gasto' ? 'Gasto' : 'Ingreso'}</button>
          ))}
        </div>
        <div class="two">
          <label>Importe (€)
            <input class="input" inputMode="decimal" autoComplete="off" placeholder="2,40" value={amount} onInput={(e) => { setAmount(e.currentTarget.value); setError(''); }} autoFocus required />
          </label>
          <label>Fecha
            <input class="input" type="date" max={today} value={date} onInput={(e) => setDate(e.currentTarget.value)} />
          </label>
        </div>
        <div class="quick">
          <button type="button" class={`chipbtn${date === today ? ' on' : ''}`} onClick={() => setDate(today)}>Hoy</button>
          <button type="button" class={`chipbtn${date === addDays(today, -1) ? ' on' : ''}`} onClick={() => setDate(addDays(today, -1))}>Ayer</button>
        </div>
        <fieldset>
          <legend>Categoría</legend>
          <div class="quick">
            {cats.map((c) => (
              <button type="button" class={`chipbtn${category === c.name ? ' on' : ''}`} aria-pressed={category === c.name} onClick={() => setCat({ ...cat, [kind]: c.name })}>
                <i style={{ background: c.color }} aria-hidden="true" />{c.name}
              </button>
            ))}
          </div>
        </fieldset>
        <label>Concepto (opcional)
          <input class="input" maxLength={80} placeholder="Café" autoComplete="off" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        {projects.length > 0 && (
          <label>Proyecto
            <select class="input" value={projectId} onChange={(e) => setProjectId(e.currentTarget.value)}>
              <option value="">Ninguno</option>
              {projects.map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Apuntar'}</button>
        {old && <button type="button" class="btn danger block" onClick={remove}>Eliminar</button>}
      </form>
    </Sheet>
  );
}

function AssetSheet({ ctx, today, store, onDone, id, onClose }: ScreenProps & { id?: string; onClose: () => void }) {
  const s = ctx.get<FinanzasState>('finanzas')!;
  const old = id ? s.assets.find((a) => a.id === id) : undefined;
  const cats = categories(s, 'patrimonio');
  const [kind, setKind] = useState<'activo' | 'deuda'>(old?.kind === 'deuda' ? 'deuda' : 'activo');
  const [name, setName] = useState(old?.name || '');
  const [value, setValue] = useState(old ? (old.value / 100).toFixed(2).replace('.', ',') : '');
  const [cat, setCat] = useState(old && old.kind !== 'deuda' ? old.category : cats[0].name);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const close = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
  const save = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) { setError('Ponle un nombre.'); return; }
    const raw = value.trim();
    const cents = /^0+([,.]0*)?$/.test(raw) ? 0 : parseAmount(raw);
    if (cents === null) { setError('Escribe el valor, por ejemplo 12.000.'); return; }
    viaV1(store, (v) => upsertAsset(v, { ...(old || { id: uid() }), name: name.trim().slice(0, 60), kind, value: cents, updated: today, category: kind === 'deuda' ? 'Deudas' : cat }));
    onDone(old ? 'Guardado' : 'Añadido al patrimonio');
    close();
  };
  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    viaV1(store, (v) => deleteAsset(v, old!.id));
    onDone('Eliminado del patrimonio');
    close();
  };
  return (
    <Sheet title={old ? 'Editar' : 'Añadir al patrimonio'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <div class="seg" role="group" aria-label="Tipo">
          {(['activo', 'deuda'] as const).map((k) => <button type="button" class={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'activo' ? 'Activo' : 'Deuda'}</button>)}
        </div>
        <label>Nombre<input class="input" maxLength={60} required autoComplete="off" placeholder="Cuenta del banco" value={name} onInput={(e) => { setName(e.currentTarget.value); setError(''); }} autoFocus={!old} /></label>
        <label>Valor actual (€)<input class="input" inputMode="decimal" autoComplete="off" placeholder="12.000" value={value} onInput={(e) => { setValue(e.currentTarget.value); setError(''); }} required /></label>
        {kind === 'activo' ? (
          <fieldset>
            <legend>Categoría</legend>
            <div class="quick">
              {cats.map((c) => <button type="button" class={`chipbtn${cat === c.name ? ' on' : ''}`} aria-pressed={cat === c.name} onClick={() => setCat(c.name)}><i style={{ background: c.color }} aria-hidden="true" />{c.name}</button>)}
            </div>
          </fieldset>
        ) : <p class="muted" style="margin:0">Lo que queda por pagar (hipoteca, préstamo, tarjeta). Resta del patrimonio neto.</p>}
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Añadir'}</button>
        {old && <button type="button" class="btn danger block" onClick={remove}>{confirm ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>}
      </form>
    </Sheet>
  );
}

function CatsSheet({ ctx, store, onDone, onClose }: ScreenProps & { onClose: () => void }) {
  const s = ctx.get<FinanzasState>('finanzas')!;
  const [kind, setKind] = useState<'gasto' | 'ingreso' | 'patrimonio'>('gasto');
  const load = (k: typeof kind) => categories(s, k).map((c) => ({ ...c, old: c.name as string | null }));
  const [rows, setRows] = useState(load('gasto'));
  const pick = (k: typeof kind) => { setKind(k); setRows(load(k)); };
  const set = (i: number, patch: object) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = (e: Event) => {
    e.preventDefault();
    viaV1(store, (v) => setCategories(v, kind, rows));
    onDone('Categorías guardadas');
    setRows(rows.filter((r) => r.name.trim()).map((r) => ({ ...r, name: r.name.trim(), old: r.name.trim() })));
  };
  const nextColor = (c: string) => COLORS[(COLORS.indexOf(c) + 1) % COLORS.length];
  return (
    <Sheet title="Categorías" onClose={onClose}>
      <div class="seg full" role="group" aria-label="Tipo de categoría">
        {(['gasto', 'ingreso', 'patrimonio'] as const).map((k) => <button type="button" class={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => pick(k)}>{k === 'gasto' ? 'Gastos' : k === 'ingreso' ? 'Ingresos' : 'Patrimonio'}</button>)}
      </div>
      <form class="form" onSubmit={save}>
        {rows.map((r, i) => (
          <div class="catedit">
            <button type="button" class="sw" style={{ background: r.color }} aria-label={`Cambiar color de ${r.name || 'la categoría'}`} onClick={() => set(i, { color: nextColor(r.color) })} />
            <input class="input" maxLength={30} value={r.name} readOnly={r.name === OTRAS && r.old === OTRAS} aria-label={`Nombre de la categoría ${i + 1}`} placeholder="Nueva categoría" onInput={(e) => set(i, { name: e.currentTarget.value })} />
            {r.old === OTRAS ? <span class="muted">fija</span> : <button type="button" class="btn" aria-label={`Quitar ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Quitar</button>}
          </div>
        ))}
        {rows.length < CAT_MAX && <button type="button" class="btn" onClick={() => setRows([...rows.slice(0, -1), { name: '', color: COLORS[rows.length % COLORS.length], old: null }, rows[rows.length - 1]])}>+ Añadir categoría</button>}
        <p class="muted" style="margin:0">Toca el color para cambiarlo. Renombrar mueve sus apuntes a la categoría nueva; quitar una pasa sus apuntes a «{OTRAS}».</p>
        <button type="submit" class="btn primary block">Guardar</button>
      </form>
    </Sheet>
  );
}
