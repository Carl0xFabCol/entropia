import { useEffect, useState } from 'preact/hooks';
import type { Store } from '../core/store';
import type { AiStore } from '../ai/bridge';
import { toV1, fromV1, updateModule } from '../core/state';
import { v2from } from '../core/legacy';
import { fromKey } from '../core/dates';
import { download } from './download';
import { Icon, ICONS } from './Icon';
import { Sheet } from './Sheet';
import type { Connections } from '../sync/connections';
import { AccountSection } from './Cuenta';
import { GithubSection, McpSection, ServidorSection } from './Conexiones';
import * as B1 from '../../../js/backup.js';
import * as L1 from '../../../js/logic.js';
import * as S1 from '../../../js/store.js';
import * as R1 from '../../../js/reminders.js';

const { makeBackup, backupFileName, readBackup, summarize, isEmpty } = B1 as any;
const { toCSV } = L1 as any;
const { emptyState: emptyV1, normalize: normalizeV1 } = S1 as any;
const reminders = R1 as any;
export const UNDO_KEY = 'entropia:antes-de-restaurar';
declare const __APP_VERSION__: string;

/** Guarda la copia: en el móvil abre «Compartir»; si no se puede, la descarga. */
async function shareOrDownload(name: string, text: string, type: string): Promise<boolean> {
  const file = typeof File === 'function' ? new File([text], name, { type }) : null;
  if (file && matchMedia('(pointer: coarse)').matches && (navigator as any).canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Copia de Entropía' }); return true; } catch (err: any) { if (err?.name === 'AbortError') return false; }
  }
  download(name, text, type);
  return true;
}

let installEvent: any = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
function Summary({ st }: { st: any }) {
  const s = summarize(st);
  return (
    <ul class="ul">
      <li>{plural(s.goals, 'objetivo', 'objetivos')}</li>
      <li>{plural(s.habits, 'hábito activo', 'hábitos activos')}{s.events ? ` y ${plural(s.events, 'evento', 'eventos')}` : ''}</li>
      <li>{plural(s.days, 'día con marcas', 'días con marcas')}</li>
      {s.notes > 0 && <li>{plural(s.notes, 'nota', 'notas')}</li>}
      {(st.projects?.length || 0) > 0 && <li>{plural(st.projects.length, 'proyecto', 'proyectos')}</li>}
      {(st.money?.length || 0) > 0 && <li>{plural(st.money.length, 'movimiento', 'movimientos')} de dinero</li>}
    </ul>
  );
}

/** Borra todos los datos de este dispositivo (también la IA). */
export function wipeDevice(store: Store, ai: AiStore) {
  ai.stop();
  for (const k of ['entropia:ia', 'entropia:ia-borrador', UNDO_KEY]) { try { localStorage.removeItem(k); } catch { /* nada */ } }
  ai.reload();
  store.update((s) => ({ ...fromV1(emptyV1()), core: { ...fromV1(emptyV1()).core, enabled: s.core.enabled } }));
}

export function Ajustes({ store, ai, conn, today, onDone }: { store: Store; ai: AiStore; conn: Connections; today: string; onDone: (msg: string) => void }) {
  const core = store.state.core.settings as Record<string, any>;
  const rs = ((store.state.modules.rutina as any)?.settings || {}) as Record<string, any>;
  const [pending, setPending] = useState<{ state: any; exportedAt: string | null } | null>(null);
  const [wipe, setWipe] = useState(false);
  const [perm, setPerm] = useState<string>(reminders.permission());
  const [, force] = useState(0);
  const hasUndo = (() => { try { return !!localStorage.getItem(UNDO_KEY); } catch { return false; } })();
  const setCore = (k: string, v: unknown) => store.update((st) => ({ ...st, core: { ...st.core, settings: { ...st.core.settings, [k]: v } } }));
  const setRutina = async (k: string, v: string) => {
    if (v && reminders.permission() === 'default') setPerm(await reminders.askPermission());
    store.update((st) => updateModule<any>(st, 'rutina', (r) => ({ ...r, settings: { ...r.settings, [k]: v || null } })));
  };
  const last = core.lastBackup as string | undefined;
  const days = last ? Math.round((fromKey(today).getTime() - fromKey(last).getTime()) / 864e5) : null;

  const exportJson = async () => {
    const v1 = { ...toV1(store.state), settings: { ...toV1(store.state).settings, lastBackup: today } };
    if (!(await shareOrDownload(backupFileName(today), JSON.stringify(makeBackup(v1), null, 2), 'application/json'))) return;
    setCore('lastBackup', today);
    onDone('Copia guardada. Guárdala fuera de este dispositivo');
  };
  const onFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 20e6) { onDone('Ese archivo es demasiado grande para ser una copia'); return; }
    const r = readBackup(await file.text());
    if (!r.ok) { onDone(r.error); return; }
    setPending({ state: r.state, exportedAt: r.exportedAt });
  };
  const restore = () => {
    const cur = toV1(store.state);
    if (!isEmpty(cur)) { try { localStorage.setItem(UNDO_KEY, JSON.stringify(cur)); } catch { /* sin espacio: se restaura igual */ } }
    store.update((s) => v2from(pending!.state, s));
    (document.querySelector('dialog.sheet') as HTMLDialogElement | null)?.close();
    onDone('Copia restaurada. Todo sigue donde lo dejaste');
  };
  const undoRestore = () => {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(UNDO_KEY) || 'null'); localStorage.removeItem(UNDO_KEY); } catch { /* nada */ }
    if (prev) { store.update((s) => v2from(normalizeV1(prev), s)); onDone('Has vuelto a los datos de antes'); } else force((n) => n + 1);
  };
  const wipeAll = () => {
    if (!wipe) { setWipe(true); return; }
    wipeDevice(store, ai);
    setWipe(false);
    onDone('Datos borrados');
  };
  useEffect(() => () => setWipe(false), []);

  const when = pending?.exportedAt ? new Date(pending.exportedAt) : null;
  return (
    <>
      <div style="display:flex;align-items:center;gap:8px">
        <a href="#/modulos" class="back" aria-label="Volver a Módulos"><Icon d={ICONS.back} color="var(--text)" /></a>
        <h1 style="flex:1;margin:0">Ajustes</h1>
      </div>

      <AccountSection conn={conn} store={store} onWipe={() => wipeDevice(store, ai)} />
      <section class="card stack">
        <label class="setting">
          <span>Tema claro</span>
          <input type="checkbox" role="switch" class="switch" checked={core.theme === 'light'} onChange={(e) => setCore('theme', e.currentTarget.checked ? 'light' : 'dark')} />
        </label>
      </section>

      <section class="card stack">
        <h2>Avisos</h2>
        <label class="setting"><span>Recordatorio diario</span>
          <input class="input time" type="time" value={rs.reminder || ''} onChange={(e) => setRutina('reminder', e.currentTarget.value)} /></label>
        <label class="setting"><span>Aviso de cierre del día</span>
          <input class="input time" type="time" value={rs.closeReminder || ''} onChange={(e) => setRutina('closeReminder', e.currentTarget.value)} /></label>
        <p class="muted" style="margin:0">{perm === 'unsupported' ? 'Este navegador no permite avisos.' : perm === 'denied' ? 'Los avisos están bloqueados en el navegador; actívalos en los ajustes del sitio.' : 'Deja la hora vacía para desactivarlo. Solo avisa si te queda algo por hacer, y mientras la app sigue abierta o en segundo plano.'}</p>
      </section>

      <section class="card stack">
        <h2>Inteligencia artificial</h2>
        <p class="muted" style="margin:0">Claves, modelos, confirmaciones, memoria y consumo están en la pantalla de la IA.</p>
        <a class="btn" style="display:flex;align-items:center;justify-content:center" href="#/ia">Abrir la IA</a>
      </section>

      <GithubSection conn={conn} store={store} today={today} />
      <ServidorSection conn={conn} />
      <McpSection conn={conn} store={store} />

      <section class="card stack">
        <h2>Tus datos</h2>
        <p class="muted" style="margin:0">{conn.signedIn() ? 'Todo se guarda en este dispositivo y en tu cuenta' : 'Todo se guarda en este dispositivo'} (salvo lo que envías a la IA cuando hablas con ella). La copia es un archivo con todo: guárdala en la nube o envíatela, y restáurala en otro dispositivo para seguir donde lo dejaste.</p>
        <p class="muted" style="margin:0">{days === null ? 'Aún no has guardado ninguna copia.' : `Última copia: ${days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`}${days >= 30 ? '. Conviene guardar otra.' : '.'}`}</p>
        <button class="btn primary block" onClick={exportJson}>Guardar copia de seguridad</button>
        <label class="btn block filebtn">Restaurar una copia<input type="file" accept=".json,application/json,text/plain" class="sr" onChange={onFile} /></label>
        {hasUndo && <button class="btn block" onClick={undoRestore}>Deshacer la última restauración</button>}
        <button class="btn block" onClick={() => download(`entropia-${today}.csv`, toCSV(toV1(store.state)), 'text/csv')}>Exportar CSV (para hojas de cálculo)</button>
        {installEvent && <button class="btn block" onClick={async () => { await installEvent.prompt(); installEvent = null; force((n) => n + 1); }}>Instalar Entropía</button>}
        <button class="btn danger block" onClick={wipeAll}>{wipe ? 'Toca otra vez para borrar todo' : 'Borrar todos los datos'}</button>
      </section>
      <p class="muted" style="text-align:center;margin:0">Entropía {typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''} · {conn.signedIn() ? 'con cuenta' : 'datos locales'}</p>

      {pending && (
        <Sheet title="Restaurar copia" onClose={() => setPending(null)}>
          <p class="muted" style="margin:0">Copia{when && !isNaN(when.getTime()) ? ` guardada el ${when.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}. Contiene:</p>
          <Summary st={pending.state} />
          {!isEmpty(toV1(store.state)) && (
            <>
              <p class="muted" style="margin:0"><b>Sustituirá todo lo que hay ahora en este dispositivo</b>:</p>
              <Summary st={toV1(store.state)} />
              <p class="muted" style="margin:0">Si te equivocas, podrás deshacerlo desde Ajustes.</p>
            </>
          )}
          <button class="btn primary block" onClick={restore}>Restaurar</button>
        </Sheet>
      )}
    </>
  );
}

/** Programa los avisos del día con la regla de la v1. */
export function scheduleReminders(store: Store, today: () => string, totals: () => { total: number; complete: number }) {
  const rs = ((store.state.modules.rutina as any)?.settings || {}) as Record<string, any>;
  reminders.schedule(rs, () => ({ key: today(), ...totals() }));
}
