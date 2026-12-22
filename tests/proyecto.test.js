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
