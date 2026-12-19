import { useEffect, useRef, useState } from 'preact/hooks';
import type { Connections } from '../sync/connections';
import { initialOf, markedDays, PROVIDER_LABELS } from '../sync/connections';
import { toV1 } from '../core/state';
import type { Store } from '../core/store';
import { Sheet } from './Sheet';

/** Repinta el componente cuando cambian las conexiones. */
export function useConn(conn: Connections) {
  const [, force] = useState(0);
  useEffect(() => conn.subscribe(() => force((n) => n + 1)), [conn]);
}

export function relTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const min = Math.round(ms / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

const Avatar = ({ user, big = false }: { user: any; big?: boolean }) => (
  user?.avatar ? <img class={`avatar${big ? ' lg' : ''}`} src={user.avatar} alt="" referrerpolicy="no-referrer" />
    : <span class={`avatar${big ? ' lg' : ''}`} aria-hidden="true">{initialOf(user)}</span>
);

function syncLine(conn: Connections) {
  const r = conn.remote;
  if (conn.busy.remote) return 'Sincronizando…';
  if (!navigator.onLine) return 'Sin conexión: los cambios se guardan aquí y se suben al volver.';
  if (r.error) return r.error;
  return r.at ? `Guardado en tu cuenta ${relTime(r.at)}` : 'Aún sin sincronizar';
}

/** Primera sección de Ajustes: la cuenta, o la invitación a entrar. */
export function AccountSection({ conn, store, onWipe }: { conn: Connections; store: Store; onWipe: () => void }) {
  useConn(conn);
  const [sheet, setSheet] = useState<'entrar' | 'cuenta' | null>(null);
  const u = conn.remote.user;
  if (!conn.signedIn() && !conn.serverUrl()) return null;
  return (
    <>
      {conn.signedIn() ? (
        <button class="card acct" onClick={() => { setSheet('cuenta'); conn.refreshAccount(); }}>
          <Avatar user={u} />
          <span class="t"><b>{u.name}</b><span class="sub">{u.email} · {syncLine(conn)}</span></span>
        </button>
      ) : (
        <button class="card acct" onClick={() => { setSheet('entrar'); conn.loadAuthConfig(); }}>
          <span class="avatar" aria-hidden="true">☁</span>
          <span class="t"><b>Entrar o crear cuenta</b><span class="sub">Guarda tu progreso y llévalo a todos tus dispositivos.</span></span>
        </button>
      )}
      {sheet === 'entrar' && !conn.signedIn() && <EntrarSheet conn={conn} onClose={() => setSheet(null)} />}
      {sheet === 'cuenta' && conn.signedIn() && <CuentaSheet conn={conn} onClose={() => setSheet(null)} onWipe={onWipe} />}
      {conn.datos && <DatosSheet conn={conn} store={store} />}
    </>
  );
}

function Turnstile({ conn }: { conn: Connections }) {
  const box = useRef<HTMLDivElement>(null);
  const key = conn.auth.config?.turnstile;
  useEffect(() => {
    if (!key || !box.current || box.current.dataset.done) return;
    box.current.dataset.done = '1';
    const w = window as any;
    w.__tsLoading ||= new Promise((ok, ko) => {
      const s = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true });
      s.onload = ok; s.onerror = ko; document.head.append(s);
    });
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    w.__tsLoading.then(() => w.turnstile?.render(box.current, { sitekey: key, theme, size: 'flexible', callback: (t: string) => { conn.auth.ts = t; } }))
      .catch(() => { conn.auth.error = 'No se ha podido cargar la comprobación anti-robots.'; conn.notify(); });
  }, [key]);
  return <div ref={box} />;
}

function EntrarSheet({ conn, onClose }: { conn: Connections; onClose: () => void }) {
  const a = conn.auth;
  const m = a.config?.methods || {};
  const [email, setEmail] = useState(a.email);
  const [code, setCode] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  if (a.step === 'codigo') {
    const wait = Math.max(0, 60 - Math.round((Date.now() - a.sentAt) / 1000));
    return (
      <Sheet title="Mira tu correo" onClose={onClose}>
        <form class="form" onSubmit={(e) => { e.preventDefault(); conn.verify(code); }}>
          <p class="muted" style="margin:0;font-size:14px">Te hemos enviado un código de 6 cifras a <b>{a.email}</b>. También puedes pulsar el botón del correo.</p>
          <label>Código<input class="input code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000" value={code} onInput={(e) => setCode(e.currentTarget.value)} required autoFocus /></label>
          <p class="muted" style="margin:0">Caduca en 10 minutos. Tienes 5 intentos. ¿No llega? Mira en spam o promociones.</p>
          {a.error && <p class="error" role="alert">{a.error}</p>}
          <button type="submit" class="btn primary block" disabled={a.busy}>{a.busy ? 'Entrando…' : 'Entrar'}</button>
          <div class="row">
            <button type="button" class="btn" disabled={!!wait || a.busy} onClick={() => conn.resend()}>{wait ? `Reenviar en ${wait} s` : 'Reenviar el código'}</button>
            <button type="button" class="btn" onClick={() => { conn.auth = { ...a, step: 'inicio', error: '' }; conn.notify(); }}>Cambiar correo</button>
          </div>
        </form>
      </Sheet>
    );
  }
  const none = a.config && !a.config.error && !m.email && !m.google && !m.github;
  return (
    <Sheet title="Entrar en Entropía" onClose={onClose}>
      <p class="muted" style="margin:0;font-size:14px">Guarda tu progreso en tu cuenta y llévalo a todos tus dispositivos. Si es la primera vez, la cuenta se crea al entrar.</p>
      {!a.config && <p class="muted">Cargando…</p>}
      {a.config?.error && <p class="error" role="alert">{a.config.error}</p>}
      {none && <p class="muted">El servidor aún no tiene configurado ningún método de entrada.</p>}
      {m.google && <button class="btn block" disabled={a.busy} onClick={() => conn.oauth('google')}>Continuar con Google</button>}
      {m.github && <button class="btn block" disabled={a.busy} onClick={() => conn.oauth('github')}>Continuar con GitHub</button>}
      {m.email && (
        <form class="form" onSubmit={(e) => { e.preventDefault(); conn.startEmail(email.trim()); }}>
          {(m.google || m.github) && <div class="eyebrow" style="text-align:center">o con tu correo</div>}
          <label>Correo electrónico<input class="input" type="email" autoComplete="email" inputMode="email" placeholder="tu@correo.com" value={email} onInput={(e) => setEmail(e.currentTarget.value)} required /></label>
          <Turnstile conn={conn} />
          <button type="submit" class="btn primary block" disabled={a.busy}>{a.busy ? 'Enviando…' : 'Enviarme un código'}</button>
          <p class="muted" style="margin:0">Sin contraseñas: te mandamos un código de 6 cifras cada vez que entras en un dispositivo nuevo.</p>
        </form>
      )}
      {a.error && <p class="error" role="alert">{a.error}</p>}
    </Sheet>
  );
}

function DatosSheet({ conn, store }: { conn: Connections; store: Store }) {
  const [pick, setPick] = useState<'juntar' | 'cuenta' | 'dispositivo'>('juntar');
  const here = markedDays(toV1(store.state));
  const there = markedDays(conn.datos.account.state);
  const opt = (v: typeof pick, t: string, d: string) => (
    <label class={`choice${pick === v ? ' on' : ''}`}>
      <input type="radio" name="pick" checked={pick === v} onChange={() => setPick(v)} />
      <span><b>{t}</b><span class="sub">{d}</span></span>
    </label>
  );
  return (
    <Sheet title="Este dispositivo ya tiene datos" onClose={() => { if (conn.datos) conn.resolveDatos('juntar'); }}>
      <p class="muted" style="margin:0;font-size:14px">Tu cuenta también tiene progreso guardado. Elige con qué te quedas.</p>
      <div class="kpis" style="grid-template-columns:1fr 1fr">
        <div class="card"><span class="muted">Este dispositivo</span><span class="big">{here} {here === 1 ? 'día' : 'días'}</span></div>
        <div class="card"><span class="muted">Tu cuenta</span><span class="big">{there} {there === 1 ? 'día' : 'días'}</span></div>
      </div>
      <div class="stack" role="radiogroup" aria-label="Qué hacer">
        {opt('juntar', 'Juntar ambos', 'Se suman días, tareas, proyectos y notas. Si algo está en los dos, se queda lo de este dispositivo.')}
        {opt('cuenta', 'Usar los de la cuenta', 'Lo de este dispositivo se sustituye.')}
        {opt('dispositivo', 'Subir los de este dispositivo', 'Lo de la cuenta se sustituye.')}
      </div>
      <p class="muted" style="margin:0">Antes guardamos una copia de este dispositivo. Puedes deshacerlo desde Ajustes → Tus datos.</p>
      <button class="btn primary block" onClick={() => conn.resolveDatos(pick)}>Continuar</button>
    </Sheet>
  );
}

function CuentaSheet({ conn, onClose, onWipe }: { conn: Connections; onClose: () => void; onWipe: () => void }) {
  const u = conn.remote.user;
  const me = conn.acct;
  const m = me?.methods || conn.auth.config?.methods || {};
  const linked = new Set((me?.accounts || []).map((a: any) => a.provider));
  const mail = (me?.accounts || []).find((a: any) => a.provider === 'email');
  const [name, setName] = useState(u.name);
  const [keyName, setKeyName] = useState('');
  const [out, setOut] = useState(false);
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState('');
  const expired = /sesión/.test(conn.remote.error || '');
  const close = () => (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
  const prov = (p: string) => {
    const on = linked.has(p);
    if (!on && !m[p]) return null;
    return (
      <div class="setting"><span>{PROVIDER_LABELS[p]}</span>
        {on ? <button class="btn" onClick={() => conn.acctCall('unlink', p)}>Desvincular</button> : <button class="btn" onClick={() => conn.link(p)}>Vincular</button>}
      </div>
    );
  };
  return (
    <Sheet title={u.name} onClose={onClose}>
      <div class="acct static"><Avatar user={u} big /><span class="t"><span class="sub">{u.email}</span></span></div>
      <div class="card setting">
        <span style="flex:1;font-size:13px">{syncLine(conn)}</span>
        {expired ? <button class="btn primary" onClick={() => { close(); conn.forgetServer(); }}>Volver a entrar</button>
          : <button class="btn" disabled={conn.busy.remote} onClick={() => conn.syncRemote({ quiet: false })}>Sincronizar</button>}
      </div>
      <form class="row" style="align-items:center" onSubmit={(e) => { e.preventDefault(); conn.rename(name); }}>
        <input class="input" maxLength={60} value={name} aria-label="Tu nombre" onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="btn">Guardar</button>
      </form>

      <div class="eyebrow">Formas de entrar</div>
      <div class="card stack">
        <div class="setting"><span>Correo con código</span><span class="muted">{mail?.email || u.email}</span></div>
        {prov('google')}{prov('github')}
      </div>

      <div class="eyebrow">Dispositivos</div>
      <div class="card stack">
        {!me && <p class="muted" style="margin:0">Cargando…</p>}
        {me?.sessions.map((s: any) => (
          <div class="setting"><span><span style="display:block">{s.device}</span><span class="muted">{s.current ? 'Este dispositivo' : `Usado ${relTime(s.lastUsed)}`}</span></span>
            {!s.current && <button class="btn" onClick={() => conn.acctCall('closeSession', s.id)}>Cerrar</button>}</div>
        ))}
      </div>

      <div class="eyebrow">Claves para agentes</div>
      <p class="muted" style="margin:0">Para Claude Code, Codex u otros clientes MCP: una clave por herramienta, que puedes revocar cuando quieras.</p>
      {conn.newKey && (
        <div class="card stack">
          <p class="muted" style="margin:0">Copia la clave de «{conn.newKey.name}» ahora: no se vuelve a enseñar.</p>
          <pre class="code">{conn.newKey.key}</pre>
          <div class="quick">
            <button class="btn" onClick={async () => { try { await navigator.clipboard.writeText(conn.newKey.key); } catch { /* a mano */ } }}>Copiar</button>
            <button class="btn" onClick={() => { conn.newKey = null; conn.notify(); }}>Listo</button>
          </div>
          <p class="muted" style="margin:0">Claude Code: <code>claude mcp add --transport http entropia {conn.remote.url}/mcp --header "Authorization: Bearer {conn.newKey.key}"</code></p>
        </div>
      )}
      <div class="card stack">
        {me?.keys.map((k: any) => (
          <div class="setting"><span><span style="display:block">{k.name}</span><span class="muted">{k.lastUsed ? `Usada ${relTime(k.lastUsed)}` : 'Sin usar todavía'}</span></span>
            <button class="btn" onClick={() => conn.acctCall('dropKey', k.id)}>Revocar</button></div>
        ))}
        <form class="row" style="align-items:center" onSubmit={(e) => { e.preventDefault(); conn.createKey(keyName.trim()); setKeyName(''); }}>
          <input class="input" maxLength={60} placeholder="Claude Code · portátil" aria-label="Nombre de la clave" value={keyName} onInput={(e) => setKeyName(e.currentTarget.value)} />
          <button type="submit" class="btn">Nueva clave</button>
        </form>
      </div>

      {out ? (
        <div class="card stack">
          <p class="muted" style="margin:0;font-size:14px">¿Qué hacemos con los datos de este dispositivo? Siguen guardados en tu cuenta.</p>
          <button class="btn block" onClick={() => { close(); conn.logout(true, onWipe); }}>Dejarlos aquí</button>
          <button class="btn danger block" onClick={() => { close(); conn.logout(false, onWipe); }}>Borrarlos de este dispositivo</button>
        </div>
      ) : <button class="btn block" onClick={() => setOut(true)}>Cerrar sesión</button>}
      <button class="btn danger block" onClick={() => setDel(!del)}>Borrar cuenta</button>
      {del && (
        <form class="card form" onSubmit={async (e) => { e.preventDefault(); if (await conn.deleteAccount(confirm)) close(); }}>
          <p class="muted" style="margin:0;font-size:14px">Se borran tu cuenta y todo lo guardado en el servidor: datos, sesiones de agentes, mensajes y claves. Este dispositivo conserva su copia. Escribe tu correo para confirmar.</p>
          <input class="input" type="email" placeholder={u.email} aria-label="Tu correo" autoComplete="off" value={confirm} onInput={(e) => setConfirm(e.currentTarget.value)} />
          <button type="submit" class="btn danger block">Borrar mi cuenta</button>
        </form>
      )}
    </Sheet>
  );
}
