// Diisi Vite saat build (lihat `define` di vite.config.ts); di luar Vite (mis. test Node) belum terdefinisi.
declare const __APP_VERSION__: string | undefined;
declare const __APP_COMMIT__: string | undefined;

const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const commit = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : '';

/** Label versi untuk ditampilkan, mis. "v0.1.0 · 55e6e5d". */
export const APP_VERSION = commit ? `v${version} · ${commit}` : `v${version}`;
