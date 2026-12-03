import test from 'node:test';
import { renderPage } from '../scripts/pages.ts';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const read = (name: string) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

const PALETTE = {
  forest: '#006B35',
  deep: '#00843D',
  fresh: '#55B82A',
  orange: '#FF8A00',
  gold: '#FFB515',
  cream: '#FFF4D8',
  white: '#FFFFFF',
};

function block(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
}

function token(blockText: string, name: string): string {
  const value = blockText.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim();
  assert.ok(value, `missing --${name}`);
  return value;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = channels.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('landing page ada dan memuat logo Smart Poultry', async () => {
  // Markup landing dipindah dari landing.html ke src/react/public/Landing.tsx,
  // jadi test membaca keduanya: kerangka + markup.
  const html = renderPage() + (await read('src/react/routes.ts')) + (await read('src/react/public/Landing.tsx'));

  assert.match(html, /<title>Smart Poultry/);
  assert.match(html, /landing: { title: 'Smart Poultry/);
  assert.match(html, /logo-smart-poultry-mark-256\.png/);
  // logo di header/footer dekoratif (link sudah berlabel), jadi alt="" adalah praktik benar
  assert.match(html, /aria-label="Smart Poultry, ke beranda"/);
});

test('aset logo tersedia dalam versi penuh dan ringkas', async () => {
  for (const name of ['logo-smart-poultry.png', 'logo-smart-poultry-mark.png', 'logo-smart-poultry-mark-256.png']) {
    const info = await stat(new URL(`../src/assets/${name}`, import.meta.url));
    assert.ok(info.size > 1000, `${name} harus berisi gambar nyata`);
  }
});

test('landing memakai tujuh warna palet resmi lewat token bersama', async () => {
  const css = await read('src/landing.css');
  const tokens = await read('src/tokens.css');
  const root = block(css, ':root');
  const ds = block(tokens, ':root');

  for (const [name, hex] of Object.entries(PALETTE)) {
    assert.equal(token(root, name), `var(--ds-${name})`, `--${name} landing harus alias ke token bersama`);
    assert.equal(token(ds, `ds-${name}`).toUpperCase(), hex, `--ds-${name} harus ${hex}`);
  }
  assert.equal(token(root, 'bg'), 'var(--ds-canvas)');
  assert.equal(token(root, 'text'), 'var(--ds-ink)');

  // Arah "control room": default malam (kanvas gelap, bukan krem).
  assert.match(await read('src/react/routes.ts'), /landing: {[^}]*theme: 'malam'/);
  const night = block(tokens, 'html[data-color-mode="dark"]');
  assert.notEqual(token(night, 'ds-canvas').toUpperCase(), PALETTE.cream);
  assert.ok(luminance(token(night, 'ds-surface')) > luminance(token(night, 'ds-canvas')), 'surface harus lebih terang dari canvas');
});

test('landing hanya memakai warna dari palet resmi', async () => {
  const css = await read('src/landing.css');
  const allowed = new Set(Object.values(PALETTE).map((h) => h.toUpperCase()));
  // Sisa warna di luar palet (UI konsol & ilustrasi). Warna tema/netral ada di tokens.css.
  const extraAllowed = new Set(['#12241A', '#7D8C7B', '#8A4A00', '#E7EBE4', '#FFC53F']);

  const hexes = [...css.matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0].toUpperCase());
  for (const hex of new Set(hexes)) {
    assert.ok(
      allowed.has(hex) || extraAllowed.has(hex),
      `warna ${hex} di luar palet resmi`,
    );
  }
});

test('landing punya kontras teks yang memadai di kanvas gelap', async () => {
  const tokens = await read('src/tokens.css');
  const base = block(tokens, ':root');
  const night = block(tokens, 'html[data-color-mode="dark"]');
  const bg = token(night, 'ds-canvas');
  const surface = token(night, 'ds-surface');

  // teks utama di kanvas gelap & permukaan
  for (const name of ['ds-ink', 'ds-ink-2', 'ds-ink-3']) {
    assert.ok(contrast(token(night, name), bg) >= 4.5, `--${name} di kanvas gelap`);
    assert.ok(contrast(token(night, name), surface) >= 4.5, `--${name} di permukaan`);
  }

  // teks di atas aksen harus kontras
  assert.ok(contrast(token(night, 'ds-on-primary'), token(night, 'ds-primary')) >= 4.5, '--on-accent di --accent');
  assert.ok(contrast(token(base, 'ds-on-accent'), token(base, 'ds-gold')) >= 4.5, '--on-gold di --gold');
});

test('landing mengarahkan ke halaman login dan pendaftaran', async () => {
  // Tautan CTA ada di markup, bukan di kerangka landing.html.
  const html = await read('src/react/public/Landing.tsx');
  assert.match(html, /href="\/login"/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /href="\/admin"/);
  assert.doesNotMatch(html, /\.html/);
});

test('landing tetap terbaca tanpa JavaScript (progressive enhancement)', async () => {
  const css = await read('src/landing.css');
  const js = await read('src/react/public/landing-logic.ts');

  // konten tidak boleh disembunyikan lewat CSS dasar
  const reveal = block(css, '.reveal');
  assert.match(reveal, /opacity:\s*0/, '.reveal dipakai untuk animasi');
  // ada aturan eksplisit untuk kondisi tanpa JS
  assert.match(css, /html\.no-js\s+\.reveal\s*\{[^}]*opacity:\s*1/s);

  // kelas .reveal hanya dipasang setelah observer siap
  assert.match(js, /classList\.add\('reveal'\)/);
  // ada fallback timer yang memaksa semua konten tampil
  assert.match(js, /setTimeout/);
  assert.match(js, /revealAll/);
});

test('panel login menyediakan jalan kembali ke landing', async () => {
  const auth = await read('src/react/user/Auth.tsx');
  assert.match(auth, /Kembali ke beranda/);
  assert.ok(auth.includes(`className="auth-brand-link" href="/"`));
});
