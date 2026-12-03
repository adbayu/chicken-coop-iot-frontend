import { cpSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { PAGES, renderPage } from './scripts/pages.ts';

const root = import.meta.dirname;
const names = Object.keys(PAGES);

/** Entry HTML tidak ada di disk: dibuat dari scripts/pages.ts, baik saat build maupun dev. */
function virtualPages(): Plugin {
  const ids = new Map(names.map((name) => [resolve(root, `${name}.html`).replaceAll('\\', '/'), name]));
  const find = (id: string) => ids.get(id.replaceAll('\\', '/'));
  return {
    name: 'virtual-pages',
    enforce: 'pre',
    resolveId: (id) => (find(id) ? id : null),
    load(id) {
      const name = find(id);
      return name ? renderPage(name) : null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '/').split('?')[0];
        const name = path === '/' ? 'index' : /^\/([a-z]+)\.html$/.exec(path)?.[1];
        if (!name || !Object.hasOwn(PAGES, name)) return next();
        server.transformIndexHtml(req.url ?? '/', renderPage(name)).then((html) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        }, next);
      });
    },
  };
}

/** Sumber mentah yang tidak dirujuk kode: jangan ikut ter-hosting (musik saja ±233 MB). */
const notShipped = new Set(['musik-kandang', 'kolab top.png', 'logo-smart-poultry.png', 'contoh di landing page.png', 'example.png', 'lottie']);

/**
 * Gambar/foto dirujuk lewat string di dalam kode ("./src/assets/...") dan tidak ikut
 * diproses Vite. Salin ke dist agar jalur relatif yang sama tetap berlaku.
 */
function copyAssets(): Plugin {
  return {
    name: 'copy-src-assets',
    apply: 'build',
    closeBundle() {
      const from = resolve(root, 'src/assets');
      if (existsSync(from)) {
        cpSync(from, resolve(root, 'dist/src/assets'), { recursive: true, filter: (src) => !notShipped.has(basename(src)) });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [virtualPages(), copyAssets()],
  build: {
    target: 'es2022', // landing memakai top-level await
    rollupOptions: { input: Object.fromEntries(names.map((p) => [p, resolve(root, `${p}.html`)])) },
  },
  server: {
    port: 5173,
    // API backend (Fastify :3000). Cookie sesi tetap satu origin saat pengembangan.
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
