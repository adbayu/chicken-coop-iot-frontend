import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gapFor, niceScale, segments, timeTicks, trendLevel, trendPoints, trendStats } from '../src/trend.ts';

test('titik tren membuang nilai kosong', () => {
  const pts = trendPoints([
    { recordedAt: '2026-12-06T09:00:00.000Z', temperatureC: 30.1, humidityPercent: null },
    { recordedAt: '2026-12-06T09:01:00.000Z', temperatureC: null, humidityPercent: 74 },
  ], 'temperatureC');
  assert.deepEqual(pts, [{ t: Date.parse('2026-12-06T09:00:00.000Z'), v: 30.1 }]);
});

test('statistik: terakhir, terendah, rata-rata, tertinggi, perubahan', () => {
  const s = trendStats([{ t: 1, v: 30.1 }, { t: 2, v: 30.9 }, { t: 3, v: 30.4 }]);
  assert.deepEqual(s, { last: 30.4, min: 30.1, max: 30.9, avg: 30.5, change: 0.3, since: 1 });
  assert.equal(trendStats([]), null);
});

test('status dibanding batas aman', () => {
  assert.equal(trendLevel(33, null, 32), 'high');
  assert.equal(trendLevel(17, 18, 32), 'low');
  assert.equal(trendLevel(30, 18, 32), 'normal');
  assert.equal(trendLevel(undefined, 18, 32), 'unknown');
});

test('skala minimal 2 derajat supaya selisih 0,1 tidak tampak seperti lonjakan', () => {
  const s = niceScale([30.3, 30.4, 30.7], 2);
  assert.ok(s.hi - s.lo >= 2);
  assert.ok(s.lo <= 30.3 && s.hi >= 30.7);
  assert.deepEqual(s.ticks, [29.5, 30, 30.5, 31, 31.5]);
});

test('batas aman yang dekat ikut terlihat, yang jauh tidak meregangkan skala', () => {
  assert.ok(niceScale([30.4], 2, [32]).hi >= 32);
  assert.ok(niceScale([30.4], 2, [null, 10]).lo > 25);
});

test('kelembapan dibatasi 0-100', () => {
  const s = niceScale([97, 99], 10, [], [0, 100]);
  assert.equal(s.hi, 100);
});

test('garis terputus saat perangkat tidak mengirim data', () => {
  const gap = gapFor('30m');
  const segs = segments([{ t: 0, v: 1 }, { t: 60_000, v: 1 }, { t: 60_000 + gap + 1, v: 1 }], gap);
  assert.equal(segs.length, 2);
  assert.equal(segs[0].length, 2);
});

test('tanda waktu jatuh pada kelipatan 10 menit jam lokal', () => {
  const from = Date.parse('2026-12-06T09:04:00.000Z'), to = Date.parse('2026-12-06T09:34:00.000Z');
  const ticks = timeTicks(from, to, 10 * 60_000, -420); // WIB
  assert.deepEqual(ticks.map((t) => new Date(t).toISOString().slice(11, 16)), ['09:10', '09:20', '09:30']);
  const six = timeTicks(Date.parse('2026-12-05T10:00:00.000Z'), Date.parse('2026-12-06T10:00:00.000Z'), 6 * 3_600_000, -420);
  // 00.00, 06.00, 12.00, 18.00 WIB = 17, 23, 05, 11 UTC
  assert.deepEqual(six.map((t) => new Date(t).getUTCHours()), [11, 17, 23, 5]);
});
