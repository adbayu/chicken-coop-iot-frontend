/** Kalimat log admin yang bisa dibaca manusia, dan baris untuk export. Murni, tanpa DOM. */
import { MUSIC_TRACKS, type AdminLogItem, type LogCategory } from '../api.ts';
import { dateLabel } from '../egg-report.ts';

export const CATEGORY_LABELS: Record<LogCategory, string> = {
  alat: 'Kontrol alat', telur: 'Catatan telur', populasi: 'Populasi ayam', pengguna: 'Pengguna',
  kandang: 'Kandang & aturan', perangkat: 'Perangkat', lainnya: 'Lainnya',
};

const DEVICE: Record<string, string> = { water_pump: 'pompa air', lighting: 'lampu', music: 'musik' };
const STATUS: Record<string, string> = { done: 'berhasil', failed: 'gagal', expired: 'tidak direspons perangkat', pending: 'menunggu perangkat', sent: 'dikirim ke perangkat' };

const n = (v: unknown) => Number(v).toLocaleString('id-ID');
const date = (v: unknown) => (typeof v === 'string' ? dateLabel(v) : '');

/** "Siapa" pelaku: null = sistem (jadwal otomatis). */
export const actorName = (item: AdminLogItem) => (item.actor.id ? item.actor.name ?? 'Pengguna terhapus' : 'Jadwal otomatis');

/** Apa yang dilakukan, tanpa subjek. Contoh: "menyalakan lampu". */
export function logAction(item: AdminLogItem): string {
  const d = item.detail;
  switch (item.action) {
    case 'actuator_command': {
      const device = DEVICE[String(d.actuator)] ?? String(d.actuator);
      if (d.volume != null) return `mengatur volume musik ke ${d.volume}%`;
      if (d.track != null) return `mengganti lagu ke "${MUSIC_TRACKS[Number(d.track) - 1] ?? `lagu ${d.track}`}"`;
      return `${d.on ? 'menyalakan' : 'mematikan'} ${device}`;
    }
    case 'egg_log_saved': return `mencatat ${n(d.eggCount)} butir telur untuk ${date(d.date)}${d.feedKg != null ? `, pakan ${n(d.feedKg)} kg` : ''}`;
    case 'egg_log_deleted': return `menghapus catatan telur ${date(d.date)}`;
    case 'update_flock': return `mengubah jumlah ayam dari ${n(d.from)} menjadi ${n(d.to)} ekor`;
    case 'flock_event': return d.kind === 'tambah'
      ? `menambah ${n(d.count)} ekor ayam (jadi ${n(d.to)} ekor)`
      : `mencatat ${n(d.count)} ekor ayam ${d.kind} pada ${date(d.date)} (jadi ${n(d.to)} ekor)`;
    case 'create_user': return `membuat akun ${item.target ?? ''} (${d.role ?? 'pengguna'})`;
    case 'update_user': {
      const parts = [d.role && `peran jadi ${d.role}`, d.active === false && 'menonaktifkan', d.active === true && 'mengaktifkan', d.passwordReset && 'mengganti kata sandi',
        (d.name || d.phone) && 'mengubah profil'].filter(Boolean);
      return `memperbarui akun ${item.target ?? ''}${parts.length ? ` (${parts.join(', ')})` : ''}`;
    }
    case 'set_coop_members': return `mengatur anggota kandang (${(d.userIds as unknown[] | undefined)?.length ?? 0} orang)`;
    case 'set_user_coops': return `mengatur kandang untuk ${item.target ?? 'pengguna'} (${(d.coopIds as unknown[] | undefined)?.length ?? 0} kandang)`;
    case 'register': return 'mendaftar akun baru';
    case 'change_password': return 'mengganti kata sandinya';
    case 'create_coop': return `menambah kandang baru "${d.name ?? ''}"`;
    case 'update_coop': return 'mengubah data kandang';
    case 'update_rules': return 'mengubah aturan & jadwal kandang';
    case 'create_device': return `menambah perangkat ${item.target ?? ''}`;
    case 'update_device': return d.revokeKey ? `mencabut kunci perangkat ${item.target ?? ''}` : `mengubah perangkat ${item.target ?? ''}`;
    case 'rotate_device_key': return `membuat kunci baru untuk ${item.target ?? 'perangkat'}`;
    case 'delete_device': return `menghapus perangkat ${item.target ?? ''}`;
    default: return item.action.replace(/_/g, ' ');
  }
}

/** Hasil perintah alat (kosong untuk log lain). */
export const logStatus = (item: AdminLogItem) =>
  (item.action === 'actuator_command' ? STATUS[String(item.detail.status)] ?? String(item.detail.status) : '');

export const LOG_HEAD = ['Waktu', 'Pelaku', 'Kandang', 'Kategori', 'Aktivitas', 'Hasil'];
export const logRow = (item: AdminLogItem) => [
  new Date(item.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' }),
  actorName(item), item.coop?.name ?? '—', CATEGORY_LABELS[item.category], logAction(item).replace(/\s+/g, ' ').trim(), logStatus(item) || '—',
];

/** Awal dan akhir hari lokal (epoch ms) dari input tanggal YYYY-MM-DD; kosong = tanpa batas. */
export function dayBounds(from: string, to: string) {
  return {
    from: from ? new Date(`${from}T00:00:00`).getTime() : undefined,
    to: to ? new Date(`${to}T23:59:59.999`).getTime() : undefined,
  };
}
