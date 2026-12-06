/* Status "belum dibaca" untuk lonceng notifikasi. Murni, tanpa DOM, agar mudah diuji. */
import type { ActivityItem, Alert } from './api.ts';

/** Waktu server (ISO) dari peringatan atau aktivitas terbaru: penanda "sudah dibaca sampai sini". */
export function newestNotificationAt(alerts: Alert[], activity: ActivityItem[]): string | null {
  let newest: string | null = null;
  for (const at of [...alerts.map((a) => a.startedAt), ...activity.map((i) => i.at)]) if (!newest || at > newest) newest = at;
  return newest;
}

/**
 * Yang belum dilihat sejak halaman Notifikasi terakhir dibuka: peringatan baru dan aktivitas orang lain.
 * Setelah dibuka, semuanya dianggap terbaca walau peringatannya masih berlangsung.
 */
export function unreadNotifications(alerts: Alert[], activity: ActivityItem[], meId: string, seenAt: string | null) {
  const newer = (at: string) => !seenAt || at > seenAt;
  const alertCount = alerts.filter((a) => newer(a.startedAt)).length;
  const activityCount = activity.filter((i) => i.actor.id !== meId && newer(i.at)).length;
  return { count: alertCount + activityCount, hasAlert: alertCount > 0 };
}
