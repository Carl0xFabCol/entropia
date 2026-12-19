import { render } from 'preact';
import './ui/app.css';
import { registerBuiltins } from './modules';
import { loadOrMigrate, Store } from './core/store';
import { normalize as normalizeV1 } from '../../js/store.js';
import { App } from './ui/App';

registerBuiltins();
// Fase 1: solo lectura. Se migra en memoria cada vez y no se escribe nada;
// el paso definitivo (guardar la v2 con copia de la v1) llega con la fase 2.
const { state, migrated } = loadOrMigrate(localStorage, normalizeV1, false);
const store = new Store(state, null);
render(<App store={store} migrated={migrated} />, document.getElementById('app')!);
