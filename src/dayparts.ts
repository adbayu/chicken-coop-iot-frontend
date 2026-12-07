/**
 * Grafik "Perkembangan hari ini" untuk pengguna awam: rata-rata suhu/kelembapan per waktu
 * (Pagi, Siang, Sore, Malam) dalam satu hari kalender kandang. Murni, tanpa DOM.
 */
import type { TrendPoint } from './trend.ts';

export type PartKey = 'pagi' | 'siang' | 'sore' | 'malam';
export type PartStatus = 'normal' | 'near' | 'out' | 'none';

export const DAY_PARTS: { key: PartKey; label: string; range: string }[] = [
  { key: 'pagi', label: 'Pagi', range: '05.00–10.59' },
  { key: 'siang', label: 'Siang', range: '11.00–14.59' },
  { key: 'sore', label: 'Sore', range: '15.00–17.59' },
  // malam dalam satu tanggal: dini hari (00.00–04.59) dan malam (18.00–23.59)
  { key: 'malam', label: 'Malam', range: '18.00–04.59' },
];

export const STATUS_TEXT: Record<PartStatus, string> = {
  normal: 'Normal', near: 'Mendekati batas', out: 'Di luar batas', none: 'Belum ada data',
};

export const KANDANG_TZ = 'Asia/Jakarta';

const formatters = new Map<string, Intl.DateTimeFormat>();
function parts(t: number, timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    formatters.set(timeZone, f);
  }
  return Object.fromEntries(f.formatToParts(new Date(t)).map((p) => [p.type, Number(p.value)])) as Record<string, number>;
}

/** Jam lokal kandang (0–23). */
export const localHour = (t: number, timeZone = KANDANG_TZ) => parts(t, timeZone).hour;

export function partOfHour(hour: number): PartKey {
  if (hour >= 5 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

/** Awal hari (00.00 lokal kandang) untuk `t`, digeser `offsetDays` hari (−1 = kemarin). */
export function dayStart(t: number, offsetDays = 0, timeZone = KANDANG_TZ): number {
  const p = parts(t, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = asUtc - Math.floor(t / 1000) * 1000;  // selisih zona waktu terhadap UTC
  return Date.UTC(p.year, p.month - 1, p.day + offsetDays) - offset;
}

/**
 * Status nilai terhadap batas aman. "Mendekati" = masih di dalam batas tapi tinggal `margin` lagi.
 * Tanpa batas sama sekali, semua nilai dianggap normal.
 */
export function statusOf(value: number | null, low: number | null, high: number | null, margin: number): PartStatus {
  if (value == null) return 'none';
  if ((high != null && value > high) || (low != null && value < low)) return 'out';
  if ((high != null && value > high - margin) || (low != null && value < low + margin)) return 'near';
  return 'normal';
}

export interface PartStat {
  key: PartKey; label: string; range: string;
  avg: number | null; min: number | null; max: number | null; count: number; status: PartStatus;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Rata-rata, terendah, tertinggi per waktu, dari titik-titik dalam satu hari. */
export function summarizeParts(points: TrendPoint[], low: number | null, high: number | null, margin: number, timeZone = KANDANG_TZ): PartStat[] {
  const groups = new Map<PartKey, number[]>();
  for (const p of points) {
    const key = partOfHour(localHour(p.t, timeZone));
    groups.set(key, [...(groups.get(key) ?? []), p.v]);
  }
  return DAY_PARTS.map(({ key, label, range }) => {
    const values = groups.get(key) ?? [];
    const avg = values.length ? round1(values.reduce((a, b) => a + b, 0) / values.length) : null;
    return {
      key, label, range, avg, count: values.length,
      min: values.length ? round1(Math.min(...values)) : null,
      max: values.length ? round1(Math.max(...values)) : null,
      status: statusOf(avg, low, high, margin),
    };
  });
}

/**
 * Tinggi batang 0..1. Dasar grafik sedikit di bawah nilai/batas terendah supaya selisih kecil
 * tetap terlihat, tapi batang terpendek tidak pernah hilang.
 */
export function barHeights(stats: PartStat[], low: number | null, high: number | null, pad: number, floor = 0): number[] {
  const values = stats.flatMap((s) => (s.avg == null ? [] : [s.avg]));
  if (!values.length) return stats.map(() => 0);
  const lo = Math.max(floor, Math.min(...values, ...(low == null ? [] : [low])) - pad);
  const hi = Math.max(...values, ...(high == null ? [] : [high])) + pad / 4;
  return stats.map((s) => (s.avg == null ? 0 : Math.max(0.18, Math.min(1, (s.avg - lo) / (hi - lo)))));
}
