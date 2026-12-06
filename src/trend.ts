/** Perhitungan grafik tren suhu/kelembapan (murni, tanpa DOM): rentang waktu, statistik, skala, celah data. */
import type { TelemetryPoint } from './api.ts';

export type TrendRange = '30m' | '6h' | '24h';
export const TREND_RANGES: Record<TrendRange, { label: string; ms: number; bucketS: number; tickMs: number }> = {
  '30m': { label: '30 menit', ms: 30 * 60_000, bucketS: 60, tickMs: 10 * 60_000 },
  '6h': { label: '6 jam', ms: 6 * 3_600_000, bucketS: 600, tickMs: 2 * 3_600_000 },
  '24h': { label: '24 jam', ms: 24 * 3_600_000, bucketS: 1_800, tickMs: 6 * 3_600_000 },
};

export type TrendKey = 'temperatureC' | 'humidityPercent';
export interface TrendPoint { t: number; v: number }

export const trendPoints = (points: TelemetryPoint[], key: TrendKey): TrendPoint[] =>
  points.filter((p) => p[key] != null).map((p) => ({ t: new Date(p.recordedAt).getTime(), v: p[key] as number }));

const round1 = (v: number) => Math.round(v * 10) / 10;

export interface TrendStats { last: number; min: number; max: number; avg: number; change: number; since: number }

export function trendStats(points: TrendPoint[]): TrendStats | null {
  if (!points.length) return null;
  const values = points.map((p) => p.v);
  return {
    last: values.at(-1)!, min: Math.min(...values), max: Math.max(...values),
    avg: round1(values.reduce((a, b) => a + b, 0) / values.length),
    change: round1(values.at(-1)! - values[0]), since: points[0].t,
  };
}

export type TrendLevel = 'normal' | 'high' | 'low' | 'unknown';
export function trendLevel(value: number | undefined, low: number | null, high: number | null): TrendLevel {
  if (value == null) return 'unknown';
  if (high != null && value > high) return 'high';
  if (low != null && value < low) return 'low';
  return 'normal';
}

const STEPS = [0.2, 0.5, 1, 2, 5, 10, 20, 25, 50];

/**
 * Skala sumbu Y yang jujur: rentang minimal `minSpan` supaya selisih 0,1 tidak tampak seperti lonjakan,
 * dan batas aman ikut terlihat bila dekat dengan data.
 */
export function niceScale(values: number[], minSpan: number, limits: (number | null)[] = [], clamp?: [number, number]) {
  let lo = Math.min(...values), hi = Math.max(...values);
  for (const l of limits) {
    if (l != null && l >= lo - minSpan * 2 && l <= hi + minSpan * 2) { lo = Math.min(lo, l); hi = Math.max(hi, l); }
  }
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const step = STEPS.find((s) => s >= (hi - lo) / 4) ?? Math.ceil((hi - lo) / 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  if (clamp) { lo = Math.max(clamp[0], lo); hi = Math.min(clamp[1], hi); }
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo, hi, ticks };
}

/** Pisahkan titik bila ada celah lebih dari `gapMs` (perangkat offline), supaya garis tidak menyambung palsu. */
export function segments(points: TrendPoint[], gapMs: number): TrendPoint[][] {
  const out: TrendPoint[][] = [];
  for (const p of points) {
    const cur = out.at(-1);
    if (cur && p.t - cur.at(-1)!.t <= gapMs) cur.push(p);
    else out.push([p]);
  }
  return out;
}

/** Celah maksimum yang masih dianggap data bersambung untuk rentang tertentu. */
export const gapFor = (range: TrendRange) => Math.max(3 * TREND_RANGES[range].bucketS * 1000, 90_000);

/** Tanda waktu sumbu X yang rapi pada jam lokal (mis. 16.00, 16.10, 16.20). */
export function timeTicks(from: number, to: number, stepMs: number, offsetMin = new Date(from).getTimezoneOffset()): number[] {
  const offset = offsetMin * 60_000;
  const ticks: number[] = [];
  for (let t = Math.ceil((from - offset) / stepMs) * stepMs + offset; t <= to; t += stepMs) ticks.push(t);
  return ticks;
}

export const fmtNumber = (v: number) => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const fmtTick = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
export const fmtClock = (t: number) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
