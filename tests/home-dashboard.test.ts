import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { areaFor, legacyTarget } from '../src/react/routes.ts';

// node --test tidak memuat .tsx: periksa sumbernya
test('beranda dan monitoring memakai struktur yang sama tanpa data karangan', async () => {
  const text = await readFile(new URL('../src/react/user/pages.tsx', import.meta.url), 'utf8');
  for (const expected of ['environment-masthead', 'quick-menu-grid', 'coop-hero-actions', 'monitor-environment', 'red-hens-coop.jpg']) assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(text, /valve|YOLO|Debit|dangerouslySetInnerHTML/i);
});

test('alamat bersih tanpa .html dan alamat lama dialihkan', () => {
  assert.equal(areaFor('/'), 'landing');
  assert.equal(areaFor('/app/monitor'), 'user');
  assert.equal(areaFor('/admin/users'), 'admin');
  assert.equal(legacyTarget('/index.html', '#/login'), '/login');
  assert.equal(legacyTarget('/index.html', '#/monitor'), '/app/monitor');
  assert.equal(legacyTarget('/admin.html', ''), '/admin');
  assert.equal(legacyTarget('/landing.html', ''), '/');
  assert.equal(legacyTarget('/app', ''), null);
});

test('home hero photograph is bundled with a local usage credit', async () => {
  const image = await readFile(new URL('../src/assets/commons/red-hens-coop.jpg', import.meta.url)).catch(() => null);
  assert.ok(image, 'the home hero photo must be bundled locally');
  assert.deepEqual([...image.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.ok(image.length > 100_000);
  const credit = await readFile(new URL('../src/assets/commons/ASSET_CREDITS.md', import.meta.url), 'utf8').catch(() => '');
  assert.match(credit, /CC0/i);
  assert.match(credit, /SteveStrummer/i);
});

test('coop illustration is a self-contained accessible SVG', async () => {
  const svg = await readFile(new URL('../src/coop-scene.svg', import.meta.url), 'utf8');
  assert.match(svg, /<svg[^>]+viewBox="0 0 720 320"/);
  assert.match(svg, /<title[^>]*>.*kandang ayam.*<\/title>/i);
  assert.match(svg, /<desc[^>]*>.*lahan hijau.*<\/desc>/i);
  assert.doesNotMatch(svg, /<image\b[^>]*(?:href|xlink:href)=["']https?:\/\//i);
});
