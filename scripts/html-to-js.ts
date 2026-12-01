/**
 * Konversi halaman HTML statis → pola JS murni.
 *
 * Pola yang dipakai sama seperti index.html & admin.html:
 *   <div id="app"></div>  →  JS mengisi markup →  JS halaman menginisialisasi
 *
 * Setiap halaman jadi 2 file:
 *   <nama>.html  — kerangka minimal (meta + css + #app + import)
 *   src/<nama>-markup.ts — markup halaman sebagai string
 *
 * Idempoten: kalau markup sudah dipindah, file tidak ditimpa lagi.
 *
 * Pakai: node scripts/html-to-js.ts [--dry]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DRY = process.argv.includes('--dry');

const PAGES = [
  { html: 'eggs.html',    js: 'eggs',    css: ['src/eggs.css'],    ver: 'eggs-22' },
  { html: 'kandang.html', js: 'kandang', css: ['src/kandang.css'], ver: 'kandang-29' },
  { html: 'landing.html', js: 'landing', css: ['src/landing.css'], ver: 'landing-js-1' },
];

/** Ambil isi <body> tanpa tag <script> & <link>, rapikan indentasi. */
function extractBody(html: string): string {
  const bodyOpen = html.indexOf('<body>');
  const bodyClose = html.lastIndexOf('</body>');
  if (bodyOpen < 0 || bodyClose < 0) throw new Error('tag <body> tidak ditemukan');

  let inner = html.slice(bodyOpen + '<body>'.length, bodyClose);
  // buang blok <script>…</script> dan tag <link …>
  inner = inner.replace(/<script[\s\S]*?<\/script>/gi, '');
  inner = inner.replace(/<link[^>]*>/gi, '');
  // buang komentar HTML kosong di tepi
  inner = inner.replace(/^\s*<!--[\s\S]*?-->\s*/g, '');
  return inner.replace(/\r\n/g, '\n').trim();
}

/** Kurangi indentasi bersama supaya string tidak menjorok jauh. */
function dedent(text: string): string {
  const lines = text.split('\n');
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length);
  const min = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(min)).join('\n');
}

/** Ambil <title> dan atribut <html> yang perlu dipertahankan. */
function extractMeta(html: string, fallbackTitle: string) {
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? fallbackTitle;
  const themeColor = html.match(/<meta name="theme-color" content="([^"]+)"/i)?.[1] ?? null;
  const description = html.match(/<meta name="description" content="([^"]+)"/i)?.[1] ?? null;
  return { title, themeColor, description };
}

const report: { page: string; status: string; note: string }[] = [];

for (const page of PAGES) {
  const htmlPath = path.join(ROOT, page.html);
  if (!existsSync(htmlPath)) {
    report.push({ page: page.html, status: 'SKIP', note: 'file tidak ada' });
    continue;
  }

  const html = readFileSync(htmlPath, 'utf8');

  // Idempoten: sudah pakai pola #app? lewati.
  if (/<div id="app"><\/div>/.test(html) && html.split('\n').length < 30) {
    report.push({ page: page.html, status: 'SKIP', note: 'sudah pola JS' });
    continue;
  }

  const markup = dedent(extractBody(html));
  const meta = extractMeta(html, 'Smart Poultry');
  const markupFile = `src/${page.js}-markup.ts`;
  const markupPath = path.join(ROOT, markupFile);

  // File markup: ekspor string, escape backtick & ${ agar aman.
  const safe = markup.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  const markupSource = `/**
 * Markup halaman ${page.html} — dipindah dari HTML ke JS.
 * Dirender oleh ${page.html} ke dalam <div id="app">.
 */
export const MARKUP = \`${safe}\`;
`;

  // Kerangka HTML minimal.
  const cssLinks = page.css
    .map((c) => `    <link rel="stylesheet" href="./${c}?v=${page.ver}">`)
    .join('\n');
  const themeMeta = meta.themeColor
    ? `\n    <meta name="theme-color" content="${meta.themeColor}">` : '';
  const descMeta = meta.description
    ? `\n    <meta name="description" content="${meta.description}">` : '';

  const shell = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">${themeMeta}${descMeta}
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <title>${meta.title}</title>
${cssLinks}
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="./src/${page.js}-page.ts?v=${page.ver}"></script>
  </body>
</html>
`;

  // Entry point: render markup, lalu muat logika halaman yang sudah ada.
  const entry = `/**
 * Entry point ${page.html}.
 *
 * Markup dipindah ke ${markupFile}; logika interaksi tetap di
 * ${page.js}.ts (tidak diubah). Modul logika meng-query DOM saat
 * dievaluasi, jadi markup harus sudah ada sebelum import dijalankan.
 */
import { MARKUP } from './${page.js}-markup.ts?v=${page.ver}';

document.getElementById('app').innerHTML = MARKUP;

await import('./${page.js}.ts?v=${page.ver}');
`;

  if (!DRY) {
    writeFileSync(markupPath, markupSource);
    writeFileSync(htmlPath, shell);
    writeFileSync(path.join(ROOT, `src/${page.js}-page.ts`), entry);
  }

  const bodyLines = markup.split('\n').length;
  report.push({
    page: page.html,
    status: DRY ? 'DRY' : 'OK',
    note: `markup ${bodyLines} baris → ${markupFile}`,
  });
}

for (const r of report) console.log(`${r.status.padEnd(5)} ${r.page.padEnd(14)} ${r.note}`);
