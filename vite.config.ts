import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const pages = ['landing', 'index', 'admin', 'kandang', 'eggs'];

/**
 * Gambar/foto dirujuk lewat string di dalam kode ("./src/assets/...") dan tidak ikut
 * diproses Vite. Salin apa adanya ke dist agar jalur relatif yang sama tetap berlaku.
 */
function copyAssets(): Plugin {
  return {
    name: 'copy-src-assets',
    apply: 'build',
    closeBundle() {
      const from = resolve(import.meta.dirname, 'src/assets');
      if (existsSync(from)) cpSync(from, resolve(import.meta.dirname, 'dist/src/assets'), { recursive: true });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [copyAssets()],
  build: {
    target: 'es2022', // landing memakai top-level await
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])) },
  },
  server: {
    port: 5173,
    // API backend (Fastify :3000). Cookie sesi tetap satu origin saat pengembangan.
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
