import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barHeights, dayStart, partOfHour, statusOf, summarizeParts } from '../src/dayparts.ts';

const wib = (iso: string) => Date.parse(`${iso}+07:00`);

test('jam dibagi ke Pagi, Siang, Sore, Malam', () => {
  assert.deepEqual([4, 5, 10, 11, 14, 15, 17, 18, 23, 0].map(partOfHour),
    ['malam', 'pagi', 'pagi', 'siang', 'siang', 'sore', 'sore', 'malam', 'malam', 'malam']);
});

test('awal hari mengikuti jam kandang (WIB), bukan UTC', () => {
  const t = wib('2026-12-07T03:00:00');  // masih 6 Des di UTC
  assert.equal(dayStart(t), wib('2026-12-07T00:00:00'));
  assert.equal(dayStart(t, -1), wib('2026-12-06T00:00:00'));
});

test('status: normal, mendekati batas, di luar batas', () => {
  assert.equal(statusOf(28, 22, 32, 1), 'normal');
  assert.equal(statusOf(31.5, 22, 32, 1), 'near');
  assert.equal(statusOf(22.5, 22, 32, 1), 'near');
  assert.equal(statusOf(33, 22, 32, 1), 'out');
  assert.equal(statusOf(20, 22, null, 1), 'out');
  assert.equal(statusOf(40, null, null, 1), 'normal');
  assert.equal(statusOf(null, 22, 32, 1), 'none');
});

test('rata-rata per waktu, dini hari dan malam masuk "Malam"', () => {
  const pts = [
    { t: wib('2026-12-07T02:00:00'), v: 24 },
    { t: wib('2026-12-07T06:00:00'), v: 25 },
    { t: wib('2026-12-07T09:00:00'), v: 27 },
    { t: wib('2026-12-07T12:00:00'), v: 33 },
    { t: wib('2026-12-07T20:00:00'), v: 26 },
  ];
  const s = summarizeParts(pts, 22, 32, 1);
  assert.deepEqual(s.map((p) => [p.key, p.avg, p.status]), [
    ['pagi', 26, 'normal'], ['siang', 33, 'out'], ['sore', null, 'none'], ['malam', 25, 'normal'],
  ]);
  assert.deepEqual([s[0].min, s[0].max, s[0].count], [25, 27, 2]);
});

test('tinggi batang: kosong = 0, terendah tetap terlihat, tertinggi penuh', () => {
  const s = summarizeParts([{ t: wib('2026-12-07T06:00:00'), v: 25 }, { t: wib('2026-12-07T12:00:00'), v: 31 }], 22, 32, 1);
  const h = barHeights(s, 22, 32, 3);
  assert.equal(h[2], 0);
  assert.ok(h[0] >= 0.18 && h[0] < h[1]);
  assert.ok(h[1] <= 1);
});
