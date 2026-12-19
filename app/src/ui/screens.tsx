import { allModules, getModule } from '../core/registry';
import { isEnabled, setEnabled } from '../core/state';
import { shortLongDate } from '../core/dates';
import { dayCell } from '../core/map';
import type { Ctx } from '../core/types';
import type { Store } from '../core/store';
import { MiniMap } from './MiniMap';
import { Icon, ICONS } from './Icon';

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

export function Inicio({ ctx, today }: { ctx: Ctx; today: string }) {
  const mods = allModules().filter((m) => isEnabled(ctx.state, m.id));
  const items = mods.flatMap((m) => m.today?.(ctx, today) || []);
  const cell = dayCell(ctx, today, today);
  const name = (id: string) => getModule(id)?.name || id;
  return (
    <>
      <div>
        <div class="eyebrow">{shortLongDate(today)}</div>
        <h1>{greeting()}</h1>
      </div>
      <div class="card">
        <div class="row">
          <h2>Últimas 18 semanas</h2>
          <span class="muted">{cell.scheduled ? `Hoy ${cell.complete} de ${cell.scheduled} · ${Math.round(cell.pct * 100)} %` : 'Hoy descansas'}</span>
        </div>
        <MiniMap ctx={ctx} today={today} />
      </div>
      <section class="tasks" aria-labelledby="hoy">
        <div class="row"><h2 id="hoy">Lo que toca hoy</h2><span class="muted">de todos tus módulos</span></div>
        {items.length === 0 && <p class="muted">Nada programado hoy. También cuenta.</p>}
        {items.map((it) => (
          <div class={`task${it.done ? ' done' : ''}`}>
            <span class={`box${it.done ? ' on' : ''}`}>{it.done && <Icon d={ICONS.check} color="#0E0D0C" size={14} />}</span>
            <span class="t">{it.text}{it.progress > 0 && it.progress < 1 ? ` · ${Math.round(it.progress * 100)} %` : ''}</span>
            <span class="chip">{name(it.moduleId)}</span>
          </div>
        ))}
      </section>
      <div class="grid2">
        {mods.filter((m) => m.Widget).map((m) => {
          const W = m.Widget!;
          return <a href={`#/m/${m.id}`} class="card widget"><W ctx={ctx} today={today} /></a>;
        })}
      </div>
    </>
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
        <h1>Módulos</h1>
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

export function ModuleScreen({ id, ctx, store, today }: { id: string; ctx: Ctx; store: Store; today: string }) {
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
      <div class="card">
        <h2>{m.id === 'rutina' ? 'Cumplimiento' : 'Capa del mapa'}</h2>
        <span class="muted">{m.id === 'rutina' ? 'Lo programado y lo cumplido cada día' : 'Días con actividad de este módulo'}</span>
        <MiniMap ctx={ctx} today={today} only={id} />
      </div>
      {S ? <S ctx={ctx} today={today} /> : <p class="preview">La pantalla completa de {m.name} llega en la fase 2. Mientras, está en la <a href="./antigua/">versión anterior</a>.</p>}
    </>
  );
}
