/**
 * Entry point kandang.html.
 *
 * Markup dipindah ke src/kandang-markup.ts; logika interaksi tetap di
 * kandang.ts (tidak diubah). Modul logika meng-query DOM saat
 * dievaluasi, jadi markup harus sudah ada sebelum import dijalankan.
 */
import { MARKUP } from './kandang-markup.ts';

document.getElementById('app')!.innerHTML = MARKUP;

await import('./kandang.ts');
