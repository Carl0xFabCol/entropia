import { useEffect, useState } from 'preact/hooks';
import type { Ctx, ScreenProps } from '../../core/types';
import { addDays, mondayOf } from '../../core/dates';
import { connections, TOOL_NAMES } from '../../sync/connections';
import { relTime, useConn } from '../../ui/Cuenta';
import { SessionsSheet } from '../../ui/Conexiones';
import { Sheet } from '../../ui/Sheet';
import * as P1 from '../../../../js/panel.js';
import * as G1 from '../../../../js/github.js';
import * as K1 from '../../../../js/ai-keys.js';

const P = P1 as any; const G = G1 as any;
const { loadAi, currentPick } = K1 as any;
type Tab = 'github' | 'agentes' | 'noticias' | 'conexiones';
const TABS: [Tab, string][] = [['github', 'GitHub'], ['agentes', 'Agentes'], ['noticias', 'Noticias'], ['conexiones', 'Conexiones']];

// Caché de lo que se trae de internet (clave entropia:panel, fuera de la copia), compartida por las pantallas.
let cache = P.loadPanelCache();
const busy = { gh: false, news: false };
const subs = new Set<() => void>();
const changed = () => { P.savePanelCache(cache); for (const f of subs) f(); };
function usePanel() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
}
const old = (at: string | undefined, h: number) => !at || Date.now() - Date.parse(at) > h * 3600e3;
const ghWho = () => connections()?.gh.login || cache.ghUser || '';
const ghReady = () => !!(connections()?.gh.token || ghWho());

async function runGithub(quiet = true, toast?: (m: string) => void) {
  const conn = connections();
  if (busy.gh || !ghReady() || !conn) return;
  if (!navigator.onLine) { if (!quiet) toast?.('Sin conexión'); return; }
  busy.gh = true; changed();
  try {
    if (conn.gh.token && !conn.gh.login) { try { conn.gh = { ...conn.gh, login: await G.whoAmI(conn.gh.token) }; G.saveGithub(conn.gh); } catch { /* lo dirá la consulta */ } }
    const repos = await P.fetchRecentRepos({ token: conn.gh.token, login: conn.gh.login, user: cache.ghUser });
    cache = { ...cache, github: { at: new Date().toISOString(), error: null, repos, who: ghWho() } };
  } catch (err: any) {
    cache = { ...cache, github: { ...cache.github, at: new Date().toISOString(), error: err.message || 'No se pudo hablar con GitHub.' } };
    if (!quiet) toast?.(cache.github.error);
  } finally { busy.gh = false; changed(); }
}

async function runNews(ctx: Ctx, quiet = true, toast?: (m: string) => void) {
  const cfg = P.panelConfig(ctx.core.settings).news;
  if (busy.news || !cfg.topics.length || !Object.values(cfg.sources).some(Boolean)) return;
  if (!navigator.onLine) { if (!quiet) toast?.('Sin conexión'); return; }
  busy.news = true; changed();
  try {
    const items = await P.fetchNews(cfg);
    cache = { ...cache, news: { at: new Date().toISOString(), error: null, items, key: P.newsKey(cfg) } };
  } catch (err: any) {
    cache = { ...cache, news: { ...cache.news, at: new Date().toISOString(), error: err.message } };
    if (!quiet) toast?.(err.message);
  } finally { busy.news = false; changed(); }
}

/** Al abrir el panel se refresca lo caducado (GitHub cada hora, noticias cada 3 h, sesiones cada 6 min). */
function maybeRefresh(ctx: Ctx) {
  if (!navigator.onLine) return;
  if (ghReady() && (old(cache.github.at, 1) || cache.github.who !== ghWho())) runGithub();
  const cfg = P.panelConfig(ctx.core.settings).news;
  if (old(cache.news.at, 3) || cache.news.key !== P.newsKey(cfg)) runNews(ctx);
  const conn = connections();
  if (conn?.remoteOn() && old(conn.remote.at, 0.1)) conn.syncRemote();
}

function Heat({ heat, weeks, today }: { heat: Record<string, number>; weeks: number; today: string }) {
  const start = addDays(mondayOf(today), -(weeks - 1) * 7);
  return (
    <div class="map" role="img" aria-label={`Commits por día de las últimas ${weeks} semanas`}>
      {Array.from({ length: weeks }, (_, w) => (
        <div class="w">{Array.from({ length: 7 }, (_, d) => {
          const k = addDays(start, w * 7 + d);
          return <div class={k > today ? 'cell none' : `cell l${P.heatLevel(heat[k] || 0)}`} title={`${k}: ${heat[k] || 0}`} />;
        })}</div>
      ))}
    </div>
  );
}

export function PanelWidget({ today }: { ctx: Ctx; today: string }) {
  usePanel();
  const conn = connections();
  const s = P.repoStats(cache.github.repos || [], today);
  const a = conn?.remoteOn() ? P.agentStats(conn.remote.sessions, { today }) : null;
  return (
    <>
      <span class="muted">Panel</span>
      <span class="big">{cache.github.repos ? `${s.week} commits` : a ? `${a.count} sesiones` : 'GitHub y agentes'}</span>
      <span class="muted">{cache.github.repos ? `esta semana${a ? ` · ${a.count} ${a.count === 1 ? 'sesión' : 'sesiones'} hoy` : ''}` : a ? `de agentes hoy · ${P.shortTokens(a.tokens)} tokens` : 'noticias y conexiones'}</span>
    </>
  );
}

export function PanelScreen({ ctx, today, store, onDone }: ScreenProps) {
  usePanel();
  const conn = connections()!;
  useConn(conn);
  const [tab, setTab] = useState<Tab>('github');
  useEffect(() => maybeRefresh(ctx), []);
  return (
    <>
      <div class="seg full" role="tablist" aria-label="Secciones del panel">
        {TABS.map(([t, n]) => <button role="tab" aria-selected={tab === t} class={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{n}</button>)}
      </div>
      {tab === 'github' && <GithubTab today={today} onDone={onDone} />}
      {tab === 'agentes' && <AgentesTab ctx={ctx} today={today} />}
      {tab === 'noticias' && <NoticiasTab ctx={ctx} store={store} onDone={onDone} />}
      {tab === 'conexiones' && <ConexionesTab ctx={ctx} />}
    </>
  );
}

function GithubTab({ today, onDone }: { today: string; onDone: (m: string) => void }) {
  const [user, setUser] = useState('');
  const g = cache.github;
  if (!ghReady()) {
    return (
      <section class="card stack">
        <p style="margin:0;font-size:14px">Pon tu usuario de GitHub para ver tus repos públicos con más actividad. Para los privados, conecta GitHub en Ajustes.</p>
        <form class="form" onSubmit={(e) => {
          e.preventDefault();
          const u = P.cleanGhUser(user);
          if (!u) { onDone('Ese usuario de GitHub no parece válido'); return; }
          cache = { ...cache, ghUser: u, github: {} }; changed(); runGithub(false, onDone);
        }}>
          <input class="input" placeholder="Tu usuario de GitHub" aria-label="Usuario de GitHub" autoComplete="off" autoCapitalize="off" spellcheck={false} value={user} onInput={(e) => setUser(e.currentTarget.value)} required />
          <button type="submit" class="btn primary block">Ver mis repos</button>
        </form>
        <a class="btn" href="#/ajustes">Conectar GitHub en Ajustes</a>
      </section>
    );
  }
  const s = P.repoStats(g.repos || [], today);
  return (
    <>
      <div class="row" style="align-items:center">
        <span class="muted">{ghWho() ? `@${ghWho()} · ` : ''}{busy.gh ? 'Actualizando…' : g.at ? `Actualizado ${relTime(g.at)}` : ''}{g.error ? ` · ${g.error}` : ''}</span>
        <button class="btn" disabled={busy.gh} onClick={() => runGithub(false, onDone)}>Actualizar</button>
      </div>
      {!g.repos ? <p class="muted">{busy.gh ? 'Trayendo tus repos…' : 'Aún sin datos.'}</p> : (
        <>
          <div class="kpis">
            <div class="card hi"><span class="muted">7 días</span><span class="big amber">{s.week}</span></div>
            <div class="card"><span class="muted">{s.active === 1 ? 'Repo activo' : 'Repos activos'}</span><span class="big">{s.active}</span></div>
            <div class="card"><span class="muted">12 semanas</span><span class="big">{s.total}</span></div>
          </div>
          <div class="card"><Heat heat={s.heat} weeks={12} today={today} /></div>
          <div class="row"><h2>Repos recientes</h2><span class="muted">por commits de la semana</span></div>
          {s.repos.length === 0 && <p class="muted">Ningún repo con commits tuyos en las últimas 12 semanas.</p>}
          {s.repos.map((r: any) => {
            const max = Math.max(1, ...r.spark);
            return (
              <a class="mov" href={r.url} target="_blank" rel="noopener noreferrer" style="color:var(--text)">
                <span class="t">{r.name}<span class="sub">{[r.private ? 'Privado' : 'Público', r.language, relTime(r.pushedAt)].filter(Boolean).join(' · ')}</span></span>
                <span class="spark" aria-hidden="true">{r.spark.map((v: number) => <i style={{ height: `${v ? Math.max(3, Math.round((v / max) * 24)) : 2}px` }} />)}</span>
                <span style="text-align:right;min-width:48px"><b>{r.week}</b><span class="sub">{r.week === 1 ? 'commit' : 'commits'}</span></span>
              </a>
            );
          })}
          {!connections()?.gh.token && <p class="muted">Sin token solo se ven los repos públicos.</p>}
        </>
      )}
    </>
  );
}

function AgentesTab({ ctx, today }: { ctx: Ctx; today: string }) {
  const conn = connections()!;
  const [days, setDays] = useState(1);
  const [filter, setFilter] = useState<'todas' | 'proyecto' | 'libres'>('todas');
  const [msgs, setMsgs] = useState(false);
  if (!conn.remoteOn()) {
    return (
      <section class="card stack">
        <p style="margin:0;font-size:14px">Las sesiones de Claude Code y Codex llegan a través del servidor de Entropía: proyecto, duración, tokens y lo último que hicieron.</p>
        <a class="btn primary" href="#/ajustes">Conectar el servidor o entrar</a>
      </section>
    );
  }
  const projects = (ctx.get<any>('proyectos')?.projects || []) as any[];
  const where = (s: any) => projects.find((p) => p.id === s.projectId)?.name || s.projectName || (s.repo ? s.repo.split('/').pop() : null) || (s.cwd ? s.cwd.split(/[\\/]/).pop() : 'sesión libre');
  const a = P.agentStats(conn.remote.sessions, { today, days });
  const list = a.list.filter((s: any) => filter === 'todas' || (filter === 'libres' ? !s.projectId : !!s.projectId));
  const act = a.active;
  const tools = Object.entries(a.byTool as Record<string, number>).sort((x, y) => y[1] - x[1]);
  return (
    <>
      <div class="row" style="align-items:center">
        <span class="muted">{conn.busy.remote ? 'Actualizando…' : conn.remote.at ? `Actualizado ${relTime(conn.remote.at)}` : ''}{conn.remote.error ? ` · ${conn.remote.error}` : ''}</span>
        <button class="btn" disabled={conn.busy.remote} onClick={() => conn.syncRemote({ quiet: false })}>Actualizar</button>
      </div>
      <div class="quick">
        {[1, 7].map((d) => <button class={`chipbtn${days === d ? ' on' : ''}`} aria-pressed={days === d} onClick={() => setDays(d)}>{d === 1 ? 'Hoy' : '7 días'}</button>)}
      </div>
      <div class="kpis">
        <div class="card"><span class="muted">{a.count === 1 ? 'Sesión' : 'Sesiones'}</span><span class="big">{a.count}</span></div>
        <div class="card hi"><span class="muted">Tokens</span><span class="big amber">{P.shortTokens(a.tokens)}</span></div>
        <div class="card"><span class="muted">Trabajo</span><span class="big">{P.shortMinutes(a.minutes)}</span></div>
      </div>
      {act && (
        <section class="card hi stack" style="gap:4px">
          <span class="eyebrow amber">En curso</span>
          <b>{TOOL_NAMES[act.tool] || act.tool} · {where(act)}</b>
          {(act.branch || act.model) && <span class="muted">{[act.branch ? `Rama ${act.branch}` : null, act.model].filter(Boolean).join(' · ')}</span>}
          <span class="muted">{P.sessionMins(act)} min · {P.shortTokens(P.tokensOf(act))} tokens{act.turns ? ` · ${act.turns} turnos` : ''}</span>
          {act.title && <span class="muted">«{act.title}»</span>}
        </section>
      )}
      {tools.length > 0 && a.tokens > 0 && (
        <section class="card stack">
          <div class="row"><span class="muted">Tokens por agente</span><span class="muted">{P.shortTokens(a.tokens)}</span></div>
          {tools.map(([t, n]) => (
            <div class="catrow"><span class="cn">{TOOL_NAMES[t] || t}</span><span class="bar"><span style={{ width: `${((n / a.tokens) * 100).toFixed(1)}%` }} /></span><span class="muted ca">{P.shortTokens(n)}</span></div>
          ))}
        </section>
      )}
      <div class="quick">
        {(['todas', 'proyecto', 'libres'] as const).map((f) => <button class={`chipbtn${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'todas' ? 'Todas' : f === 'proyecto' ? 'De proyecto' : 'Libres'}</button>)}
      </div>
      <section class="stack">
        {list.length === 0 && <p class="muted">{days === 1 ? 'Hoy no hay sesiones' : 'No hay sesiones en estos días'}{filter !== 'todas' ? ' de este tipo' : ''}.</p>}
        {list.map((s: any) => (
          <div class="mov static">
            <span class="t">{s.projectId ? where(s) : 'Sesión libre'}<span class="sub">{[TOOL_NAMES[s.tool] || s.tool, s.projectId ? null : where(s), relTime(s.started)].filter(Boolean).join(' · ')}{P.isActive(s) ? ' · abierta' : ''}</span></span>
            <span style="text-align:right"><b>{P.shortTokens(P.tokensOf(s))}</b><span class="sub">{P.sessionMins(s) ? P.shortMinutes(P.sessionMins(s)) : ''}</span></span>
          </div>
        ))}
      </section>
      <button class="btn block" onClick={() => setMsgs(true)}>Mensajes para la próxima sesión</button>
      {msgs && <SessionsSheet conn={conn} onClose={() => setMsgs(false)} />}
    </>
  );
}

function NoticiasTab({ ctx, store, onDone }: { ctx: Ctx; store: ScreenProps['store']; onDone: (m: string) => void }) {
  const cfg = P.panelConfig(ctx.core.settings).news;
  const n = cache.news;
  const [topic, setTopic] = useState<string | null>(null);
  const [cfgOpen, setCfgOpen] = useState(false);
  const items = (n.items || []).filter((it: any) => !topic || it.topic === topic);
  return (
    <>
      <div class="row" style="align-items:center">
        <span class="muted">{busy.news ? 'Buscando…' : n.at ? `Actualizado ${relTime(n.at)}` : ''}{n.error ? ` · ${n.error}` : ''}</span>
        <button class="btn" onClick={() => setCfgOpen(true)}>Configurar</button>
      </div>
      {cfg.topics.length > 1 && (
        <div class="quick">
          <button class={`chipbtn${!topic ? ' on' : ''}`} aria-pressed={!topic} onClick={() => setTopic(null)}>Todos</button>
          {cfg.topics.map((t: string) => <button class={`chipbtn${topic === t ? ' on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
        </div>
      )}
      <section class="stack">
        {items.length === 0 && <p class="muted">{busy.news ? 'Buscando titulares…' : n.error ? 'No se han podido traer noticias. Prueba a actualizar en un rato.' : cfg.topics.length ? 'Nada nuevo en estos temas en los últimos 3 días.' : 'Añade algún tema en Configurar.'}</p>}
        {items.map((it: any) => (
          <a class="card stack news" href={it.url} target="_blank" rel="noopener noreferrer">
            <span class="muted"><span class="amber">{it.topic}</span> {P.NEWS_SOURCES[it.source] || it.source} · {relTime(it.at)}{it.score ? ` · ${it.score} ${it.source === 'hn' ? 'puntos' : 'reacciones'}` : ''}</span>
            <b style="font-size:14px;font-weight:600">{it.title}</b>
            {it.desc && <span class="muted">{it.desc}</span>}
          </a>
        ))}
      </section>
      <button class="btn block" disabled={busy.news} onClick={() => runNews(ctx, false, onDone)}>Actualizar</button>
      {cfgOpen && <NewsSheet ctx={ctx} store={store} onClose={() => setCfgOpen(false)} />}
    </>
  );
}

function NewsSheet({ ctx, store, onClose }: { ctx: Ctx; store: ScreenProps['store']; onClose: () => void }) {
  const [, force] = useState(0);
  const [t, setT] = useState('');
  const cur = () => P.panelConfig(store.state.core.settings);
  const cfg = cur().news;
  const setNews = (news: any) => {
    const c = cur();
    store.update((s) => ({ ...s, core: { ...s.core, settings: { ...s.core.settings, panel: { order: c.order, hidden: c.hidden, news } } } }));
    force((n) => n + 1);
    setTimeout(() => runNews({ ...ctx, core: store.state.core } as Ctx), 0);
  };
  return (
    <Sheet title="Noticias" onClose={onClose}>
      <div class="eyebrow">Temas</div>
      <div class="quick">
        {cfg.topics.length === 0 && <span class="muted">Ningún tema.</span>}
        {cfg.topics.map((x: string) => <button class="chipbtn" aria-label={`Quitar ${x}`} onClick={() => setNews({ ...cfg, topics: cfg.topics.filter((y: string) => y !== x) })}>{x} ✕</button>)}
      </div>
      {cfg.topics.length < P.TOPIC_MAX && (
        <form class="row" style="align-items:center" onSubmit={(e) => {
          e.preventDefault();
          const v = t.trim().slice(0, 40);
          if (!v || cfg.topics.some((x: string) => x.toLowerCase() === v.toLowerCase())) return;
          setNews({ ...cfg, topics: [...cfg.topics, v] }); setT('');
        }}>
          <input class="input" maxLength={40} placeholder="Por ejemplo: Rust, startups, LLM" aria-label="Nuevo tema" value={t} onInput={(e) => setT(e.currentTarget.value)} />
          <button type="submit" class="btn">Añadir</button>
        </form>
      )}
      <p class="muted" style="margin:0">Las fuentes están en inglés, así que los temas en inglés encuentran más.</p>
      <div class="eyebrow">Fuentes</div>
      {Object.entries(P.NEWS_SOURCES as Record<string, string>).map(([k, name]) => (
        <label class="setting"><span>{name}</span><input type="checkbox" role="switch" class="switch" checked={!!cfg.sources[k]} onChange={() => setNews({ ...cfg, sources: { ...cfg.sources, [k]: !cfg.sources[k] } })} /></label>
      ))}
      <div class="eyebrow">Titulares</div>
      <div class="quick">{[4, 8, 12, 20].map((n) => <button class={`chipbtn${cfg.count === n ? ' on' : ''}`} aria-pressed={cfg.count === n} onClick={() => setNews({ ...cfg, count: n })}>{n}</button>)}</div>
    </Sheet>
  );
}

function ConexionesTab({ ctx }: { ctx: Ctx }) {
  const conn = connections()!;
  const s = ctx.core.settings as any;
  const rs = (ctx.get<any>('rutina')?.settings || {}) as any;
  const ai = loadAi();
  const cfg = P.panelConfig(s).news;
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const host = (u: string) => { try { return new URL(u).host; } catch { return u; } };
  const r = conn.remote;
  const list: { name: string; st: 'ok' | 'warn' | 'off'; sub: string }[] = [
    { name: conn.signedIn() ? 'Cuenta de Entropía' : 'Servidor de Entropía', st: conn.remoteOn() ? (r.error ? 'warn' : 'ok') : 'off',
      sub: !conn.remoteOn() ? 'Sin conectar' : r.error || `${host(r.url)} · ${r.at ? `sincronizado ${relTime(r.at)}` : 'aún sin sincronizar'}` },
    { name: 'GitHub', st: ghReady() || conn.githubProjects().length ? (conn.gh.error || cache.github.error ? 'warn' : 'ok') : 'off',
      sub: conn.gh.error || cache.github.error || (ghReady() ? `${ghWho() ? `@${ghWho()}` : 'Con token'}${conn.gh.token ? ' · privados incluidos' : ' · solo públicos'}` : 'Sin cuenta') },
    { name: 'Carpeta del vault (MCP)', st: s.mcp ? (conn.bridge.error || conn.bridgeAsk ? 'warn' : 'ok') : 'off',
      sub: !s.mcp ? 'Apagada' : conn.bridgeAsk ? 'Falta dar permiso a la carpeta' : conn.bridge.error || (conn.bridge.at ? `Sincronizada ${relTime(conn.bridge.at)}` : 'Sin carpeta') },
    { name: 'Modelos de IA', st: ai.keys.length ? 'ok' : 'off', sub: ai.keys.length ? `${ai.keys.length} ${ai.keys.length === 1 ? 'clave' : 'claves'} · ${currentPick(ai)?.model || 'sin modelo'}` : 'Sin claves' },
    { name: 'Noticias', st: cfg.topics.length && Object.values(cfg.sources).some(Boolean) ? (cache.news.error ? 'warn' : 'ok') : 'off', sub: cache.news.error || cfg.topics.join(', ') || 'Sin temas' },
    { name: 'Avisos', st: rs.reminder || rs.closeReminder ? (perm === 'denied' ? 'warn' : 'ok') : 'off', sub: perm === 'denied' ? 'Bloqueados en el navegador' : rs.reminder ? `Recordatorio a las ${rs.reminder}` : 'Sin recordatorio' },
  ];
  const n = (st: string) => list.filter((c) => c.st === st).length;
  return (
    <>
      <div class="kpis">
        <div class="card hi"><span class="muted">Activas</span><span class="big amber">{n('ok')}</span></div>
        <div class="card"><span class="muted">Con aviso</span><span class="big">{n('warn')}</span></div>
        <div class="card"><span class="muted">Apagadas</span><span class="big">{n('off')}</span></div>
      </div>
      <section class="stack">
        {list.map((c) => (
          <div class="mov static">
            <span class={`cdot ${c.st}`} aria-hidden="true" />
            <span class="t">{c.name}<span class="sub">{c.sub}</span></span>
            <span class="chip">{c.st === 'ok' ? 'Activa' : c.st === 'warn' ? 'Revisar' : 'Apagada'}</span>
          </div>
        ))}
      </section>
      <a class="btn block" href="#/ajustes">Configurar en Ajustes</a>
    </>
  );
}
