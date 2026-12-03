import test from 'node:test';
import assert from 'node:assert/strict';
import { chartPoints, filterUsers, normalizeAdminPage, parseFlockCount, resolveTheme, summarize } from '../src/admin/state.ts';
import type { Device, User } from '../src/api.ts';

const user = (name: string, role: User['role'], active = true): User =>
  ({ id: name, name, email: `${name}@kandang.id`, phone: '', role, active, coopIds: [], createdAt: '', lastActiveAt: null });
const users = [user('rani', 'pengguna'), user('budi', 'admin', false)];

test('rute admin tidak dikenal kembali ke dashboard', () => {
  assert.equal(normalizeAdminPage('x'), 'dashboard');
  assert.equal(normalizeAdminPage('coops'), 'coops');
});

test('pencarian dan filter peran', () => {
  assert.deepEqual(filterUsers(users, ' RAN', 'all').map((u) => u.name), ['rani']);
  assert.deepEqual(filterUsers(users, '', 'admin').map((u) => u.name), ['budi']);
});

test('ringkasan dihitung dari data server', () => {
  const devices = [{ status: 'online' }, { status: 'offline' }] as Device[];
  assert.deepEqual(summarize(users, devices), { totalUsers: 2, activeUsers: 1, totalDevices: 2, onlineDevices: 1 });
});

test('jumlah ayam divalidasi', () => {
  assert.equal(parseFlockCount('12'), 12);
  for (const bad of ['', '-1', '1.5', '100001']) assert.throws(() => parseFlockCount(bad));
});

test('tema otomatis mengikuti jam, pilihan manual menang', () => {
  assert.equal(resolveTheme('auto', new Date(2026, 0, 1, 9)), 'aurora');
  assert.equal(resolveTheme('auto', new Date(2026, 0, 1, 18)), 'sore');
  assert.equal(resolveTheme('auto', new Date(2026, 0, 1, 23)), 'night');
  assert.equal(resolveTheme('night', new Date(2026, 0, 1, 9)), 'night');
});

test('grafik melewati pembacaan kosong', () => {
  const points = [1, null, 3].map((v) => ({ recordedAt: '', temperatureC: v, humidityPercent: null }));
  assert.equal(chartPoints(points, 'temperatureC').split(' ').length, 2);
});
