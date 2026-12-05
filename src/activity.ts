/** Kalimat log aktivitas kandang untuk halaman Notifikasi. Murni, tanpa DOM. */
import { MUSIC_TRACKS, type ActivityItem } from './api.ts';
import { dateLabel } from './egg-report.ts';

const DEVICE: Record<string, string> = { water_pump: 'pompa air', lighting: 'lampu kandang', music: 'musik kandang' };

export function describeActivity(item: ActivityItem, meId: string) {
  // actor.id null = dijalankan sistem (jadwal lampu)
  const who = !item.actor.id ? 'Jadwal otomatis' : item.actor.id === meId ? 'Anda' : item.actor.name ?? 'Pengguna terhapus';
  if (item.kind === 'command') {
    const { on, volume, track } = item.payload;
    const device = DEVICE[item.actuator] ?? item.actuator;
    const what = volume != null ? `mengatur volume musik ke ${volume}%`
      : track != null ? `mengganti lagu musik ke "${MUSIC_TRACKS[track - 1] ?? `lagu ${track}`}"`
        : `${on ? 'menyalakan' : 'mematikan'} ${device}`;
    const result = item.status === 'done' ? { label: 'Berhasil', tone: 'ok' }
      : item.status === 'failed' ? { label: `Gagal${item.error ? `: ${item.error}` : ''}`, tone: 'bad' }
        : item.status === 'expired' ? { label: 'Tidak direspons perangkat', tone: 'bad' }
          : { label: 'Menunggu perangkat', tone: 'wait' };
    return { who, text: `${who} ${what}`, icon: item.actuator === 'water_pump' ? 'water' : item.actuator === 'lighting' ? 'light' : 'music', ...result, on };
  }
  if (item.kind === 'flock' && item.action === 'flock_event') {
    const { kind, count, to } = item.detail;
    const what = kind === 'tambah' ? `menambah ${count} ekor ayam` : `mencatat ${count} ekor ayam ${kind}`;
    return { who, text: `${who} ${what} (sekarang ${to} ekor)`, icon: 'user', label: '', tone: '', on: undefined };
  }
  if (item.kind === 'flock') {
    return { who, text: `${who} mengubah jumlah ayam dari ${item.detail.from} menjadi ${item.detail.to} ekor`, icon: 'user', label: '', tone: '', on: undefined };
  }
  const text = item.action === 'egg_log_deleted'
    ? `${who} menghapus catatan telur ${dateLabel(item.detail.date)}`
    : `${who} mencatat ${item.detail.eggCount} butir telur untuk ${dateLabel(item.detail.date)}`;
  return { who, text, icon: 'egg', label: '', tone: '', on: undefined };
}

/** Aktivitas orang lain yang lebih baru dari waktu terakhir dilihat. */
export const unseenFromOthers = (items: ActivityItem[], meId: string, seenAt: string | null) =>
  items.filter((item) => item.actor.id !== meId && (!seenAt || item.at > seenAt));
