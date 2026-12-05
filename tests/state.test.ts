import test from 'node:test';
import assert from 'node:assert/strict';
import { getDashboardModel, normalizePage, parseVolume, toChartSeries } from '../src/state.ts';
import type { Dashboard } from '../src/api.ts';

const off = { on: false, reportedAt: null, busy: false };
const empty: Dashboard = {
  coop: { id: 'a', name: 'Kandang A', location: '', flockCount: 5 },
  connection: { online: false, lastSeenAt: null },
  telemetry: null,
  actuators: { waterPump: off, lighting: off, music: { ...off, volume: null, track: null } },
};

test('rute tidak dikenal kembali ke beranda', () => {
  assert.equal(normalizePage('admin'), 'home');
  assert.equal(normalizePage('signup'), 'signup');
});

test('tanpa laporan perangkat tidak ada angka atau status karangan', () => {
  const model = getDashboardModel('', empty);
  assert.equal(model.temperatureC, '—');
  assert.equal(model.humidityPercent, '—');
  assert.equal(model.pumpLabel, 'Belum ada data');
  assert.equal(model.connectionLabel, 'Perangkat belum terhubung');
  assert.equal(getDashboardModel('x', null).flockCount, '—');
});

test('laporan perangkat dipetakan ke label', () => {
  const at = '2026-12-03T00:00:00.000Z';
  const model = getDashboardModel('Rani', {
    ...empty,
    connection: { online: true, lastSeenAt: at },
    telemetry: { recordedAt: at, temperatureC: 28, humidityPercent: 66.66 },
    actuators: { ...empty.actuators, waterPump: { on: true, reportedAt: at, busy: false }, lighting: { on: false, reportedAt: at, busy: false } },
  });
  assert.equal(model.temperatureC, '28.0');
  assert.equal(model.humidityPercent, '66.7');
  assert.equal(model.pumpLabel, 'Menyala');
  assert.equal(model.lightingLabel, 'Mati');
  assert.equal(model.connectionLabel, 'Perangkat online');
});

test('perangkat offline: status alat tidak diketahui, bukan laporan lama', () => {
  const at = '2026-12-03T00:00:00.000Z';
  const model = getDashboardModel('Rani', {
    ...empty,
    connection: { online: false, lastSeenAt: at },
    actuators: { ...empty.actuators, lighting: { on: false, reportedAt: at, busy: false } },
  });
  assert.equal(model.lightingLabel, 'Tidak diketahui');
  assert.equal(model.connectionLabel, 'Perangkat offline');
});

test('halaman kamera disembunyikan selama fiturnya belum pasti', () => {
  assert.equal(normalizePage('camera'), 'home');
  assert.equal(normalizePage('eggs'), 'eggs');
});

test('volume hanya bilangan bulat 0-100', () => {
  assert.equal(parseVolume('45'), 45);
  for (const bad of ['', '101', '-1', '4.5', 'x']) assert.throws(() => parseVolume(bad));
});

test('deret grafik membuang null, dibatasi, dan menyertakan pembacaan terbaru', () => {
  const points = Array.from({ length: 180 }, (_, i) => ({ recordedAt: new Date(i * 10_000).toISOString(), temperatureC: i, humidityPercent: null }));
  const series = toChartSeries(points, 'temperatureC');
  assert.equal(series.values.length, 30);
  assert.equal(series.values.at(-1), 179);
  assert.equal(toChartSeries(points, 'humidityPercent').values.length, 0);
});
