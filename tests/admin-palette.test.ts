import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Palet admin resmi: 7 warna, masing-masing punya token sendiri.
const PALETTE = [
  ['forest', '#006B35', 'Forest Green'],
  ['deep',   '#00843D', 'Deep Green'],
  ['fresh',  '#55B82A', 'Fresh Green'],
  ['orange', '#FF8A00', 'Vibrant Orange'],
  ['gold',   '#FFB515', 'Golden Yellow'],
  ['cream',  '#FFF4D8', 'Cream'],
  ['white',  '#FFFFFF', 'White'],
];


const readAdminStyles = () => readFile(new URL('../src/admin/styles.css', import.meta.url), 'utf8');

function block(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
}

function token(blockText: string, name: string): string {
  const value = blockText.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim();
  assert.ok(value, `missing --${name} token`);
  return value;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: string, b: string) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

test('panel admin memakai tujuh warna palet resmi sebagai token', async () => {
  const css = await readAdminStyles();
  const root = block(css, ':root');

  for (const [name, hex, label] of PALETTE) {
    assert.equal(token(root, name).toLowerCase(), hex.toLowerCase(), `token --${name} harus ${hex} (${label})`);
  }

  // kanvas ivory, permukaan putih
  assert.equal(token(root, 'canvas').toUpperCase(), '#FFF4D8');
  assert.equal(token(root, 'surface-solid').toUpperCase(), '#FFFFFF');

  // sidebar memakai Dark Forest, penanda Muted Khaki
  assert.equal(token(root, 'sidebar-bg').toUpperCase(), '#006B35');
  assert.equal(token(root, 'sidebar-active-icon').toUpperCase(), '#FFB515');
});

test('warna palet lama tidak tersisa di panel admin', async () => {
  const css = await readAdminStyles();
  const legacy = ['#154212', '#2d5a27', '#faf9f4', '#4b7d83', '#7e5700', '#ffdead', '#fdbe50', '#39754d'];
  for (const hex of legacy) {
    assert.equal(css.toLowerCase().includes(hex), false, `warna lama ${hex} masih dipakai`);
  }
});

test('tiga tema admin (aurora, sore, night) mendefinisikan kanvas dan teks', async () => {
  const css = await readAdminStyles();
  for (const selector of [':root', '[data-theme="sore"]', '[data-theme="night"]']) {
    const tokens = block(css, selector);
    assert.ok(tokens, `blok ${selector} tidak ditemukan`);
    for (const name of ['canvas', 'surface-solid', 'ink', 'line', 'ok-dot', 'warn-dot', 'bad-dot']) {
      assert.ok(token(tokens, name), `${selector} harus punya --${name}`);
    }
  }
});

test('teks dan aksen tema terang memenuhi kontras minimum', async () => {
  const css = await readAdminStyles();
  const root = block(css, ':root');
  const canvas = token(root, 'canvas');
  const surface = token(root, 'surface-solid');

  for (const name of ['ink', 'ink-2', 'ink-3']) {
    assert.ok(contrast(token(root, name), canvas) >= 4.5, `--${name} harus terbaca di kanvas krem`);
    assert.ok(contrast(token(root, name), surface) >= 4.5, `--${name} harus terbaca di permukaan putih`);
  }
  // pill status tetap terbaca di atas kanvas krem
  for (const name of ['ok-fg', 'warn-fg', 'bad-fg']) {
    assert.ok(contrast(token(root, name), canvas) >= 4.5, `--${name} harus terbaca di kanvas`);
  }
});

test('teks tema gelap memenuhi kontras minimum di kanvas gelap', async () => {
  const css = await readAdminStyles();
  const night = block(css, '[data-theme="night"]');
  const canvas = token(night, 'canvas');
  for (const name of ['ink', 'ink-2', 'ink-3', 'muted', 'ok-fg', 'warn-fg', 'bad-fg']) {
    assert.ok(contrast(token(night, name), canvas) >= 4.5, `--${name} tema night harus terbaca`);
  }
});

