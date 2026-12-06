/* Notifikasi sistem (pojok layar / panel notifikasi HP) lewat service worker /sw.js.
   Android Chrome menolak `new Notification()`, jadi selalu lewat registration.showNotification. */

export const NOTIFY_URL = '/app/notifications';
const ICON = '/src/assets/logo-smart-poultry-mark-256.png';

export type NotifyPermission = NotificationPermission | 'unsupported';

export function systemNotifySupported() {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
}

export function notifyPermission(): NotifyPermission {
  return systemNotifySupported() ? Notification.permission : 'unsupported';
}

let registration: Promise<ServiceWorkerRegistration | null> | null = null;
function worker() {
  registration ??= systemNotifySupported()
    ? navigator.serviceWorker.register('/sw.js').catch(() => null)
    : Promise.resolve(null);
  return registration;
}

/** Daftarkan worker lebih awal agar klik notifikasi bisa membuka aplikasi. */
export function initSystemNotify() { void worker(); }

export async function requestNotifyPermission(): Promise<NotifyPermission> {
  if (!systemNotifySupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  await worker();
  return result;
}

/** Tampilkan notifikasi sistem. `tag` sama menggantikan yang lama, bukan menumpuk. */
export async function showSystemNotification(title: string, body: string, tag: string) {
  if (notifyPermission() !== 'granted') return;
  const reg = await worker();
  await reg?.showNotification(title, { body, tag, icon: ICON, badge: ICON, data: { url: NOTIFY_URL } }).catch(() => undefined);
}

/** Tutup semua notifikasi sistem dari aplikasi ini: dipanggil saat halaman Notifikasi dibuka. */
export async function clearSystemNotifications() {
  if (notifyPermission() !== 'granted') return;
  const reg = await worker();
  for (const n of (await reg?.getNotifications().catch(() => [])) ?? []) n.close();
}
