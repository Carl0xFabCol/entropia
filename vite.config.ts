import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// La versión nueva vive en app/ y se publica en la raíz; la anterior, en /antigua/.
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [preact()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: { port: 5174 },
  test: { root: '.', include: ['app/src/**/*.test.ts'], environment: 'node' },
});
