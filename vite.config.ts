import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// La versión nueva vive en app/ y se publica en la raíz; la anterior, en /antigua/.
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [preact()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174 },
  test: { root: '.', include: ['app/src/**/*.test.ts'], environment: 'node' },
});
