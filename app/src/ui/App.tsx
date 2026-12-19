import { useEffect, useRef, useState } from 'preact/hooks';
import { makeCtx } from '../core/state';
import { todayKey } from '../core/dates';
import { getModule } from '../core/registry';
import type { Store } from '../core/store';
import { Dock } from './Dock';
import { Inicio, Modulos, ModuleScreen } from './screens';
import { AiScreen } from './Ai';
import { Mapa } from './Mapa';
import { Ajustes } from './Ajustes';
import type { AiStore } from '../ai/bridge';
import type { Connections } from '../sync/connections';

const routeOf = () => location.hash.replace(/^#\/?/, '');

export function App({ store, ai, conn }: { store: Store; ai: AiStore; conn: Connections }) {
  const [state, setState] = useState(store.state);
  const [route, setRoute] = useState(routeOf());
  useEffect(() => store.subscribe(setState), [store]);
  useEffect(() => {
    const on = () => { setRoute(routeOf()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const [toast, setToast] = useState<{ msg: string; undo: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const onDone = (msg: string, undo = true) => {
    setToast({ msg, undo });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 5000);
  };
  // Avisos que llegan de fuera (sincronización, GitHub, vueltas de inicio de sesión).
  useEffect(() => {
    const on = () => { const q: string[] = (window as any).__avisos || []; const msg = q.splice(0).pop(); if (msg) onDone(msg, false); };
    on();
    addEventListener('entropia:aviso', on);
    return () => removeEventListener('entropia:aviso', on);
  }, []);
  const undo = () => { store.undo(); setToast(null); };
  const theme = (state.core.settings as any).theme === 'light' ? 'light' : 'dark';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#F7F4EF' : '#0E0D0C');
  }, [theme]);
  const ctx = makeCtx(state);
  const today = todayKey();
  const modId = route.startsWith('m/') ? route.slice(2) : null;
  const hint = modId === 'finanzas' ? 'Apunta o pregunta…' : 'Pide o apunta algo…';
  return (
    <div class="shell">
      <main class={`main${route === 'ia' ? ' ia' : ''}`}>
        {route !== 'ia' && <p class="preview">
          Esta es la versión nueva y ya hace todo lo de la anterior. La <a href="./antigua/">versión anterior</a> sigue abierta unos días más con los mismos datos.
        </p>}
        {route === 'ia' ? <AiScreen store={store} ai={ai} today={today} onDone={onDone} />
          : modId && getModule(modId) ? <ModuleScreen id={modId} ctx={ctx} store={store} today={today} onDone={onDone} />
          : route === 'ajustes' ? <Ajustes store={store} ai={ai} conn={conn} today={today} onDone={onDone} />
          : route === 'mapa' ? <Mapa ctx={ctx} today={today} store={store} onDone={onDone} />
          : route === 'modulos' ? <Modulos ctx={ctx} store={store} />
          : <Inicio ctx={ctx} today={today} store={store} onDone={onDone} />}
      </main>
      {toast && (
        <div class="toast" role="status">
          <span>{toast.msg}</span>
          {toast.undo && store.canUndo && <button onClick={undo}>Deshacer</button>}
        </div>
      )}
      {route !== 'ia' && <Dock route={route} hint={hint} />}
    </div>
  );
}
