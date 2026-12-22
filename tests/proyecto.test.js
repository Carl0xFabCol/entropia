// La app se publica sin compilar: un import a un archivo borrado o que falte en la caché la deja en blanco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const code = walk('js');

test('todos los imports apuntan a archivos que existen', () => {
  for (const f of code) {
    for (const [, p] of read(f).matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(join(root, posix.join(posix.dirname(f), p))), `${f} → ${p}`);
  }
});

test('la caché sin conexión lista justo los archivos que hay', () => {
  const shell = [...read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(shell.filter((f) => /^(js|css)\//.test(f)).sort(), [...code, ...walk('css')].sort());
  for (const f of shell) assert.ok(f === './' || existsSync(join(root, f)), f);
});

test('index.html pide todos los módulos de una vez', () => {
  const html = read('index.html');
  const pre = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...pre, 'js/app.js'].sort(), [...code].sort());
});

test('el despliegue cambia la versión de la caché: sin eso, los cambios no llegarían a nadie', () => {
  const line = read('sw.js').match(/const VERSION = '[^']+'/)[0];
  assert.ok(read('.github/workflows/pages.yml').includes(`s/${line}/`), line);
});

test('los juegos y simuladores no usan los atributos con los que el reproductor reparte sus botones', () => {
  for (const f of ['js/learn/games.js', 'js/learn/sims.js', 'js/learn/widgets.js']) assert.ok(!/data-(p|to|ask|act)[=\s>\]]/.test(read(f)), f);
});
