/** Tes grafik batang: bucket, statistik, zona waspada, dan level ambang. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BAR_MODES, WARN_BAND, barLevel, barStats, buildBars, levelCounts, levelLabel, warnZones,
} from '../src/bar-chart.ts';
import type { TelemetryPoint } from '../src/api.ts';

const at = (iso: string, t: number, h: number): TelemetryPoint => ({
  recordedAt: iso, temperatureC: t, humidityPercent: h,
} as TelemetryPoint);

test('mode jam: 6 slot, bucket 10 menit', () => {
  assert.equal(BAR_MODES.jam.slots, 6);
  assert.equal(BAR_MODES.jam.bucketMs, 10 * 60_000);
  assert.equal(BAR_MODES.jam.windowMs, 60 * 60_000);
});

test('mode hari: 24 slot, bucket 1 jam', () => {
  assert.equal(BAR_MODES.hari.slots, 24);
  assert.equal(BAR_MODES.hari.bucketMs, 60 * 60_000);
  assert.equal(BAR_MODES.hari.windowMs, 24 * 60 * 60_000);
});

test('bucket kosong tetap muncul supaya sumbu stabil', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([at('2026-12-06T10:05:00', 30, 70)], 'temperatureC', 'jam', from);
  assert.equal(bars.length, 6);
  assert.equal(bars[0].v, 30);
  assert.equal(bars[1].v, null);
  assert.equal(bars[5].v, null);
});

test('rata-rata dihitung per bucket', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([
    at('2026-12-06T10:01:00', 30, 70),
    at('2026-12-06T10:09:00', 32, 74),
  ], 'temperatureC', 'jam', from);
  assert.equal(bars[0].v, 31);
  assert.equal(bars[0].n, 2);
});

test('titik di luar jendela diabaikan', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([
    at('2026-12-06T09:30:00', 20, 50),
    at('2026-12-06T11:30:00', 40, 90),
  ], 'temperatureC', 'jam', from);
  assert.equal(bars.every((b) => b.v === null), true);
});

test('nilai null tidak ikut dihitung', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars(
    [{ recordedAt: '2026-12-06T10:03:00', temperatureC: null, humidityPercent: 70 } as TelemetryPoint],
    'temperatureC', 'jam', from);
  assert.equal(bars[0].v, null);
  assert.equal(bars[0].n, 0);
});

test('statistik hanya dari slot terisi', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([
    at('2026-12-06T10:02:00', 28, 60),
    at('2026-12-06T10:22:00', 32, 80),
  ], 'temperatureC', 'jam', from);
  const s = barStats(bars)!;
  assert.equal(s.min, 28);
  assert.equal(s.max, 32);
  assert.equal(s.avg, 30);
  assert.equal(s.count, 2);
});

test('statistik null bila tidak ada data', () => {
  assert.equal(barStats(buildBars([], 'temperatureC', 'jam', Date.now())), null);
});

/* ---------------------------------------------- zona waspada */

test('zona waspada suhu 22–32: 10% rentang = 1 derajat dari tiap tepi', () => {
  const z = warnZones(22, 32, 'temperatureC');
  assert.equal(WARN_BAND, 0.1);
  assert.equal(z.highWarn, 31);   // waspada mulai 31 °C
  assert.equal(z.lowWarn, 23);    // waspada sampai 23 °C
});

test('zona waspada kelembapan 60–85: 2.5 poin dari tiap tepi', () => {
  const z = warnZones(60, 85, 'humidityPercent');
  assert.equal(z.highWarn, 82.5);
  assert.equal(z.lowWarn, 62.5);
});

test('zona waspada punya lebar minimum agar tidak terlalu tipis', () => {
  // rentang sempit 24–25 (1 derajat) -> 10% = 0.1, tapi minimum 0.5
  const z = warnZones(24, 25, 'temperatureC');
  assert.equal(z.highWarn, 24.5);
  assert.equal(z.lowWarn, 24.5);
});

test('zona waspada null bila batas tidak lengkap', () => {
  assert.deepEqual(warnZones(null, 32, 'temperatureC'), { lowWarn: null, highWarn: null });
  assert.deepEqual(warnZones(22, null, 'temperatureC'), { lowWarn: null, highWarn: null });
  assert.deepEqual(warnZones(30, 20, 'temperatureC'), { lowWarn: null, highWarn: null });
});

/* ---------------------------------------------- level ambang */

test('level: normal di tengah rentang', () => {
  assert.equal(barLevel(27, 22, 32, 'temperatureC'), 'normal');
});

test('level: warn di dekat batas atas', () => {
  // 31.2 ada di zona waspada 31–32
  assert.equal(barLevel(31.2, 22, 32, 'temperatureC'), 'warn');
  assert.equal(barLevel(31, 22, 32, 'temperatureC'), 'warn');
});

test('level: warn di dekat batas bawah', () => {
  assert.equal(barLevel(22.5, 22, 32, 'temperatureC'), 'warn');
  assert.equal(barLevel(23, 22, 32, 'temperatureC'), 'warn');
});

test('level: high melewati batas atas, low melewati batas bawah', () => {
  assert.equal(barLevel(32.1, 22, 32, 'temperatureC'), 'high');
  assert.equal(barLevel(21.9, 22, 32, 'temperatureC'), 'low');
});

test('level: tanpa batas semua normal, null tetap unknown', () => {
  assert.equal(barLevel(999, null, null, 'temperatureC'), 'normal');
  assert.equal(barLevel(null, 22, 32, 'temperatureC'), 'unknown');
});

test('level kelembapan memakai lebar minimum 2 poin', () => {
  // 60–85: waspada 82.5–85
  assert.equal(barLevel(83, 60, 85, 'humidityPercent'), 'warn');
  assert.equal(barLevel(81, 60, 85, 'humidityPercent'), 'normal');
  assert.equal(barLevel(86, 60, 85, 'humidityPercent'), 'high');
});

test('levelCounts memisahkan normal/warn/bad/empty', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([
    at('2026-12-06T10:01:00', 27, 70),   // normal
    at('2026-12-06T10:11:00', 31.5, 70), // warn
    at('2026-12-06T10:21:00', 33, 70),   // high
  ], 'temperatureC', 'jam', from);
  const c = levelCounts(bars, 22, 32, 'temperatureC');
  assert.equal(c.normal, 1);
  assert.equal(c.warn, 1);
  assert.equal(c.bad, 1);
  assert.equal(c.empty, 3);
});

test('levelLabel memberi teks Indonesia', () => {
  const w = { high: 'Terlalu panas', low: 'Terlalu dingin' };
  assert.equal(levelLabel('normal', w), 'Normal');
  assert.equal(levelLabel('warn', w), 'Mendekati batas');
  assert.equal(levelLabel('high', w), 'Terlalu panas');
  assert.equal(levelLabel('low', w), 'Terlalu dingin');
  assert.equal(levelLabel('unknown', w), 'Tidak ada data');
});

test('label slot memakai jam lokal', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([], 'temperatureC', 'jam', from);
  assert.equal(bars[0].label, '10.00');
  assert.equal(bars[1].label, '10.10');
  assert.equal(bars[0].span, '10.00–10.09');
});
