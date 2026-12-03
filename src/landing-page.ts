/**
 * Entry point landing.html.
 *
 * Markup dipindah ke src/landing-markup.ts; logika interaksi tetap di
 * landing.ts (tidak diubah). Modul logika meng-query DOM saat
 * dievaluasi, jadi markup harus sudah ada sebelum import dijalankan.
 */
import { MARKUP } from './landing-markup.ts';

document.getElementById('app')!.innerHTML = MARKUP;

await import('./landing.ts');
