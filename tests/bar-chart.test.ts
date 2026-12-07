/** Tes grafik batang: bucket, statistik, dan level ambang. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BAR_MODES, barLevel, barStats, buildBars } from '../src/bar-chart.ts';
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
  const points = [at('2026-12-06T10:05:00', 30, 70)];
  const bars = buildBars(points, 'temperatureC', 'jam', from);
  assert.equal(bars.length, 6);
  assert.equal(bars[0].v, 30);
  assert.equal(bars[1].v, null);
  assert.equal(bars[5].v, null);
});

test('rata-rata dihitung per bucket', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const points = [
    at('2026-12-06T10:01:00', 30, 70),
    at('2026-12-06T10:09:00', 32, 74),
  ];
  const bars = buildBars(points, 'temperatureC', 'jam', from);
  assert.equal(bars[0].v, 31);
  assert.equal(bars[0].n, 2);
});

test('titik di luar jendela diabaikan', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const points = [
    at('2026-12-06T09:30:00', 20, 50),
    at('2026-12-06T11:30:00', 40, 90),
  ];
  const bars = buildBars(points, 'temperatureC', 'jam', from);
  assert.equal(bars.every((b) => b.v === null), true);
});

test('nilai null tidak ikut dihitung', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const points = [{ recordedAt: '2026-12-06T10:03:00', temperatureC: null, humidityPercent: 70 } as TelemetryPoint];
  const bars = buildBars(points, 'temperatureC', 'jam', from);
  assert.equal(bars[0].v, null);
  assert.equal(bars[0].n, 0);
});

test('statistik hanya dari slot terisi', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const points = [
    at('2026-12-06T10:02:00', 28, 60),
    at('2026-12-06T10:22:00', 32, 80),
  ];
  const bars = buildBars(points, 'temperatureC', 'jam', from);
  const s = barStats(bars)!;
  assert.equal(s.min, 28);
  assert.equal(s.max, 32);
  assert.equal(s.avg, 30);
  assert.equal(s.count, 2);
});

test('statistik null bila tidak ada data', () => {
  const bars = buildBars([], 'temperatureC', 'jam', Date.now());
  assert.equal(barStats(bars), null);
});

test('level ambang: high, low, normal, unknown', () => {
  assert.equal(barLevel(33, 22, 32), 'high');
  assert.equal(barLevel(20, 22, 32), 'low');
  assert.equal(barLevel(27, 22, 32), 'normal');
  assert.equal(barLevel(null, 22, 32), 'unknown');
  assert.equal(barLevel(27, null, null), 'normal');
});

test('label slot memakai jam lokal', () => {
  const from = new Date('2026-12-06T10:00:00').getTime();
  const bars = buildBars([], 'temperatureC', 'jam', from);
  assert.equal(bars[0].label, '10.00');
  assert.equal(bars[1].label, '10.10');
  assert.equal(bars[0].span, '10.00–10.09');
});
