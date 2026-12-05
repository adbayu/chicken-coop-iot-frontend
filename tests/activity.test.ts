import test from 'node:test';
import assert from 'node:assert/strict';
import { describeActivity, unseenFromOthers } from '../src/activity.ts';
import type { ActivityItem } from '../src/api.ts';

const base = { at: '2026-12-05T10:00:00.000Z', actor: { id: 'u2', name: 'Budi' } };
const cmd = (payload: object, status = 'done', extra = {}) => ({ ...base, id: 'cmd-1', kind: 'command', actuator: 'lighting', payload, status, error: null, doneAt: null, ...extra }) as ActivityItem;

test('kalimat aktivitas alat menyebut pelaku, aksi, dan hasil di perangkat', () => {
  assert.deepEqual([describeActivity(cmd({ on: true }), 'u1').text, describeActivity(cmd({ on: true }), 'u1').label], ['Budi menyalakan lampu kandang', 'Berhasil']);
  assert.equal(describeActivity(cmd({ on: false }), 'u2').text, 'Anda mematikan lampu kandang');
  assert.equal(describeActivity(cmd({ on: true, volume: 70 }, 'done', { actuator: 'music' }), 'u1').text, 'Budi mengatur volume musik ke 70%');
  assert.equal(describeActivity(cmd({ on: true }, 'expired'), 'u1').label, 'Tidak direspons perangkat');
  assert.equal(describeActivity(cmd({ on: true }, 'failed', { error: 'relay' }), 'u1').label, 'Gagal: relay');
  assert.equal(describeActivity(cmd({ on: true }, 'sent'), 'u1').label, 'Menunggu perangkat');
});

test('kalimat telur dan jumlah ayam', () => {
  assert.match(describeActivity({ ...base, id: 'log-1', kind: 'egg', action: 'egg_log_saved', detail: { date: '2026-12-05', eggCount: 17 } }, 'u1').text, /^Budi mencatat 17 butir telur untuk .*5 Des 2026$/);
  assert.equal(describeActivity({ ...base, id: 'log-2', kind: 'flock', action: 'update_flock', detail: { from: 12, to: 20 } }, 'u1').text, 'Budi mengubah jumlah ayam dari 12 menjadi 20 ekor');
});

test('belum dibaca = aktivitas orang lain setelah terakhir dilihat', () => {
  const items = [cmd({ on: true }), { ...cmd({ on: false }), id: 'cmd-2', at: '2026-12-05T09:00:00.000Z' }, { ...cmd({ on: true }), id: 'cmd-3', actor: { id: 'u1', name: 'Rani' } }];
  assert.equal(unseenFromOthers(items, 'u1', null).length, 2);
  assert.deepEqual(unseenFromOthers(items, 'u1', '2026-12-05T09:30:00.000Z').map((i) => i.id), ['cmd-1']);
});
