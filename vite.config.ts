import { cpSync, existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { renderPage } from './scripts/pages.ts';

const root = import.meta.dirname;
const entry = resolve(root, 'index.html').replaceAll('\\', '/');

/** index.html tidak ada di disk: dibuat dari scripts/pages.ts, baik saat build maupun dev. */
function virtualIndex(): Plugin {
  const isEntry = (id: string) => id.replaceAll('\\', '/') === entry;
  return {
    name: 'virtual-index',
    enforce: 'pre',
    resolveId: (id) => (isEntry(id) ? id : null),
    load: (id) => (isEntry(id) ? renderPage() : null),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' || !req.headers.accept?.includes('text/html')) return next();
        server.transformIndexHtml(req.url ?? '/', renderPage()).then((html) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        }, next);
      });
    },
  };
}

/** Sumber mentah yang tidak dirujuk kode: jangan ikut ter-hosting (musik saja ±233 MB). */
const notShipped = new Set(['musik-kandang', 'kolab top.png', 'logo-smart-poultry.png', 'contoh di landing page.png', 'example.png', 'lottie']);

/** Gambar dirujuk lewat string ("/src/assets/..."); salin ke dist agar jalurnya tetap berlaku. */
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

/** Versi aplikasi dari package.json, ditampilkan di halaman login. */
const appVersion = (JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }).version;

export default defineConfig({
  base: '/',
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [virtualIndex(), react(), copyAssets()],
  build: { target: 'es2022', rollupOptions: { input: entry } },
  server: {
    port: 5173,
    // API backend (Fastify :3000). Cookie sesi tetap satu origin saat pengembangan.
    // Backend membandingkan header Origin dengan Host (guard CSRF). Saat dev,
    // Origin = localhost:5173 sedangkan Host diteruskan 127.0.0.1:3000, jadi
    // semua POST ditolak "bad_origin". Host ditulis ulang agar cocok.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            const origin = req.headers.origin;
            if (!origin) return;
            try {
              proxyReq.setHeader('host', new URL(origin).host);
            } catch { /* Origin: null */ }
          });
        },
      },
    },
  },
});
