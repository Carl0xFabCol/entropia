import { useMemo, useState } from 'preact/hooks';
import type { ScreenProps, Win } from '../../core/types';
import { viaV1 } from '../../core/legacy';
import { toV1, uid } from '../../core/state';
import { addDays } from '../../core/dates';
import { Sheet } from '../../ui/Sheet';
import { Icon, ICONS } from '../../ui/Icon';
import * as V1 from '../../../../js/store.js';
import * as L1 from '../../../../js/logic.js';
import { ItemSheet, scheduleText, shortDate } from '../rutina/Screen';
import type { RutinaState } from '../rutina/logic';
import { cleanRepo, reposOf, type Milestone, type Project, type ProyectosState } from './logic';

// Reglas de la v1 (js/store.js y js/logic.js), compartidas con la versión anterior.
const {
  upsertProject, deleteProject, upsertMilestone, toggleMilestone, deleteMilestone,
  addWin, deleteWin, upsertGoal, deleteGoal, WIN_MAX, WIN_SOURCES,
} = V1 as any;
const { PALETTES, GOAL_COLORS, projectLastActivity, daysSince, STALE_DAYS } = L1 as any;
const closeSheet = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
const goalColor = (c?: string) => (PALETTES[c || ''] || PALETTES.ambar).steps[4];

type SheetState =
  | { type: 'project'; id?: string; goalId?: string }
  | { type: 'milestone'; id?: string; projectId: string }
  | { type: 'win'; projectId?: string; id?: string }
  | { type: 'goal'; id?: string }
  | { type: 'item'; id?: string; projectId?: string };

export function ProyectosScreen(props: ScreenProps) {
  const { ctx, today, store, onDone } = props;
  const s = ctx.get<ProyectosState>('proyectos')!;
  const rutina = ctx.get<RutinaState>('rutina');
  const [tab, setTab] = useState<'proyectos' | 'logros' | 'objetivos'>('proyectos');
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const v1 = useMemo(() => toV1(ctx.state), [ctx.state]);
  const goals = ctx.core.goals;
  const active = s.projects.filter((p) => !p.archived);
  const archived = s.projects.filter((p) => p.archived);

  const activity = (p: Project) => {
    const last = projectLastActivity(v1, p.id);
    const d = daysSince(last || p.created || null, today);
    if (!last && (d === null || d < STALE_DAYS)) return { text: 'Sin actividad todavía', stale: false };
    if (d === 0) return { text: 'Activo hoy', stale: false };
    if (d === 1) return { text: 'Activo ayer', stale: false };
    return { text: d >= STALE_DAYS ? `Parado ${d} días` : `Activo hace ${d} días`, stale: d >= STALE_DAYS };
  };
  const toggleMs = (m: Milestone) => {
    viaV1(store, (x) => toggleMilestone(x, m.id, today));
    onDone(m.done ? `Hito «${m.name}» abierto otra vez` : `Hito «${m.name}» cerrado`);
  };

  const projectCard = (p: Project) => {
    const act = activity(p);
    const goal = goals.find((g) => g.id === p.goalId);
    const ms = s.milestones.filter((m) => m.projectId === p.id)
      .sort((a, b) => Number(!!a.done) - Number(!!b.done) || String(a.date || '9999').localeCompare(String(b.date || '9999')));
    const items = (rutina?.items || []).filter((i) => !i.archived && i.projectId === p.id);
    const links = Object.entries(p.links || {}).filter(([k, u]) => k !== 'repo' && /^(https?:|obsidian:)/i.test(u || ''));
    return (
      <section class="card stack">
        <div class="row" style="align-items:center">
          <button class="pname" onClick={() => setSheet({ type: 'project', id: p.id })} aria-label={`Editar ${p.name}`}>
            {goal && <i class="dot" style={{ background: goalColor(goal.color) }} aria-hidden="true" />}{p.name}
          </button>
          <span class={`muted${act.stale ? ' stale' : ''}`}>{act.text}</span>
        </div>
        {(reposOf(p).length > 0 || links.length > 0) && (
          <div class="quick">
            {reposOf(p).map((r) => <a class="chip" href={`https://github.com/${r}`} target="_blank" rel="noopener">{r.split('/')[1]}</a>)}
            {links.map(([k, u]) => <a class="chip" href={u} target="_blank" rel="noopener">{k === 'obsidian' ? 'Obsidian' : k === 'claude' ? 'Claude' : 'Enlace'}</a>)}
          </div>
        )}
        {ms.map((m) => (
          <div class={`ms${m.done ? ' done' : ''}`}>
            <button class={`box${m.done ? ' on' : ''}`} aria-pressed={!!m.done} aria-label={`${m.done ? 'Volver a abrir' : 'Cerrar'} el hito «${m.name}»`} onClick={() => toggleMs(m)}>
              {m.done && <Icon d={ICONS.check} color="#0E0D0C" size={14} />}
            </button>
            <button class="t" onClick={() => setSheet({ type: 'milestone', id: m.id, projectId: p.id })}>{m.name}</button>
            <span class="muted">{m.done ? `Hecho ${shortDate(m.done)}` : m.date ? shortDate(m.date) : ''}</span>
          </div>
        ))}
        {items.map((it) => (
          <button class="mov" onClick={() => setSheet({ type: 'item', id: it.id })}>
            <span class="t">{it.name}<span class="sub">{scheduleText(it, today)}{it.auto ? ' · sola' : ''}</span></span>
          </button>
        ))}
        <div class="quick">
          <button class="chipbtn" onClick={() => setSheet({ type: 'milestone', projectId: p.id })}>+ Hito</button>
          <button class="chipbtn" onClick={() => setSheet({ type: 'item', projectId: p.id })}>+ Tarea</button>
          <button class="chipbtn" onClick={() => setSheet({ type: 'win', projectId: p.id })}>+ Logro</button>
        </div>
      </section>
    );
  };

  return (
    <>
      <div class="seg full" role="tablist" aria-label="Secciones de Proyectos">
        {(['proyectos', 'logros', 'objetivos'] as const).map((t) => (
          <button role="tab" aria-selected={tab === t} class={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      {tab === 'proyectos' && (
        <>
          <div class="row" style="align-items:center">
            <h2>{active.length ? `${active.length} ${active.length === 1 ? 'proyecto activo' : 'proyectos activos'}` : 'Proyectos'}</h2>
            <button class="btn primary" onClick={() => setSheet({ type: 'project' })}>Nuevo</button>
          </div>
          {active.length === 0 && <p class="muted">Un proyecto tiene hitos, tareas, logros y sus repositorios de GitHub.</p>}
          {active.map(projectCard)}
          {archived.length > 0 && (
            <details class="stack">
              <summary class="eyebrow">Archivados ({archived.length})</summary>
              {archived.map((p) => <button class="mov" onClick={() => setSheet({ type: 'project', id: p.id })}><span class="t">{p.name}</span></button>)}
            </details>
          )}
        </>
      )}

      {tab === 'logros' && <Logros {...props} onOpen={(w) => setSheet({ type: 'win', id: w.id })} onNew={() => setSheet({ type: 'win' })} />}

      {tab === 'objetivos' && (
        <>
          <div class="row" style="align-items:center">
            <h2>Objetivos</h2>
            <button class="btn primary" onClick={() => setSheet({ type: 'goal' })}>Nuevo</button>
          </div>
          {goals.length === 0 && <p class="muted">Un objetivo agrupa proyectos y tareas, y tiene su propio color en el mapa.</p>}
          {goals.map((g) => {
            const np = active.filter((p) => p.goalId === g.id).length;
            const nt = (rutina?.items || []).filter((i) => !i.archived && i.goalId === g.id).length;
            return (
              <button class="mov" onClick={() => setSheet({ type: 'goal', id: g.id })}>
                <span class="t"><i class="dot" style={{ background: goalColor(g.color) }} aria-hidden="true" />{g.name}
                  <span class="sub">{[g.deadline ? `Hasta el ${shortDate(String(g.deadline))}` : '', `${np} ${np === 1 ? 'proyecto' : 'proyectos'}`, `${nt} ${nt === 1 ? 'tarea' : 'tareas'}`].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            );
          })}
        </>
      )}

      {sheet?.type === 'project' && <ProjectSheet {...props} id={sheet.id} onClose={() => setSheet(null)} />}
      {sheet?.type === 'milestone' && <MilestoneSheet {...props} id={sheet.id} projectId={sheet.projectId} onClose={() => setSheet(null)} />}
      {sheet?.type === 'win' && <WinSheet {...props} id={sheet.id} projectId={sheet.projectId} onClose={() => setSheet(null)} />}
      {sheet?.type === 'goal' && <GoalSheet {...props} id={sheet.id} onClose={() => setSheet(null)} />}
      {sheet?.type === 'item' && <ItemSheet {...props} id={sheet.id} projectId={sheet.projectId} onClose={() => setSheet(null)} />}
    </>
  );
}

function Logros({ ctx, today, onOpen, onNew }: ScreenProps & { onOpen: (w: Win) => void; onNew: () => void }) {
  const [n, setN] = useState(40);
  const projects = ctx.get<ProyectosState>('proyectos')!.projects;
  const wins = [...ctx.core.log.wins].sort((a, b) => (a.date === b.date ? String(b.at || '').localeCompare(String(a.at || '')) : a.date < b.date ? 1 : -1));
  let lastDay = '';
  return (
    <>
      <div class="row" style="align-items:center">
        <h2>Logros</h2>
        <button class="btn primary" onClick={onNew}>Apuntar</button>
      </div>
      <p class="muted" style="margin:0">Lo que conseguiste fuera de lo programado. No cambia el color del día; se ve en la capa de Proyectos.</p>
      {wins.length === 0 && <p class="muted">Aún no hay logros.</p>}
      <section class="stack">
        {wins.slice(0, n).map((w) => {
          const head = w.date !== lastDay ? (lastDay = w.date) : null;
          const proj = projects.find((p) => p.id === w.projectId);
          return (
            <>
              {head && <div class="eyebrow">{w.date === today ? 'Hoy' : w.date === addDays(today, -1) ? 'Ayer' : shortDate(w.date)}</div>}
              <button class="mov" onClick={() => onOpen(w)}>
                <span class="t">{w.text}<span class="sub">{[proj?.name, WIN_SOURCES[w.source] && w.source !== 'manual' ? WIN_SOURCES[w.source] : ''].filter(Boolean).join(' · ')}</span></span>
              </button>
            </>
          );
        })}
        {wins.length > n && <button class="btn" onClick={() => setN(n + 60)}>Ver más</button>}
      </section>
    </>
  );
}

function ProjectSheet({ ctx, today, store, onDone, id, onClose }: ScreenProps & { id?: string; onClose: () => void }) {
  const s = ctx.get<ProyectosState>('proyectos')!;
  const old = id ? s.projects.find((p) => p.id === id) : undefined;
  const [name, setName] = useState(old?.name || '');
  const [goalId, setGoalId] = useState(old?.goalId || '');
  const [repos, setRepos] = useState(old ? reposOf(old).join('\n') : '');
  const [obsidian, setObsidian] = useState(old?.links?.obsidian || '');
  const [claude, setClaude] = useState(old?.links?.claude || '');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const save = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) { setError('Ponle un nombre.'); return; }
    const raw = repos.split(/[\s,]+/).filter(Boolean);
    const bad = raw.find((v) => !cleanRepo(v));
    if (bad) { setError(`No entiendo «${bad}». Escribe dueño/repo o el enlace de GitHub.`); return; }
    const links: Record<string, string> = {};
    if (obsidian.trim()) links.obsidian = obsidian.trim();
    if (claude.trim()) links.claude = claude.trim();
    const p = { ...(old || { id: uid(), created: today }), name: name.trim().slice(0, 60), goalId: goalId || null, links, repos: reposOf({ repos: raw } as any) };
    viaV1(store, (x) => upsertProject(x, p));
    onDone(old ? 'Proyecto guardado' : 'Proyecto creado: añádele hitos y tareas');
    closeSheet();
  };
  const archive = () => {
    viaV1(store, (x) => upsertProject(x, { ...x.projects.find((p: any) => p.id === old!.id), archived: !old!.archived }));
    onDone(old!.archived ? 'Proyecto reactivado' : 'Proyecto archivado');
    closeSheet();
  };
  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    viaV1(store, (x) => deleteProject(x, old!.id));
    onDone('Proyecto eliminado');
    closeSheet();
  };
  return (
    <Sheet title={old ? 'Editar proyecto' : 'Nuevo proyecto'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>Nombre<input class="input" maxLength={60} required autoComplete="off" placeholder="Mi SaaS" value={name} onInput={(e) => { setName(e.currentTarget.value); setError(''); }} autoFocus={!old} /></label>
        {ctx.core.goals.length > 0 && (
          <label>Objetivo
            <select class="input" value={goalId} onChange={(e) => setGoalId(e.currentTarget.value)}>
              <option value="">Sin objetivo</option>
              {ctx.core.goals.map((g) => <option value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}
        <label>Repositorios de GitHub
          <textarea class="input area" rows={2} spellcheck={false} placeholder="dueño/repo (uno por línea)" value={repos} onInput={(e) => { setRepos(e.currentTarget.value); setError(''); }} />
        </label>
        <label>Nota o carpeta de Obsidian (opcional)<input class="input" type="url" inputMode="url" placeholder="obsidian://open?vault=…" value={obsidian} onInput={(e) => setObsidian(e.currentTarget.value)} /></label>
        <label>Proyecto o sesión de Claude (opcional)<input class="input" type="url" inputMode="url" placeholder="https://claude.ai/…" value={claude} onInput={(e) => setClaude(e.currentTarget.value)} /></label>
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Crear proyecto'}</button>
        {old && <button type="button" class="btn block" onClick={archive}>{old.archived ? 'Reactivar proyecto' : 'Archivar proyecto'}</button>}
        {old && <button type="button" class="btn danger block" onClick={remove}>{confirm ? 'Toca otra vez: se borran sus hitos' : 'Eliminar proyecto'}</button>}
      </form>
    </Sheet>
  );
}

function MilestoneSheet({ ctx, store, onDone, id, projectId, onClose }: ScreenProps & { id?: string; projectId: string; onClose: () => void }) {
  const s = ctx.get<ProyectosState>('proyectos')!;
  const old = id ? s.milestones.find((m) => m.id === id) : undefined;
  const proj = s.projects.find((p) => p.id === (old?.projectId || projectId));
  const [name, setName] = useState(old?.name || '');
  const [date, setDate] = useState(old?.date || '');
  const save = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    viaV1(store, (x) => upsertMilestone(x, { ...(old || { id: uid(), projectId, done: null }), name: name.trim().slice(0, 80), date: date || null }));
    onDone(old ? 'Hito guardado' : 'Hito creado');
    closeSheet();
  };
  const remove = () => { viaV1(store, (x) => deleteMilestone(x, old!.id)); onDone('Hito eliminado'); closeSheet(); };
  return (
    <Sheet title={old ? 'Editar hito' : `Nuevo hito${proj ? ` en ${proj.name}` : ''}`} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>Hito<input class="input" maxLength={80} required autoComplete="off" placeholder="Publicar la versión 1" value={name} onInput={(e) => setName(e.currentTarget.value)} autoFocus={!old} /></label>
        <label>Fecha objetivo (opcional)<input class="input" type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} /></label>
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Crear hito'}</button>
        {old && <button type="button" class="btn danger block" onClick={remove}>Eliminar hito</button>}
      </form>
    </Sheet>
  );
}

function WinSheet({ ctx, today, store, onDone, id, projectId, onClose }: ScreenProps & { id?: string; projectId?: string; onClose: () => void }) {
  const old = id ? ctx.core.log.wins.find((w) => w.id === id) : undefined;
  const projects = ctx.get<ProyectosState>('proyectos')!.projects.filter((p) => !p.archived);
  const [text, setText] = useState('');
  const [day, setDay] = useState(today);
  const [pid, setPid] = useState(projectId || '');
  if (old) {
    const proj = ctx.get<ProyectosState>('proyectos')!.projects.find((p) => p.id === old.projectId);
    return (
      <Sheet title="Logro" onClose={onClose}>
        <p style="margin:0">{old.text}</p>
        <p class="muted" style="margin:0">{[shortDate(old.date), proj?.name, WIN_SOURCES[old.source]].filter(Boolean).join(' · ')}</p>
        {typeof old.url === 'string' && /^https:\/\//.test(old.url) && <a href={old.url} target="_blank" rel="noopener">Abrir en GitHub</a>}
        <button type="button" class="btn danger block" onClick={() => { viaV1(store, (x) => deleteWin(x, old.id)); onDone('Logro eliminado'); closeSheet(); }}>Eliminar logro</button>
      </Sheet>
    );
  }
  const save = (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    viaV1(store, (x) => addWin(x, { date: day, text, projectId: pid || null, source: 'manual' }));
    onDone('Logro apuntado');
    closeSheet();
  };
  return (
    <Sheet title="Apuntar logro" onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>Qué has conseguido<input class="input" maxLength={WIN_MAX} required autoComplete="off" placeholder="Publicada la vista Semana" value={text} onInput={(e) => setText(e.currentTarget.value)} autoFocus /></label>
        <div class="seg" role="group" aria-label="Día">
          <button type="button" class={day === today ? 'on' : ''} aria-pressed={day === today} onClick={() => setDay(today)}>Hoy</button>
          <button type="button" class={day !== today ? 'on' : ''} aria-pressed={day !== today} onClick={() => setDay(addDays(today, -1))}>Ayer</button>
        </div>
        {projects.length > 0 && (
          <label>Proyecto
            <select class="input" value={pid} onChange={(e) => setPid(e.currentTarget.value)}>
              <option value="">Ninguno</option>
              {projects.map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <button type="submit" class="btn primary block">Apuntar</button>
      </form>
    </Sheet>
  );
}

function GoalSheet({ ctx, store, onDone, id, onClose }: ScreenProps & { id?: string; onClose: () => void }) {
  const old = id ? ctx.core.goals.find((g) => g.id === id) : undefined;
  const [name, setName] = useState(old?.name || '');
  const [color, setColor] = useState<string>(old?.color || GOAL_COLORS[ctx.core.goals.length % GOAL_COLORS.length]);
  const [deadline, setDeadline] = useState(String(old?.deadline || ''));
  const [confirm, setConfirm] = useState(false);
  const save = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    viaV1(store, (x) => upsertGoal(x, { ...(old || {}), id: old?.id || uid(), name: name.trim().slice(0, 60), color, deadline: deadline || null }));
    onDone(old ? 'Objetivo guardado' : 'Objetivo creado');
    closeSheet();
  };
  const remove = () => {
    if (!confirm) { setConfirm(true); return; }
    viaV1(store, (x) => deleteGoal(x, old!.id));
    onDone('Objetivo eliminado');
    closeSheet();
  };
  return (
    <Sheet title={old ? 'Editar objetivo' : 'Nuevo objetivo'} onClose={onClose}>
      <form class="form" onSubmit={save}>
        <label>Nombre<input class="input" maxLength={60} required autoComplete="off" placeholder="Correr una media maratón" value={name} onInput={(e) => setName(e.currentTarget.value)} autoFocus={!old} /></label>
        <fieldset>
          <legend>Color</legend>
          <div class="quick">
            {GOAL_COLORS.map((c: string) => (
              <button type="button" class={`chipbtn${color === c ? ' on' : ''}`} aria-pressed={color === c} onClick={() => setColor(c)}>
                <i style={{ background: PALETTES[c].steps[4] }} aria-hidden="true" />{PALETTES[c].name}
              </button>
            ))}
          </div>
        </fieldset>
        <label>Fecha límite (opcional)<input class="input" type="date" value={deadline} onInput={(e) => setDeadline(e.currentTarget.value)} /></label>
        <button type="submit" class="btn primary block">{old ? 'Guardar' : 'Crear objetivo'}</button>
        {old && <button type="button" class="btn danger block" onClick={remove}>{confirm ? 'Toca otra vez: sus tareas y proyectos quedan sin objetivo' : 'Eliminar objetivo'}</button>}
      </form>
    </Sheet>
  );
}
