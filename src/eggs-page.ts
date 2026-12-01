/**
 * Entry point eggs.html.
 *
 * Markup dipindah ke src/eggs-markup.ts; logika interaksi tetap di
 * eggs.ts (tidak diubah). Modul logika meng-query DOM saat
 * dievaluasi, jadi markup harus sudah ada sebelum import dijalankan.
 */
import { MARKUP } from './eggs-markup.ts';

document.getElementById('app')!.innerHTML = MARKUP;

await import('./eggs.ts');
