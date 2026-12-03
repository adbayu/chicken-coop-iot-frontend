import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8');
const tokensCss = await read('../src/tokens.css');
const adminCss = await read('../src/admin/styles.css');

const PALETTE = {
  forest: '#006B35', deep: '#00843D', fresh: '#55B82A', orange: '#FF8A00',
  gold: '#FFB515', cream: '#FFF4D8', white: '#FFFFFF',
};

/* ---------- parser ---------- */

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function blocks(css: string) {
  return [...stripComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}

function vars(body: string): Record<string, string> {
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function findBlock(css: string, includes: string): Record<string, string> {
  const found = blocks(css).find((b) => b.selector.includes(includes));
  assert.ok(found, `blok "${includes}" tidak ditemukan`);
  return vars(found.body);
}

/* ---------- warna ---------- */

interface Rgba { r: number; g: number; b: number; a: number }

function rgba(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return { r: parseInt(hex[1].slice(0, 2), 16), g: parseInt(hex[1].slice(2, 4), 16), b: parseInt(hex[1].slice(4, 6), 16), a: 1 };
  const fn = value.match(/^rgba?\(([^)]+)\)$/);
  assert.ok(fn, `format warna tidak dikenal: ${value}`);
  const [r, g, b, a = 1] = fn[1].split(',').map(Number);
  return { r, g, b, a };
}

const over = (top: Rgba, bottom: Rgba): Rgba => ({
  r: top.r * top.a + bottom.r * (1 - top.a),
  g: top.g * top.a + bottom.g * (1 - top.a),
  b: top.b * top.a + bottom.b * (1 - top.a),
  a: 1,
});

function luminance({ r, g, b }: Rgba) {
  const lin = [r, g, b].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(fg: Rgba, bg: Rgba) {
  const [light, dark] = [luminance(over(fg, bg)), luminance(bg)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/* ---------- tema ---------- */

const base = findBlock(tokensCss, ':root');
const THEMES: Record<string, Record<string, string>> = {
  siang: base,
  sore: { ...base, ...findBlock(tokensCss, 'data-theme="sore"') },
  malam: { ...base, ...findBlock(tokensCss, 'data-theme="malam"') },
};
const color = (theme: string, name: string) => rgba(THEMES[theme][`ds-${name}`] ?? assert.fail(`token --ds-${name} hilang di ${theme}`));

test('primitif memakai tujuh warna palet resmi', () => {
  for (const [name, hex] of Object.entries(PALETTE)) {
    assert.equal(base[`ds-${name}`].toUpperCase(), hex, `--ds-${name} harus ${hex}`);
  }
});

test('tema sore dan malam hanya menimpa token yang ada di tema siang', () => {
  for (const include of ['data-theme="sore"', 'data-theme="malam"']) {
    for (const name of Object.keys(findBlock(tokensCss, include))) {
      assert.ok(name in base, `--${name} ada di ${include} tapi tidak di default`);
    }
  }
});

test('teks utama dan sekunder lolos WCAG AA (4.5:1) di semua tema', () => {
  for (const theme of Object.keys(THEMES)) {
    for (const text of ['ink', 'ink-2', 'ink-3', 'muted']) {
      for (const bg of ['canvas', 'canvas-2', 'surface', 'surface-2']) {
        const ratio = contrast(color(theme, text), color(theme, bg));
        assert.ok(ratio >= 4.5, `${theme}: --ds-${text} di atas --ds-${bg} ${ratio.toFixed(2)}:1`);
      }
    }
    for (const bg of ['canvas', 'canvas-2', 'surface']) {
      const ratio = contrast(color(theme, 'primary-text'), color(theme, bg));
      assert.ok(ratio >= 4.5, `${theme}: --ds-primary-text di atas --ds-${bg} ${ratio.toFixed(2)}:1`);
    }
  }
});

test('teks di atas aksi utama dan aksen lolos AA', () => {
  for (const theme of Object.keys(THEMES)) {
    const onHover = contrast(color(theme, 'on-primary'), color(theme, 'primary-hover'));
    assert.ok(onHover >= 4.5, `${theme}: on-primary di atas primary-hover ${onHover.toFixed(2)}:1`);
    const chip = over(color(theme, 'primary-chip'), color(theme, 'primary'));
    const onChip = contrast(color(theme, 'on-primary'), chip);
    assert.ok(onChip >= 4.5, `${theme}: on-primary di atas primary-chip ${onChip.toFixed(2)}:1`);
    const onPrimary = contrast(color(theme, 'on-primary'), color(theme, 'primary'));
    assert.ok(onPrimary >= 4.5, `${theme}: on-primary di atas primary ${onPrimary.toFixed(2)}:1`);
    const onAccent = contrast(color(theme, 'on-accent'), color(theme, 'accent'));
    assert.ok(onAccent >= 4.5, `${theme}: on-accent di atas accent ${onAccent.toFixed(2)}:1`);
  }
});

test('teks status lolos AA di atas latarnya sendiri', () => {
  for (const theme of Object.keys(THEMES)) {
    for (const status of ['ok', 'warn', 'bad', 'info', 'neutral']) {
      const surface = color(theme, 'surface');
      const bg = over(color(theme, `${status}-bg`), surface);
      const ratio = contrast(color(theme, `${status}-fg`), bg);
      assert.ok(ratio >= 4.5, `${theme}: ${status}-fg di atas ${status}-bg ${ratio.toFixed(2)}:1`);
    }
  }
});

test('sidebar, toast, fokus, dan garis grafik lolos kontras', () => {
  for (const theme of Object.keys(THEMES)) {
    const checks: [string, string, number][] = [
      ['sidebar-fg', 'sidebar-bg', 4.5], ['sidebar-muted', 'sidebar-bg', 4.5], ['sidebar-muted', 'sidebar-bg-2', 4.5],
      ['sidebar-active-fg', 'sidebar-active-bg', 4.5], ['toast-fg', 'toast-bg', 4.5],
      ['focus', 'canvas', 3], ['data-temp', 'surface', 3], ['data-humidity', 'surface', 3], ['data-feed', 'surface', 3],
    ];
    for (const [fg, bg, min] of checks) {
      const ratio = contrast(color(theme, fg), color(theme, bg));
      assert.ok(ratio >= min, `${theme}: --ds-${fg} di atas --ds-${bg} ${ratio.toFixed(2)}:1 (min ${min})`);
    }
  }
});

test('token bersama sama persis dengan panel admin (kanvas, permukaan, teks, garis, status, sidebar)', () => {
  const admin: Record<string, Record<string, string>> = {
    siang: findBlock(adminCss, ':root'),
    sore: { ...findBlock(adminCss, ':root'), ...findBlock(adminCss, '[data-theme="sore"]') },
    malam: { ...findBlock(adminCss, ':root'), ...findBlock(adminCss, '[data-theme="night"]') },
  };
  const MAP = {
    canvas: 'canvas', 'canvas-2': 'canvas-2', surface: 'surface-solid',
    ink: 'ink', 'ink-2': 'ink-2', 'ink-3': 'ink-3', muted: 'muted',
    line: 'line', 'line-soft': 'line-2', 'line-strong': 'line-strong',
    'ok-fg': 'ok-fg', 'ok-dot': 'ok-dot', 'warn-fg': 'warn-fg', 'warn-dot': 'warn-dot',
    'bad-fg': 'bad-fg', 'bad-dot': 'bad-dot', 'info-fg': 'info-fg', 'info-dot': 'info-dot',
    'neutral-fg': 'neutral-fg', 'neutral-dot': 'neutral-dot',
    'sidebar-bg': 'sidebar-bg', 'sidebar-fg': 'sidebar-fg', 'sidebar-muted': 'sidebar-muted',
    'sidebar-active-bg': 'sidebar-active-bg', 'sidebar-active-icon': 'sidebar-active-icon',
  };
  for (const theme of Object.keys(THEMES)) {
    for (const [ds, adminName] of Object.entries(MAP)) {
      const expected = admin[theme][adminName];
      assert.ok(expected, `admin tidak punya --${adminName} di ${theme}`);
      assert.equal(THEMES[theme][`ds-${ds}`].toUpperCase(), expected.toUpperCase(), `${theme}: --ds-${ds} berbeda dari admin --${adminName}`);
    }
  }
});
