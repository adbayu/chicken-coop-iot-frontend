import test from 'node:test';
import assert from 'node:assert/strict';
import { actorName, dayBounds, logAction, logRow, logStatus } from '../src/admin/logs.ts';
import { alertDuration, describeAlert } from '../src/alerts.ts';
import { feedConversion, feedPerBird, parseKg, summarize } from '../src/egg-report.ts';
import { toCsv } from '../src/export.ts';
import { describeActivity } from '../src/activity.ts';
import type { ActivityItem, AdminLogItem, Alert, EggLog } from '../src/api.ts';

const item = (over: Partial<AdminLogItem>): AdminLogItem => ({
  id: 'x', at: '2026-12-05T10:00:00.000Z', category: 'alat', action: 'actuator_command', actor: { id: 'u1', name: 'Budi' },
  coop: { id: 'c1', name: 'Kandang A' }, target: null, detail: {}, ...over,
});

test('log admin: kalimat untuk perintah alat, telur, populasi, pengguna, perangkat', () => {
  assert.equal(logAction(item({ detail: { actuator: 'lighting', on: true, status: 'done' } })), 'menyalakan lampu');
  assert.equal(logStatus(item({ detail: { actuator: 'lighting', on: true, status: 'expired' } })), 'tidak direspons perangkat');
  assert.equal(actorName(item({ actor: { id: null, name: null } })), 'Jadwal otomatis');
  assert.match(logAction(item({ category: 'telur', action: 'egg_log_saved', detail: { date: '2026-12-01', eggCount: 90, feedKg: 13.5 } })), /^mencatat 90 butir telur untuk .*, pakan 13,5 kg$/);
  assert.match(logAction(item({ category: 'populasi', action: 'flock_event', detail: { kind: 'mati', count: 2, to: 118, date: '2026-12-01' } })), /^mencatat 2 ekor ayam mati pada .* \(jadi 118 ekor\)$/);
  assert.equal(logAction(item({ category: 'perangkat', action: 'delete_device', target: 'ESP Utama' })), 'menghapus perangkat ESP Utama');
  assert.equal(logAction(item({ category: 'pengguna', action: 'update_user', target: 'Rani', detail: { active: false } })), 'memperbarui akun Rani (menonaktifkan)');
  assert.equal(logRow(item({ detail: { actuator: 'water_pump', on: false, status: 'done' } }))[4], 'mematikan pompa air');
});

test('rentang tanggal filter log mencakup seluruh hari lokal', () => {
  const { from, to } = dayBounds('2026-12-01', '2026-12-01');
  assert.equal(to! - from!, 86_400_000 - 1);
  assert.deepEqual(dayBounds('', ''), { from: undefined, to: undefined });
});

test('peringatan: judul berbeda saat berlangsung dan selesai; durasi', () => {
  const alert: Alert = { id: 1, coopId: 'c', coopName: 'A', kind: 'temp_high', value: 33.2, threshold: 32, startedAt: '2026-12-05T10:00:00Z', resolvedAt: null };
  assert.equal(describeAlert(alert).title, 'Suhu terlalu panas');
  assert.equal(describeAlert(alert).text, 'Suhu 33,2°C, batas 32°C.');
  assert.equal(describeAlert({ ...alert, resolvedAt: '2026-12-05T11:05:00Z' }).title, 'Suhu sempat terlalu panas');
  assert.equal(alertDuration({ ...alert, resolvedAt: '2026-12-05T11:05:00Z' }), '1 jam 5 menit');
  assert.match(describeAlert({ ...alert, kind: 'offline', threshold: 5 }).text, /lebih dari 5 menit/);
});

test('pakan: gram per ekor, FCR hanya dari hari yang lengkap, input koma', () => {
  const log = (eggCount: number, feedKg: number | null, eggKg: number | null): EggLog =>
    ({ date: '2026-12-01', eggCount, flockCount: 100, note: '', version: 1, feedKg, eggKg, updatedAt: '', updatedBy: null });
  assert.equal(feedPerBird(log(90, 11, null)), 110);
  assert.equal(feedConversion(11, 5.5), 2);
  const sum = summarize([log(90, 11, 5.5), log(80, 12, null), log(85, null, null)]);
  assert.equal(sum.feedKg, 23);
  assert.equal(sum.feedPerBird, 115);
  assert.equal(sum.fcr, 2);
  assert.equal(parseKg('13,25', 'Pakan'), 13.25);
  assert.equal(parseKg('', 'Pakan'), null);
  assert.throws(() => parseKg('-1', 'Pakan'), /Pakan harus angka/);
});

test('CSV: pemisah titik koma, kutip aman, cegah formula Excel', () => {
  const csv = toCsv(['Nama', 'Catatan'], [['Budi', 'pakai "kutip"; dan titik koma'], ['=SUM(A1)', null]]);
  assert.ok(csv.startsWith('﻿Nama;Catatan\r\n'));
  assert.match(csv, /Budi;"pakai ""kutip""; dan titik koma"/);
  assert.match(csv, /'=SUM\(A1\);$/);
});

test('aktivitas pengguna: perintah dari jadwal dan mutasi populasi', () => {
  const sched = { id: 'cmd-9', at: '2026-12-05T22:00:00Z', actor: { id: null, name: null }, kind: 'command', actuator: 'lighting', payload: { on: true }, status: 'done', error: null, doneAt: null } as ActivityItem;
  assert.equal(describeActivity(sched, 'u1').text, 'Jadwal otomatis menyalakan lampu kandang');
  const mati = { id: 'log-1', at: '2026-12-05T10:00:00Z', actor: { id: 'u2', name: 'Rani' }, kind: 'flock', action: 'flock_event', detail: { from: 120, to: 118, kind: 'mati', count: 2, date: '2026-12-05' } } as ActivityItem;
  assert.equal(describeActivity(mati, 'u1').text, 'Rani mencatat 2 ekor ayam mati (sekarang 118 ekor)');
});
