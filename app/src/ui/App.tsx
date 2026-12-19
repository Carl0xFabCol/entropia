import { useEffect, useRef, useState } from 'preact/hooks';
import { makeCtx } from '../core/state';
import { todayKey } from '../core/dates';
import { getModule } from '../core/registry';
import type { Store } from '../core/store';
import { Dock } from './Dock';
import { Inicio, Modulos, ModuleScreen } from './screens';

const routeOf = () => location.hash.replace(/^#\/?/, '');

export function App({ store, migrated }: { store: Store; migrated: boolean }) {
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
      <main class="main">
        <p class="preview">
          Versión nueva en construcción. Aquí ya marcas tareas y cierras hitos. Para apuntar gastos o usar la IA, abre la <a href="./antigua/">versión anterior</a>: {migrated ? 'las dos comparten tus datos.' : 'empieza allí y tus datos aparecerán aquí.'}
        </p>
        {modId && getModule(modId) ? <ModuleScreen id={modId} ctx={ctx} store={store} today={today} />
          : route === 'modulos' ? <Modulos ctx={ctx} store={store} />
          : <Inicio ctx={ctx} today={today} store={store} onDone={onDone} />}
      </main>
      {toast && (
        <div class="toast" role="status">
          <span>{toast}</span>
          {store.canUndo && <button onClick={undo}>Deshacer</button>}
        </div>
      )}
      <Dock route={route} hint={hint} />
    </div>
  );
}
