import { useEffect, useRef, useState } from 'preact/hooks';
import { makeCtx } from '../core/state';
import { todayKey } from '../core/dates';
import { getModule } from '../core/registry';
import type { Store } from '../core/store';
import { Dock } from './Dock';
import { Inicio, Modulos, ModuleScreen } from './screens';
import { AiScreen } from './Ai';
import { Mapa } from './Mapa';
import type { AiStore } from '../ai/bridge';

const routeOf = () => location.hash.replace(/^#\/?/, '');

export function App({ store, ai }: { store: Store; ai: AiStore }) {
  const [state, setState] = useState(store.state);
  const [route, setRoute] = useState(routeOf());
  useEffect(() => store.subscribe(setState), [store]);
  useEffect(() => {
    const on = () => { setRoute(routeOf()); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const onDone = (msg: string) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 5000);
  };
  const undo = () => { store.undo(); setToast(null); };
  const ctx = makeCtx(state);
  const today = todayKey();
  const modId = route.startsWith('m/') ? route.slice(2) : null;
  const hint = modId === 'finanzas' ? 'Apunta o pregunta…' : 'Pide o apunta algo…';
  return (
    <div class="shell">
      <main class={`main${route === 'ia' ? ' ia' : ''}`}>
        {route !== 'ia' && <p class="preview">
          Versión nueva en construcción. Ya tiene tareas, proyectos, finanzas, notas, el mapa y la IA. Los ajustes, la copia de seguridad, la cuenta y GitHub siguen en la <a href="./antigua/">versión anterior</a>: las dos comparten tus datos.
        </p>}
        {route === 'ia' ? <AiScreen store={store} ai={ai} today={today} onDone={onDone} />
          : modId && getModule(modId) ? <ModuleScreen id={modId} ctx={ctx} store={store} today={today} onDone={onDone} />
          : route === 'mapa' ? <Mapa ctx={ctx} today={today} store={store} onDone={onDone} />
          : route === 'modulos' ? <Modulos ctx={ctx} store={store} />
          : <Inicio ctx={ctx} today={today} store={store} onDone={onDone} />}
      </main>
      {toast && (
        <div class="toast" role="status">
          <span>{toast}</span>
          {store.canUndo && <button onClick={undo}>Deshacer</button>}
        </div>
      )}
      {route !== 'ia' && <Dock route={route} hint={hint} />}
    </div>
  );
}
