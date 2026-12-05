/** Kalimat peringatan otomatis (suhu, kelembapan, perangkat offline). Murni, tanpa DOM. */
import type { Alert } from './api.ts';

const fmt = (n: number | null, digits = 1) => (n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: digits }));

export function describeAlert(alert: Alert) {
  const open = !alert.resolvedAt;
  switch (alert.kind) {
    case 'temp_high': return { title: open ? 'Suhu terlalu panas' : 'Suhu sempat terlalu panas', text: `Suhu ${fmt(alert.value)}°C, batas ${fmt(alert.threshold)}°C.`, icon: 'temp' };
    case 'temp_low': return { title: open ? 'Suhu terlalu dingin' : 'Suhu sempat terlalu dingin', text: `Suhu ${fmt(alert.value)}°C, batas ${fmt(alert.threshold)}°C.`, icon: 'temp' };
    case 'hum_high': return { title: open ? 'Kelembapan terlalu tinggi' : 'Kelembapan sempat terlalu tinggi', text: `Kelembapan ${fmt(alert.value)}%, batas ${fmt(alert.threshold)}%.`, icon: 'humidity' };
    case 'hum_low': return { title: open ? 'Kelembapan terlalu rendah' : 'Kelembapan sempat terlalu rendah', text: `Kelembapan ${fmt(alert.value)}%, batas ${fmt(alert.threshold)}%.`, icon: 'humidity' };
    default: return {
      title: open ? 'Perangkat tidak lapor' : 'Perangkat sempat tidak lapor',
      text: open ? `Tidak ada data lebih dari ${fmt(alert.threshold, 0)} menit. Periksa listrik dan Wi-Fi kandang.` : 'Perangkat sudah tersambung lagi.',
      icon: 'wifi',
    };
  }
}

/** Lama berlangsung, mis. "12 menit" atau "2 jam 5 menit". */
export function alertDuration(alert: Alert, now = Date.now()) {
  const minutes = Math.max(0, Math.round(((alert.resolvedAt ? Date.parse(alert.resolvedAt) : now) - Date.parse(alert.startedAt)) / 60_000));
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  return `${hours} jam${minutes % 60 ? ` ${minutes % 60} menit` : ''}`;
}
