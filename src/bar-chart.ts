/** Perhitungan grafik batang tren suhu/kelembapan (murni, tanpa DOM).
 *
 *  Tiga tingkat status, bukan dua:
 *  - `normal`  : di dalam rentang aman
 *  - `warn`    : mendekati batas (dalam zona waspada di tepi rentang aman)
 *  - `high` / `low` : sudah melewati batas
 *
 *  Zona waspada (`WARN_BAND`) adalah porsi rentang aman di dekat tiap batas.
 *  Untuk suhu 22–32 °C dengan band 10%, zona waspada = 31–32 °C (atas) dan
 *  22–23 °C (bawah). Jadi "mendekati batas" benar-benar bisa terjadi.
 */
import type { TelemetryPoint } from './api.ts';

export type BarMode = 'jam' | 'hari';

/** Porsi rentang aman yang dianggap "mendekati batas". */
export const WARN_BAND = 0.1;

/** Batas minimum lebar zona waspada dalam satuan nilai (agar tidak terlalu tipis). */
const WARN_MIN_ABS = { temperatureC: 0.5, humidityPercent: 2 } as const;

export interface BarModeSpec {
  label: string;
  /** panjang jendela dalam ms */
  windowMs: number;
  /** lebar satu batang dalam ms */
  bucketMs: number;
  /** jumlah batang per jendela */
  slots: number;
  /** label sumbu X per batang */
  tick: (d: Date) => string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export const hhmm = (d: Date) => `${p2(d.getHours())}.${p2(d.getMinutes())}`;
const hh = (d: Date) => `${p2(d.getHours())}.00`;

export const BAR_MODES: Record<BarMode, BarModeSpec> = {
  jam: {
    label: 'Per jam',
    windowMs: 60 * 60_000,
    bucketMs: 10 * 60_000,
    slots: 6,
    tick: hhmm,
  },
  hari: {
    label: 'Harian',
    windowMs: 24 * 60 * 60_000,
    bucketMs: 60 * 60_000,
    slots: 24,
    tick: hh,
  },
};

export interface Bar {
  /** awal bucket */
  t: number;
  /** nilai rata-rata, null bila tidak ada pembacaan */
  v: number | null;
  /** jumlah pembacaan dalam bucket */
  n: number;
  /** label sumbu X */
  label: string;
  /** rentang jam bucket, mis. "06.00–06.09" */
  span: string;
}

export type BarLevel = 'normal' | 'warn' | 'high' | 'low' | 'unknown';

/** Rata-rata per bucket. Bucket kosong tetap muncul (v = null) agar sumbu stabil. */
export function buildBars(
  points: TelemetryPoint[],
  key: 'temperatureC' | 'humidityPercent',
  mode: BarMode,
  from: number,
): Bar[] {
  const spec = BAR_MODES[mode];
  const sums = new Array(spec.slots).fill(0);
  const counts = new Array(spec.slots).fill(0);

  for (const p of points) {
    const v = p[key];
    if (v == null) continue;
    const t = new Date(p.recordedAt).getTime();
    const idx = Math.floor((t - from) / spec.bucketMs);
    if (idx < 0 || idx >= spec.slots) continue;
    sums[idx] += v;
    counts[idx] += 1;
  }

  return Array.from({ length: spec.slots }, (_, i) => {
    const t = from + i * spec.bucketMs;
    const start = new Date(t);
    const end = new Date(t + spec.bucketMs - 60_000);
    return {
      t,
      v: counts[i] ? Math.round((sums[i] / counts[i]) * 10) / 10 : null,
      n: counts[i],
      label: spec.tick(start),
      span: `${hhmm(start)}–${hhmm(end)}`,
    };
  });
}

export interface WarnZones { lowWarn: number | null; highWarn: number | null }

/**
 * Ambang zona waspada. `lowWarn` adalah nilai mulai waspada di dekat batas
 * bawah, `highWarn` nilai mulai waspada di dekat batas atas.
 */
export function warnZones(
  low: number | null,
  high: number | null,
  kind: 'temperatureC' | 'humidityPercent',
): WarnZones {
  if (low == null || high == null || high <= low) return { lowWarn: null, highWarn: null };
  const span = high - low;
  const band = Math.max(span * WARN_BAND, WARN_MIN_ABS[kind]);
  const safeBand = Math.min(band, span / 2);
  return { lowWarn: low + safeBand, highWarn: high - safeBand };
}

/** Tingkat satu nilai terhadap batas aman, termasuk zona waspada. */
export function barLevel(
  v: number | null,
  low: number | null,
  high: number | null,
  kind: 'temperatureC' | 'humidityPercent' = 'temperatureC',
): BarLevel {
  if (v == null) return 'unknown';
  if (high != null && v > high) return 'high';
  if (low != null && v < low) return 'low';
  const { lowWarn, highWarn } = warnZones(low, high, kind);
  if (highWarn != null && v >= highWarn) return 'warn';
  if (lowWarn != null && v <= lowWarn) return 'warn';
  return 'normal';
}

/** Ringkasan jumlah batang per tingkat, untuk badge di kepala kartu. */
export interface LevelCounts { normal: number; warn: number; bad: number; empty: number }

export function levelCounts(
  bars: Bar[],
  low: number | null,
  high: number | null,
  kind: 'temperatureC' | 'humidityPercent',
): LevelCounts {
  const out: LevelCounts = { normal: 0, warn: 0, bad: 0, empty: 0 };
  for (const b of bars) {
    const lvl = barLevel(b.v, low, high, kind);
    if (lvl === 'unknown') out.empty += 1;
    else if (lvl === 'warn') out.warn += 1;
    else if (lvl === 'high' || lvl === 'low') out.bad += 1;
    else out.normal += 1;
  }
  return out;
}

export interface BarStats { min: number; max: number; avg: number; count: number }

export function barStats(bars: Bar[]): BarStats | null {
  const vals = bars.map((b) => b.v).filter((v): v is number => v != null);
  if (!vals.length) return null;
  return {
    min: Math.min(...vals),
    max: Math.max(...vals),
    avg: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
    count: vals.length,
  };
}

/** Label manusiawi untuk satu tingkat. */
export function levelLabel(
  level: BarLevel,
  words: { high: string; low: string },
): string {
  switch (level) {
    case 'high': return words.high;
    case 'low': return words.low;
    case 'warn': return 'Mendekati batas';
    case 'normal': return 'Normal';
    default: return 'Tidak ada data';
  }
}
