import { useState } from 'preact/hooks';
import type { Connections } from '../sync/connections';
import { installUrl, lastSessionByProject, sessionMinutes, TOOL_NAMES, vaultSupported } from '../sync/connections';
import type { Store } from '../core/store';
import { viaV1 } from '../core/legacy';
import { uid } from '../core/state';
import { useConn, relTime } from './Cuenta';
import { Sheet } from './Sheet';
import * as S1 from '../../../js/store.js';

const { upsertProject } = S1 as any;

export function GithubSection({ conn, store, today }: { conn: Connections; store: Store; today: string }) {
  useConn(conn);
  const gh = conn.gh;
  const list = conn.githubProjects() as { project: any; repo: string }[];
  const [token, setToken] = useState('');
  const [years, setYears] = useState<number[] | null>(null);
  const cfg = conn.auth.config;
  if (cfg === null && conn.serverUrl()) conn.loadAuthConfig();
  const button = !!(conn.serverUrl() && cfg?.methods?.github);
  const slug = cfg?.githubApp || '';
  const manual = (
    <form class="form" onSubmit={(e) => { e.preventDefault(); if (token.trim()) { conn.setGithubToken(token); setToken(''); } }}>
      <input class="input" type="password" autoComplete="off" placeholder="Token de GitHub" aria-label="Token de GitHub" value={token} onInput={(e) => setToken(e.currentTarget.value)} />
      <button type="submit" class="btn block">Guardar token</button>
      <p class="muted" style="margin:0">Crea un token «fine-grained» de solo lectura con «All repositories» y permisos Contents, Pull requests, Issues y Actions. Se guarda solo en este dispositivo y no va en la copia.</p>
    </form>
  );
  const scan = conn.ghScan;
  const imported = Object.entries(((store.state.core.log.activity as any).github || {}) as Record<string, Record<string, number>>);
  const total = imported.reduce((n, [, d]) => n + Object.values(d).reduce((a, b) => a + b, 0), 0);
  const loose = conn.unlinkedRepos().slice(0, 8);
  const picked = years ?? (scan?.years || []).slice(0, 2).map((y: any) => y.year);
  return (
    <section class="card stack">
      <h2>GitHub</h2>
      <p class="muted" style="margin:0">Trae los commits y los PR fusionados de los repositorios de tus proyectos: los commits van al registro de cada día y los PR, a logros. Se mira sola cada pocas horas al abrir la app.</p>
      {list.length ? <ul class="ul">{list.map(({ project, repo }) => <li>{project.name} · <code>{repo}</code></li>)}</ul>
        : <p class="muted" style="margin:0">Ningún proyecto tiene enlazado un repositorio. Añádelo al editar el proyecto.</p>}
      {gh.token && gh.via === 'app' ? (
        <>
          <div class="setting"><span><b>Conectado{gh.login ? ` como @${gh.login}` : ''}</b><span class="sub">Solo lectura. Entropía ve los repos que elegiste en GitHub.</span></span>
            <button class="btn" onClick={() => conn.disconnectGithub()}>Desconectar</button></div>
          <a class="btn block" href={installUrl(slug)} rel="noopener">Elegir qué repos ve Entropía</a>
        </>
      ) : gh.token ? (
        <div class="setting"><span><b>Token guardado</b><span class="sub">{gh.login ? `Solo tus commits (${gh.login}).` : 'Se comprobará en la próxima sincronización.'}</span></span>
          <button class="btn" onClick={() => conn.disconnectGithub()}>Quitar</button></div>
      ) : button ? (
        <>
          <button class="btn primary block" disabled={conn.busy.ghConnect} onClick={() => conn.connectGithub()}>{conn.busy.ghConnect ? 'Abriendo GitHub…' : 'Conectar con GitHub'}</button>
          <p class="muted" style="margin:0">Se abre GitHub, eliges qué repos compartir (también privados) y vuelves aquí ya conectado. Solo lectura.</p>
          <details class="stack"><summary class="muted">Usar un token a mano</summary>{manual}</details>
        </>
      ) : <>{manual}<p class="muted" style="margin:0">Sin token solo ve repositorios públicos y cuenta los commits de todos.</p></>}
      {gh.at && <p class="muted" style="margin:0">Última vez: {relTime(gh.at)}{gh.error ? ` · ${gh.error}` : ''}.</p>}
      <button class="btn block" disabled={conn.busy.gh || !list.length} onClick={() => conn.syncGithub({ quiet: false })}>{conn.busy.gh ? 'Trayendo…' : 'Traer actividad ahora'}</button>

      <h2 style="margin-top:8px">Historial de GitHub</h2>
      <p class="muted" style="margin:0">Trae cuántos commits hiciste cada día, en todos tus repositorios, de los años que elijas. Se ve en la capa de Proyectos del mapa y cumple las tareas que se marcan solas con GitHub.</p>
      {total > 0 && <p class="muted" style="margin:0">Ya tienes {total} commits de {imported.length} {imported.length === 1 ? 'repositorio' : 'repositorios'}.</p>}
      {!gh.token ? <p class="muted" style="margin:0">Para traer el historial hace falta conectar GitHub (arriba).</p>
        : scan === 'busy' ? <p class="muted" style="margin:0">Mirando en qué años tienes actividad…</p>
        : scan?.years ? (scan.years.length ? (
          <>
            <p class="muted" style="margin:0">{scan.login ? `Cuenta ${scan.login}. ` : ''}Marca los años que quieras traer.</p>
            {scan.years.map((y: any) => (
              <label class="setting"><span>{y.year}{y.year === Number(today.slice(0, 4)) ? ' (este año)' : ''}<span class="sub">{y.commits} commits{y.private ? ` · ${y.private} en privados que el token no ve` : ''}</span></span>
                <input type="checkbox" checked={picked.includes(y.year)} onChange={(e) => setYears(e.currentTarget.checked ? [...picked, y.year] : picked.filter((x: number) => x !== y.year))} /></label>
            ))}
            <button class="btn primary block" disabled={!!conn.ghImport} onClick={() => conn.importGithub([...picked].sort((a, b) => b - a))}>{conn.ghImport || 'Traer los años marcados'}</button>
          </>
        ) : <p class="muted" style="margin:0">GitHub no muestra actividad en esta cuenta.</p>)
        : <>
          <button class="btn block" onClick={() => conn.scanGithub()}>Buscar años con actividad</button>
          {typeof scan === 'string' && <p class="error">{scan}</p>}
        </>}
      {loose.length > 0 && (
        <>
          <p class="muted" style="margin:0">Repositorios sin proyecto:</p>
          {loose.map((r) => (
            <div class="setting"><span><code>{r.repo}</code><span class="sub">{r.commits} commits</span></span>
              <button class="btn" onClick={() => viaV1(store, (v) => upsertProject(v, { id: uid(), name: r.repo.split('/')[1], goalId: null, repos: [r.repo], created: today }))}>Crear proyecto</button></div>
          ))}
        </>
      )}
    </section>
  );
}

export function ServidorSection({ conn }: { conn: Connections }) {
  useConn(conn);
  const r = conn.remote;
  const [url, setUrl] = useState(r.url);
  const [token, setToken] = useState(r.token);
  const [error, setError] = useState('');
  const [sessions, setSessions] = useState(false);
  if (conn.signedIn()) {
    let host = r.url; try { host = new URL(r.url).host; } catch { /* tal cual */ }
    return (
      <section class="card stack">
        <h2>Servidor de Entropía</h2>
        <p class="muted" style="margin:0">Conectado con tu cuenta en <code>{host}</code>. Las claves para Claude Code, Codex y otros agentes se crean en tu cuenta (arriba).</p>
        <div class="quick">
          <button class="btn" disabled={conn.busy.remote} onClick={() => conn.syncRemote({ quiet: false })}>Sincronizar ahora</button>
          <button class="btn" onClick={() => { setSessions(true); conn.syncRemote(); }}>Sesiones de agentes</button>
        </div>
        {sessions && <SessionsSheet conn={conn} onClose={() => setSessions(false)} />}
      </section>
    );
  }
  const on = conn.remoteOn();
  const status = conn.busy.remote ? 'Sincronizando…' : r.error ? `Último intento con error: ${r.error}` : r.at ? `Sincronizado ${relTime(r.at)}.` : on ? 'Aún sin sincronizar.' : '';
  const base = r.url || 'https://TU-SERVIDOR.workers.dev';
  return (
    <section class="card stack">
      <h2>Servidor de Entropía</h2>
      <p class="muted" style="margin:0">Tu propio servidor (Cloudflare). Los agentes (Claude, Codex, ChatGPT) leen tus proyectos y apuntan logros sin que el portátil esté encendido, y ves aquí sus sesiones. Una copia de tus datos se guarda en ese servidor, protegida con tu token.</p>
      {status && <p class="muted" style="margin:0">{status}</p>}
      <form class="form" onSubmit={(e) => { e.preventDefault(); setError(conn.connectServer(url, token) || ''); }}>
        <input class="input" type="url" placeholder="https://entropia-servidor.….workers.dev" aria-label="Dirección del servidor" autoComplete="off" value={url} onInput={(e) => setUrl(e.currentTarget.value)} />
        <input class="input" type="password" placeholder="Token del servidor" aria-label="Token del servidor" autoComplete="off" value={token} onInput={(e) => setToken(e.currentTarget.value)} />
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" class={`btn block${on ? '' : ' primary'}`}>{on ? 'Guardar cambios' : 'Conectar'}</button>
      </form>
      {on && (
        <div class="quick">
          <button class="btn" disabled={conn.busy.remote} onClick={() => conn.syncRemote({ quiet: false })}>Sincronizar ahora</button>
          <button class="btn" onClick={() => { setSessions(true); conn.syncRemote(); }}>Sesiones de agentes</button>
          <button class="btn" onClick={() => { conn.forgetServer(); setUrl(''); setToken(''); }}>Desconectar</button>
        </div>
      )}
      <details class="stack"><summary class="muted">Cómo conectar Claude Code, Codex y otros</summary>
        <p class="muted" style="margin:0">En Claude Code:</p>
        <pre class="code">{`claude mcp add --transport http entropia ${base}/mcp --header "Authorization: Bearer TU_TOKEN"`}</pre>
        <p class="muted" style="margin:0">Sesiones y mensajes: el hook <code>server/hooks/entropia-hook.mjs</code> del repositorio (pasos en server/README.md).</p>
      </details>
      {sessions && <SessionsSheet conn={conn} onClose={() => setSessions(false)} />}
    </section>
  );
}

export function SessionsSheet({ conn, onClose }: { conn: Connections; onClose: () => void }) {
  useConn(conn);
  const r = conn.remote;
  const [text, setText] = useState('');
  const [pid, setPid] = useState('');
  const projects = ((conn as any).store.state.modules.proyectos?.projects || []).filter((p: any) => !p.archived);
  const send = async (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    try { await conn.sendMessage(pid || null, text.trim()); setText(''); } catch (err: any) { alert(err.message); }
  };
  return (
    <Sheet title="Sesiones de agentes" onClose={onClose}>
      <p class="muted" style="margin:0">{conn.busy.remote ? 'Actualizando…' : r.at ? `Actualizado ${relTime(r.at)}.` : ''}{r.error ? ` ${r.error}` : ''}</p>
      {r.sessions.length === 0 && <p class="muted" style="margin:0">Aún no ha llegado ninguna sesión. Instala el hook en Claude Code o Codex.</p>}
      {r.sessions.slice(0, 20).map((s: any) => {
        const mins = sessionMinutes(s);
        const where = s.projectName || s.repo || (s.cwd ? s.cwd.split(/[\\/]/).pop() : 'Sin proyecto');
        const meta = [relTime(s.updated), mins ? `${mins} min` : null, s.turns ? `${s.turns} ${s.turns === 1 ? 'turno' : 'turnos'}` : null, s.branch ? `rama ${s.branch}` : null, s.ended ? null : 'abierta'].filter(Boolean).join(' · ');
        return (
          <article class="card stack" style="gap:4px">
            <b style="font-size:14px">{TOOL_NAMES[s.tool] || s.tool} · {where}</b>
            <span class="muted">{meta}</span>
            {s.title && <span style="font-size:13px">«{s.title}»</span>}
            {s.last && <span class="muted">{s.last.length > 240 ? `${s.last.slice(0, 239)}…` : s.last}</span>}
          </article>
        );
      })}
      <h2>Mensaje para la próxima sesión</h2>
      <p class="muted" style="margin:0">Claude Code lo recibe al empezar la próxima sesión de ese proyecto (o con el siguiente mensaje que le escribas).</p>
      <form class="form" onSubmit={send}>
        <select class="input" value={pid} onChange={(e) => setPid(e.currentTarget.value)} aria-label="Proyecto">
          <option value="">Cualquier proyecto</option>
          {projects.map((p: any) => <option value={p.id}>{p.name}</option>)}
        </select>
        <textarea class="input area" rows={3} maxLength={4000} placeholder="Por ejemplo: antes de seguir, revisa los tests del servidor" aria-label="Mensaje" value={text} onInput={(e) => setText(e.currentTarget.value)} />
        <button type="submit" class="btn primary block">Dejar mensaje</button>
      </form>
      {r.messages.slice(0, 10).map((m: any) => (
        <div class="setting"><span>{m.text}<span class="sub">{projects.find((p: any) => p.id === m.projectId)?.name || 'Cualquier proyecto'} · {m.delivered ? `entregado ${relTime(m.delivered)}` : 'esperando a la próxima sesión'}</span></span>
          {!m.delivered && <button class="btn" onClick={() => conn.deleteMessage(m.id)}>Borrar</button>}</div>
      ))}
    </Sheet>
  );
}

/** Última sesión de agente de un proyecto, para su tarjeta. */
export function lastSession(conn: Connections, projectId: string) {
  if (!conn.remoteOn()) return null;
  return lastSessionByProject(conn.remote.sessions)[projectId] || null;
}

export function McpSection({ conn, store }: { conn: Connections; store: Store }) {
  useConn(conn);
  const on = !!(store.state.core.settings as any).mcp;
  const memo = conn.bridge;
  const what = 'Claude Code, Claude Desktop u otros agentes pueden leer tus proyectos y apuntar logros e hitos a través de la carpeta de tu vault (Entropía/estado.json y bandeja.json).';
  if (!vaultSupported()) return <section class="card stack"><h2>Agentes por carpeta (MCP)</h2><p class="muted" style="margin:0">{what} Necesita Chrome o Edge de escritorio.</p></section>;
  const toggle = (v: boolean) => {
    store.update((s) => ({ ...s, core: { ...s.core, settings: { ...s.core.settings, mcp: v } } }));
    if (v) conn.syncBridge({ ask: true, quiet: false });
  };
  const status = conn.busy.bridge ? 'Sincronizando…' : conn.bridgeAsk ? 'El navegador necesita que vuelvas a dar permiso a la carpeta.'
    : memo.error ? `Último intento con error: ${memo.error}` : memo.at ? `Sincronizado ${relTime(memo.at)} con «${memo.root || 'la carpeta'}/Entropía».` : 'Aún no has elegido carpeta.';
  return (
    <section class="card stack">
      <h2>Agentes por carpeta (MCP)</h2>
      <label class="setting"><span>Compartir con agentes<span class="sub">Escribe una foto de tus datos en la carpeta y recoge lo que apunten.</span></span>
        <input type="checkbox" role="switch" class="switch" checked={on} onChange={(e) => toggle(e.currentTarget.checked)} /></label>
      {!on ? <p class="muted" style="margin:0">{what}</p> : (
        <>
          <p class="muted" style="margin:0">{status}</p>
          {(memo.failed || []).length > 0 && <ul class="ul">{memo.failed.slice(0, 3).map((x: any) => <li>{x.text}: {x.error}</li>)}</ul>}
          <div class="quick">
            <button class="btn primary" disabled={conn.busy.bridge} onClick={() => conn.syncBridge({ ask: true, quiet: false })}>{conn.bridgeAsk ? 'Dar permiso' : 'Sincronizar ahora'}</button>
            <button class="btn" onClick={() => conn.syncBridge({ ask: true, choose: true, quiet: false })}>Cambiar carpeta</button>
          </div>
          <details class="stack"><summary class="muted">Cómo conectar un agente</summary>
            <pre class="code">claude mcp add entropia -- node RUTA/entropia/mcp/server.js --dir "RUTA/DEL/VAULT"</pre>
          </details>
        </>
      )}
    </section>
  );
}
