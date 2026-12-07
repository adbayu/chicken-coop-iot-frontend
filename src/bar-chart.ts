/** Perhitungan grafik batang tren suhu/kelembapan (murni, tanpa DOM).
 *
 *  Mendukung dua mode:
 *  - mode "jam"  : jendela 1 jam, batang per 10 menit (6 batang)
 *  - mode "hari" : jendela 1 hari, batang per jam (24 batang)
 *
 *  Jendela bisa digeser (swipe) ke belakang; `offset` 0 = paling baru.
 */
import type { TelemetryPoint } from './api.ts';

export type BarMode = 'jam' | 'hari';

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
  /** judul jendela */
  title: (from: Date, to: Date) => string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${p2(d.getHours())}.${p2(d.getMinutes())}`;
const hh = (d: Date) => `${p2(d.getHours())}.00`;

export const BAR_MODES: Record<BarMode, BarModeSpec> = {
  jam: {
    label: 'Per jam',
    windowMs: 60 * 60_000,
    bucketMs: 10 * 60_000,
    slots: 6,
    tick: hhmm,
    title: (from, to) => `${hhmm(from)}–${hhmm(to)}`,
  },
  hari: {
    label: 'Per hari',
    windowMs: 24 * 60 * 60_000,
    bucketMs: 60 * 60_000,
    slots: 24,
    tick: hh,
    title: (from, to) => `${hhmm(from)}–${hhmm(to)}`,
  },
};

/** Awal jendela untuk offset tertentu (0 = jendela paling baru). */
export function windowFor(mode: BarMode, offset: number, now = Date.now()) {
  const spec = BAR_MODES[mode];
  // jendela dirapatkan ke kelipatan bucket supaya batang tidak bergeser separuh
  const end = Math.floor(now / spec.bucketMs) * spec.bucketMs - offset * spec.windowMs;
  return { from: end - spec.windowMs, to: end };
}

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

export type BarLevel = 'normal' | 'high' | 'low' | 'unknown';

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

export function barLevel(v: number | null, low: number | null, high: number | null): BarLevel {
  if (v == null) return 'unknown';
  if (high != null && v > high) return 'high';
  if (low != null && v < low) return 'low';
  return 'normal';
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
