// Conexiones de la versión nueva: cuenta y servidor de Entropía, GitHub y la carpeta del vault
// para agentes (MCP). Reutiliza los clientes de la versión anterior (js/remote.js, account.js,
// github.js, bridge.js, vault.js), que trabajan con datos v1: toV1(estado) → cliente → v2.
import * as R1 from '../../../js/remote.js';
import * as A1 from '../../../js/account.js';
import * as G1 from '../../../js/github.js';
import * as B1 from '../../../js/bridge.js';
import * as V1 from '../../../js/vault.js';
import * as ACT from '../../../js/activity.js';
import * as L1 from '../../../js/logic.js';
import { SERVER_URL } from '../../../js/config.js';
import { toV1 } from '../core/state';
import { v2from } from '../core/legacy';
import type { Store } from '../core/store';
import { todayKey } from '../core/dates';

const R = R1 as any; const A = A1 as any; const G = G1 as any; const B = B1 as any; const V = V1 as any;
export const { PROVIDER_LABELS, initialOf, markedDays, deviceLabel } = A;
export const { TOOL_NAMES, lastSessionByProject, sessionMinutes } = R;
export const { installUrl } = G;
export const { vaultSupported } = V;
export const CHANGE_KEY = 'entropia:cambio';
const BRIDGE_KEY = 'entropia:puente';
const UNDO_KEY = 'entropia:antes-de-restaurar';

const changedAt = () => { try { return localStorage.getItem(CHANGE_KEY); } catch { return null; } };
export const markChanged = () => { try { localStorage.setItem(CHANGE_KEY, new Date().toISOString()); } catch { /* nada */ } };
const appBack = () => `${location.origin}${location.pathname}`;

let current: Connections | null = null;
/** Las conexiones de la app (las pantallas de módulo las leen sin pasarlas por props). */
export const connections = () => current;

export interface Auth { step: 'inicio' | 'codigo'; email: string; busy: boolean; error: string; config: any; sentAt: number; ts: string }

export class Connections {
  remote = R.loadRemote();
  gh = G.loadGithub();
  bridge: any = (() => { try { return JSON.parse(localStorage.getItem(BRIDGE_KEY) || 'null') || {}; } catch { return {}; } })();
  busy = { remote: false, gh: false, bridge: false, ghConnect: false, acct: false };
  bridgeAsk = false;
  ghScan: any = null; // 'busy' | { years, login } | mensaje de error
  ghImport: string | null = null;
  auth: Auth = { step: 'inicio', email: '', busy: false, error: '', config: null, sentAt: 0, ts: '' };
  acct: any = null; // /auth/me
  newKey: any = null; // clave recién creada: se enseña una vez
  datos: any = null; // { account } cuando al entrar los dos lados tienen datos
  /** Mientras se aplican datos que vienen de fuera no se marca «cambiado aquí» ni se vuelve a sincronizar. */
  applying = false;
  private listeners = new Set<() => void>();
  private timer: number | undefined;

  constructor(public store: Store, private toast: (msg: string) => void) { current = this; }

  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  notify() { for (const fn of this.listeners) fn(); }

  serverUrl(): string { return R.cleanUrl(SERVER_URL) || this.remote.url || ''; }
  signedIn(): boolean { return !!(this.remote.user && this.remote.token); }
  remoteOn(): boolean { return R.remoteOn(this.remote); }
  private get onboarded() { return !!(this.store.state.core.settings as any).onboarded || !!(this.store.state.modules.rutina as any)?.items?.length; }
  private setRemote(r: any) { this.remote = r; R.saveRemote(r); this.notify(); }
  private setGh(g: any) { this.gh = g; G.saveGithub(g); this.notify(); }
  private setBridge(m: any) { this.bridge = m; try { localStorage.setItem(BRIDGE_KEY, JSON.stringify(m)); } catch { /* sin espacio */ } this.notify(); }

  /** Aplica un estado v1 que viene de fuera (servidor, GitHub, agentes). */
  private apply(v1: any) {
    this.applying = true;
    try { this.store.update((s) => v2from(v1, s)); } finally { this.applying = false; }
  }

  /** Tras un cambio hecho aquí: se sube al servidor y a la carpeta en unos segundos. */
  soon() {
    if (this.applying || (!(this.store.state.core.settings as any).mcp && !this.remoteOn())) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { this.syncBridge(); this.syncRemote(); }, 2500);
  }

  // ——— Servidor de Entropía ———
  async syncRemote({ quiet = true } = {}) {
    if (!this.remoteOn() || this.busy.remote) return;
    if (!navigator.onLine) { if (!quiet) this.toast('Sin conexión'); return; }
    this.busy.remote = true; this.notify();
    let note: string | null = null;
    try {
      const v1 = toV1(this.store.state);
      const r = await R.syncRemote(v1, this.remote, { changedAt: changedAt() });
      this.remote = r.remote; R.saveRemote(this.remote);
      const withS = ACT.withSessions(r.state, this.remote.sessions);
      if (withS !== v1) this.apply(withS);
      if (r.applied.length) note = `${r.applied.length} ${r.applied.length === 1 ? 'cambio' : 'cambios'} de agentes externos aplicados`;
      if (r.failed.length) note = `${note ? `${note}. ` : ''}${r.failed.length} no se pudieron aplicar`;
      if (r.pulled === 'bajado' && !quiet) note = 'Traídos los cambios de tus otros dispositivos';
      if (!note && !quiet) note = 'Sincronizado con el servidor';
    } catch (err: any) {
      this.remote = { ...this.remote, error: err.message }; R.saveRemote(this.remote);
      if (!quiet) note = err.message;
    } finally {
      this.busy.remote = false; this.notify();
      if (note) this.toast(note);
    }
  }

  connectServer(url: string, token: string): string | null {
    const u = R.cleanUrl(url);
    if (!u) return 'La dirección debe empezar por https://';
    if (!token.trim()) return 'Falta el token.';
    this.setRemote({ ...this.remote, url: u, token: token.trim(), error: null, seen: [] });
    this.syncRemote({ quiet: false });
    return null;
  }
  forgetServer() { this.setRemote(R.loadRemote({ getItem: () => null })); }
  async sendMessage(projectId: string | null, text: string) {
    const r = await R.sendMessage(this.remote, projectId, text);
    this.setRemote({ ...this.remote, messages: [r.mensaje, ...this.remote.messages] });
  }
  async deleteMessage(id: string) {
    await R.deleteMessage(this.remote, id);
    this.setRemote({ ...this.remote, messages: this.remote.messages.filter((m: any) => m.id !== id) });
  }

  // ——— Cuenta ———
  private authLoading: Promise<any> | null = null;
  loadAuthConfig(force = false): Promise<any> {
    if (this.auth.config && !this.auth.config.error && !force) return Promise.resolve(this.auth.config);
    return (this.authLoading ||= this.fetchAuthConfig().finally(() => { this.authLoading = null; }));
  }
  private async fetchAuthConfig() {
    const server = this.serverUrl();
    if (!server) { this.auth = { ...this.auth, config: { methods: {}, error: 'No hay servidor de cuentas configurado.' } }; this.notify(); return this.auth.config; }
    try { this.auth = { ...this.auth, config: await A.authConfig(server) }; } catch (err: any) { this.auth = { ...this.auth, config: { methods: {}, error: err.message } }; }
    this.notify();
    return this.auth.config;
  }
  private setAuth(p: Partial<Auth>) { this.auth = { ...this.auth, ...p }; this.notify(); }
  async startEmail(email: string) {
    if (this.auth.config?.turnstile && !this.auth.ts) { this.setAuth({ error: 'Espera a que termine la comprobación anti-robots.' }); return; }
    this.setAuth({ email, busy: true, error: '' });
    try {
      await A.startEmail(this.serverUrl(), { email, back: appBack(), turnstile: this.auth.ts });
      this.setAuth({ step: 'codigo', sentAt: Date.now(), busy: false });
    } catch (err: any) { this.setAuth({ busy: false, error: err.message, ts: '' }); }
  }
  async resend() {
    this.setAuth({ busy: true, error: '' });
    try { await A.startEmail(this.serverUrl(), { email: this.auth.email, back: appBack(), turnstile: this.auth.ts }); this.setAuth({ sentAt: Date.now() }); this.toast('Código reenviado'); } catch (err: any) { this.setAuth({ error: err.message }); }
    this.setAuth({ busy: false });
  }
  async verify(code: string): Promise<boolean> {
    const c = code.replace(/\D/g, '');
    if (c.length !== 6) { this.setAuth({ error: 'Escribe las 6 cifras.' }); return false; }
    this.setAuth({ busy: true, error: '' });
    const server = this.serverUrl();
    try { await this.afterLogin(await A.verifyEmail(server, { email: this.auth.email, code: c, device: deviceLabel() }), server); this.setAuth({ busy: false, step: 'inicio' }); return true; } catch (err: any) { this.setAuth({ busy: false, error: err.message }); return false; }
  }
  async oauth(provider: string) {
    this.setAuth({ busy: true, error: '' });
    try { location.href = (await A.oauthStart(this.serverUrl(), { provider, back: appBack() })).url; } catch (err: any) { this.setAuth({ busy: false, error: err.message }); }
  }
  async link(provider: string) {
    try { location.href = (await A.oauthStart(this.remote.url, { provider, back: appBack(), token: this.remote.token })).url; } catch (err: any) { this.toast(err.message); }
  }

  /** Al entrar: guarda la sesión y decide qué hacer con los datos de este dispositivo. */
  private async afterLogin(r: any, server: string) {
    this.setRemote({ ...this.remote, url: server, token: r.token, user: r.user, error: null, seen: [], at: null, baseAt: null });
    this.acct = null;
    let acc = null;
    try { acc = await A.accountState(this.remote); } catch (err: any) { this.toast(err.message); }
    const v1 = toV1(this.store.state);
    const plan = A.firstSyncPlan(v1, acc, this.onboarded);
    if (plan === 'preguntar') { this.datos = { account: acc }; this.notify(); return; }
    if (plan === 'bajar') {
      this.apply({ ...acc.state, settings: { ...acc.state.settings, onboarded: true } });
      this.setRemote({ ...this.remote, at: new Date().toISOString(), baseAt: acc.exportedAt });
      this.toast(`Hola, ${r.user.name}. Tus datos ya están aquí`);
    } else this.toast(r.nuevo ? `Cuenta creada. Hola, ${r.user.name}` : `Hola, ${r.user.name}`);
    this.syncRemote();
  }

  resolveDatos(pick: 'juntar' | 'cuenta' | 'dispositivo') {
    const v1 = toV1(this.store.state);
    try { localStorage.setItem(UNDO_KEY, JSON.stringify(v1)); } catch { /* sin espacio */ }
    const acc = this.datos.account.state;
    const next = pick === 'cuenta' ? { ...acc, settings: { ...acc.settings, onboarded: true } } : pick === 'juntar' ? A.mergeStates(v1, acc) : null;
    this.datos = null;
    if (next) this.apply(next);
    // A partir de aquí manda este dispositivo: la siguiente sincronización sube lo elegido.
    this.setRemote({ ...this.remote, at: new Date().toISOString(), baseAt: new Date().toISOString() });
    markChanged();
    this.toast(pick === 'cuenta' ? 'Listo: usas los datos de tu cuenta' : pick === 'juntar' ? 'Listo: datos juntados' : 'Listo: se suben los de este dispositivo');
    this.syncRemote();
  }

  async refreshAccount() {
    if (!this.signedIn() || this.busy.acct) return;
    this.busy.acct = true;
    try { this.acct = await A.getMe(this.remote); this.remote = { ...this.remote, user: this.acct.user }; R.saveRemote(this.remote); } catch (err: any) {
      if (err.status === 401) this.remote = { ...this.remote, error: 'Tu sesión ha caducado. Vuelve a entrar.' }, R.saveRemote(this.remote);
      else this.toast(err.message);
    } finally { this.busy.acct = false; this.notify(); }
  }
  async acctCall(fn: string, ...args: any[]): Promise<any> {
    try { const r = await A[fn](this.remote, ...args); await this.refreshAccount(); return r; } catch (err: any) { this.toast(err.message); return null; }
  }
  async rename(name: string) {
    try { const r = await A.renameMe(this.remote, name); this.setRemote({ ...this.remote, user: r.user }); this.toast('Nombre guardado'); } catch (err: any) { this.toast(err.message); }
  }
  async createKey(name: string) { const k = await this.acctCall('newKey', name || deviceLabel()); if (k) { this.newKey = k; this.notify(); } }

  /** Cierra la sesión. Con keep=false también borra los datos de este dispositivo. */
  async logout(keep: boolean, wipe: () => void) {
    try { await A.logout(this.remote); } catch { /* la sesión se olvida igual aquí */ }
    this.acct = null;
    this.forgetServer();
    if (!keep) wipe();
    this.toast(keep ? 'Sesión cerrada. Tus datos siguen en este dispositivo' : 'Sesión cerrada y datos borrados de este dispositivo');
  }
  async deleteAccount(confirm: string): Promise<boolean> {
    try { await A.deleteAccount(this.remote, confirm); this.forgetServer(); this.toast('Cuenta borrada. Este dispositivo conserva sus datos'); return true; } catch (err: any) { this.toast(err.message); return false; }
  }

  // ——— GitHub ———
  private ghRefreshing: Promise<void> | null = null;
  private async ensureGithub() {
    if (!G.needsRefresh(this.gh) || !this.serverUrl()) return;
    this.ghRefreshing ||= (async () => {
      try { this.gh = G.connectedGithub(this.gh, { ...(await A.githubRefresh(this.serverUrl(), this.gh.refresh)), login: this.gh.login }); } catch (err: any) {
        if (err.status === 401) this.gh = { ...G.disconnectedGithub(this.gh), error: 'La conexión con GitHub ha caducado. Vuelve a conectar en Ajustes.' };
      } finally { G.saveGithub(this.gh); this.ghRefreshing = null; }
    })();
    await this.ghRefreshing;
  }
  githubProjects() { return G.githubProjects(toV1(this.store.state)); }
  async connectGithub() {
    const server = this.serverUrl();
    if (!server) { this.toast('No hay servidor configurado'); return; }
    this.busy.ghConnect = true; this.notify();
    try { location.href = (await A.githubConnect(server, appBack())).url; } catch (err: any) { this.busy.ghConnect = false; this.notify(); this.toast(err.message); }
  }
  setGithubToken(token: string) { this.setGh({ ...this.gh, token: token.trim(), login: '', via: '' }); this.syncGithub({ quiet: false }); }
  disconnectGithub() { this.setGh(G.disconnectedGithub(this.gh)); }

  maybeGithub() {
    if (!navigator.onLine || !this.githubProjects().length) return;
    if (this.gh.at && Date.now() - new Date(this.gh.at).getTime() < 3 * 3600e3) return;
    this.syncGithub();
  }
  async syncGithub({ quiet = true } = {}) {
    if (this.busy.gh) return;
    if (!this.githubProjects().length) { if (!quiet) this.toast('Ningún proyecto tiene enlazado un repositorio de GitHub'); return; }
    if (!navigator.onLine) { if (!quiet) this.toast('Sin conexión'); return; }
    this.busy.gh = true; this.notify();
    let note: string | null = null;
    try {
      await this.ensureGithub();
      const v1 = toV1(this.store.state);
      const r = await G.syncGithub(v1, this.gh, { today: todayKey() });
      const err = r.errors[0];
      this.gh = { ...r.gh, at: new Date().toISOString(), error: err ? (err.project ? `«${err.project.name}»: ${err.error}` : err.error) : null };
      G.saveGithub(this.gh);
      if (r.state !== v1) this.apply(r.state);
      if (r.added) note = `${r.added} ${r.added === 1 ? 'logro nuevo' : 'logros nuevos'} desde GitHub`;
      else if (!quiet) note = this.gh.error || 'GitHub: nada nuevo';
    } finally { this.busy.gh = false; this.notify(); if (note) this.toast(note); }
  }
  async scanGithub() {
    this.ghScan = 'busy'; this.notify();
    try { await this.ensureGithub(); this.ghScan = await G.scanYears({ token: this.gh.token }); } catch (err: any) { this.ghScan = err.message || 'No se pudo hablar con GitHub.'; }
    this.notify();
  }
  async importGithub(years: number[]) {
    if (!years.length) { this.toast('Marca al menos un año'); return; }
    let note = '';
    try {
      await this.ensureGithub();
      const v1 = toV1(this.store.state);
      const r = await G.importHistory(v1, years, { token: this.gh.token, onYear: (y: number) => { this.ghImport = `Trayendo ${y}…`; this.notify(); } });
      if (r.state !== v1) this.apply(r.state);
      const n = Object.values(r.repos as Record<string, number>).reduce((a, b) => a + b, 0);
      const nr = Object.keys(r.repos).length;
      note = n ? `${n} ${n === 1 ? 'commit' : 'commits'} de ${nr} ${nr === 1 ? 'repositorio' : 'repositorios'} en ${r.days} ${r.days === 1 ? 'día' : 'días'}` : 'No había commits en esos años';
    } catch (err: any) { note = err.message || 'No se pudo traer el historial'; } finally { this.ghImport = null; this.notify(); this.toast(note); }
  }
  unlinkedRepos() {
    const v1 = toV1(this.store.state);
    return (ACT as any).unlinkedRepos(v1, (L1 as any).projectRepos(v1)) as { repo: string; commits: number }[];
  }

  // ——— Carpeta del vault (MCP) ———
  async syncBridge({ ask = false, choose = false, quiet = true } = {}) {
    if (!(this.store.state.core.settings as any).mcp || !V.vaultSupported() || this.busy.bridge) return;
    this.busy.bridge = true; this.notify();
    let note: string | null = null;
    try {
      const f = await V.bridgeFolder({ ask, choose });
      if (!f) { this.bridgeAsk = true; return; }
      this.bridgeAsk = false;
      const memo = { ...this.bridge };
      const seen = new Set<string>(memo.seen || []);
      const inbox = B.parseInbox(await V.readText(f.dir, B.INBOX_FILE));
      if (inbox.ops.length) {
        const v1 = toV1(this.store.state);
        const r = B.applyOps(v1, inbox.ops, seen);
        const done = new Set([...r.applied, ...r.failed.map((x: any) => x.op)].map((o: any) => o.id));
        const fresh = r.applied.filter((o: any) => !seen.has(o.id)).length;
        memo.seen = [...new Set([...seen, ...done])].slice(-300);
        memo.failed = [...r.failed.map((x: any) => ({ text: B.describeOp(x.op), error: x.error, at: new Date().toISOString() })), ...(memo.failed || [])].slice(0, 10);
        this.setBridge(memo); // antes de vaciar la bandeja, para no aplicar nada dos veces
        if (r.state !== v1) this.apply(r.state);
        const again = B.parseInbox(await V.readText(f.dir, B.INBOX_FILE));
        await V.writeText(f.dir, B.INBOX_FILE, B.inboxText({ ...again, ops: again.ops.filter((o: any) => !done.has(o.id)) }));
        if (fresh) note = `${fresh} ${fresh === 1 ? 'cambio' : 'cambios'} de agentes externos aplicados`;
        if (r.failed.length) note = `${note ? `${note}. ` : ''}${r.failed.length} no se pudieron aplicar (mira Ajustes)`;
      }
      await V.writeText(f.dir, B.STATE_FILE, B.stateFileText(toV1(this.store.state)));
      this.setBridge({ ...memo, at: new Date().toISOString(), root: f.root, error: null });
      if (!note && !quiet) note = 'Carpeta sincronizada';
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        this.setBridge({ ...this.bridge, error: err?.message || 'Error al escribir en la carpeta.' });
        if (!quiet) note = 'No se pudo sincronizar con la carpeta';
      }
    } finally { this.busy.bridge = false; this.notify(); if (note) this.toast(note); }
  }

  // ——— Vueltas de inicio de sesión y de GitHub (?acceso=…, ?github=…) ———
  async handleReturns() {
    const ret = A.readReturn(location.href);
    if (ret) {
      history.replaceState(null, '', ret.clean);
      if (ret.error) { this.toast(ret.error); return; }
      if (ret.linked) { this.toast(`${PROVIDER_LABELS[ret.linked] || ret.linked} vinculado a tu cuenta`); this.refreshAccount(); return; }
      const server = this.serverUrl();
      if (!server) { this.toast('No hay servidor de cuentas configurado'); return; }
      this.toast('Entrando…');
      try { await this.afterLogin(await A.redeemTicket(server, { ticket: ret.ticket, device: deviceLabel() }), server); } catch (err: any) { this.toast(err.message); }
      return;
    }
    const g = G.readGithubReturn(location.href);
    if (!g) return;
    history.replaceState(null, '', g.clean);
    if (g.error) { this.toast(g.error); return; }
    if (g.installed && !g.ticket) { this.toast('Repos actualizados en GitHub'); return; }
    const server = this.serverUrl();
    if (!server) return;
    try {
      this.setGh(G.connectedGithub(this.gh, await A.githubTicket(server, g.ticket)));
      // Una GitHub App sin instalar no ve ningún repo: se manda a elegirlos y GitHub vuelve aquí.
      if (this.gh.refresh) {
        const cfg = await this.loadAuthConfig();
        const slug = cfg?.githubApp;
        if (slug && (await G.countInstallations(this.gh.token)) === 0) { this.toast('Ahora elige qué repos ve Entropía'); location.href = G.installUrl(slug); return; }
      }
      this.toast(`GitHub conectado${this.gh.login ? ` como @${this.gh.login}` : ''}`);
      this.syncGithub();
    } catch (err: any) { this.toast(err.message); }
  }
}
