// Guardar notas en una carpeta del ordenador (por ejemplo, el vault de Obsidian).
// Solo en navegadores con acceso a carpetas (Chrome y Edge de escritorio). La carpeta
// elegida se recuerda en IndexedDB; el navegador vuelve a pedir permiso cuando toca.

const DB = 'entropia-vault';
const STORE = 'handles';
const FOLDER = 'Entropía';

export const vaultSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => { resolve(req?.result); open.result.close(); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

export async function savedVault() {
  try { return (await idb('readonly', (s) => s.get('vault'))) || null; } catch { return null; }
}

export async function forgetVault() {
  try { await idb('readwrite', (s) => s.delete('vault')); } catch { /* nada guardado */ }
}

async function allowed(handle) {
  const opts = { mode: 'readwrite' };
  if ((await handle.queryPermission?.(opts)) === 'granted') return true;
  return (await handle.requestPermission?.(opts)) === 'granted';
}

/** Pide la carpeta (o usa la guardada) y escribe `Entropía/<sub>/<name>`. Devuelve la ruta o lanza. */
export async function writeToVault(sub, name, text, { choose = false } = {}) {
  let dir = choose ? null : await savedVault();
  if (dir && !(await allowed(dir))) dir = null;
  if (!dir) {
    dir = await window.showDirectoryPicker({ id: 'entropia-vault', mode: 'readwrite' });
    try { await idb('readwrite', (s) => s.put(dir, 'vault')); } catch { /* se pedirá otra vez */ }
  }
  const base = await dir.getDirectoryHandle(FOLDER, { create: true });
  const folder = await base.getDirectoryHandle(sub, { create: true });
  const file = await folder.getFileHandle(name, { create: true });
  const w = await file.createWritable();
  await w.write(text);
  await w.close();
  return `${dir.name}/${FOLDER}/${sub}/${name}`;
}

/**
 * Carpeta «Entropía» del vault para el puente con agentes externos (MCP).
 * Sin `ask` no abre ningún diálogo: devuelve null si falta la carpeta o el permiso
 * (pedir permiso necesita un toque de la persona).
 */
export async function bridgeFolder({ ask = false, choose = false } = {}) {
  let dir = choose ? null : await savedVault();
  if (dir) {
    const opts = { mode: 'readwrite' };
    let ok = (await dir.queryPermission?.(opts)) === 'granted';
    if (!ok && ask) ok = (await dir.requestPermission?.(opts)) === 'granted';
    if (!ok) dir = null;
  }
  if (!dir) {
    if (!ask) return null;
    dir = await window.showDirectoryPicker({ id: 'entropia-vault', mode: 'readwrite' });
    try { await idb('readwrite', (s) => s.put(dir, 'vault')); } catch { /* se pedirá otra vez */ }
  }
  return { root: dir.name, dir: await dir.getDirectoryHandle(FOLDER, { create: true }) };
}

export async function readText(dir, name) {
  try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; }
}

export async function writeText(dir, name, text) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text);
  await w.close();
}
