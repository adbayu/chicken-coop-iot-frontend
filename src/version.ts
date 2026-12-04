// Diisi Vite saat build (lihat `define` di vite.config.ts); di luar Vite (mis. test Node) belum terdefinisi.
declare const __APP_VERSION__: string | undefined;

/** Label versi untuk ditampilkan, mis. "v0.1.0". */
export const APP_VERSION = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}`;
