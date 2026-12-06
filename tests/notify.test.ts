import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActivityItem, Alert } from '../src/api.ts';
import { newestNotificationAt, unreadNotifications } from '../src/notify.ts';

const alert = (id: number, startedAt: string, resolvedAt: string | null = null) =>
  ({ id, coopId: 'c1', coopName: 'K', kind: 'temp_high', value: 33, threshold: 32, startedAt, resolvedAt }) as Alert;
const act = (id: string, at: string, actor: string) => ({ id, kind: 'command', at, actor: { id: actor, name: actor } }) as unknown as ActivityItem;

const alerts = [alert(2, '2026-12-06T10:00:00.000Z'), alert(1, '2026-12-06T08:00:00.000Z', '2026-12-06T08:30:00.000Z')];
const activity = [act('cmd-2', '2026-12-06T09:00:00.000Z', 'u2'), act('cmd-1', '2026-12-06T09:30:00.000Z', 'me')];

test('semua dihitung sebelum halaman Notifikasi pernah dibuka, kecuali aktivitas sendiri', () => {
  assert.deepEqual(unreadNotifications(alerts, activity, 'me', null), { count: 3, hasAlert: true });
});

test('setelah dibuka, peringatan yang masih berlangsung tidak lagi dihitung', () => {
  const seen = newestNotificationAt(alerts, activity);
  assert.equal(seen, '2026-12-06T10:00:00.000Z');
  assert.deepEqual(unreadNotifications(alerts, activity, 'me', seen), { count: 0, hasAlert: false });
});

test('peringatan baru sesudah dibuka menyalakan lagi lonceng', () => {
  const next = [alert(3, '2026-12-06T10:05:00.000Z'), ...alerts];
  assert.deepEqual(unreadNotifications(next, activity, 'me', '2026-12-06T10:00:00.000Z'), { count: 1, hasAlert: true });
  assert.deepEqual(unreadNotifications(alerts, [act('cmd-3', '2026-12-06T10:01:00.000Z', 'u2'), ...activity], 'me', '2026-12-06T10:00:00.000Z'), { count: 1, hasAlert: false });
});

test('tanpa data, tidak ada penanda', () => {
  assert.equal(newestNotificationAt([], []), null);
});
