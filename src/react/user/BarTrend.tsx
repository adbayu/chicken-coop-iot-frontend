/** Grafik batang suhu/kelembapan dengan geser per jendela waktu.
 *
 *  Satu kali ambil data (7 hari terakhir), lalu diiris per jendela di klien.
 *  Jendela dibuka pada bacaan terbaru, bukan pada "sekarang", supaya grafik
 *  tidak kosong ketika perangkat sedang offline.
 */
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { api, type TelemetryPoint } from '../../api.ts';
import { BAR_MODES, barLevel, barStats, buildBars, type BarMode } from '../../bar-chart.ts';
import { fmtNumber } from '../../trend.ts';

interface Spec {
  title: string;
  key: 'temperatureC' | 'humidityPercent';
  unit: string;
  color: string;
  minSpan: number;
  clamp?: [number, number];
  low: number | null;
  high: number | null;
  words: { high: string; low: string };
  icon: string;
}

const W = 560, H = 210, L = 44, R = 12, T = 18, B = 40;
const LOOKBACK_DAYS = 7;

function scaleFor(values: number[], minSpan: number, low: number | null, high: number | null, clamp?: [number, number]) {
  let lo = Math.min(...values), hi = Math.max(...values);
  for (const l of [low, high]) {
    if (l != null && l >= lo - minSpan && l <= hi + minSpan) { lo = Math.min(lo, l); hi = Math.max(hi, l); }
  }
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  if (clamp) { lo = Math.max(clamp[0], lo); hi = Math.min(clamp[1], hi); }
  return { lo, hi };
}

const p2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${p2(d.getHours())}.${p2(d.getMinutes())}`;
const dmy = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

/** Label jendela: jam saja untuk mode jam, dengan tanggal untuk mode hari. */
function windowLabel(mode: BarMode, from: number, to: number) {
  const a = new Date(from), b = new Date(to);
  return mode === 'jam' ? `${hhmm(a)}–${hhmm(b)}` : `${dmy(a)} ${hhmm(a)} – ${dmy(b)} ${hhmm(b)}`;
}

/** Awal jendela ke-`offset`, dihitung mundur dari `anchor`.
 *
 *  Pembulatan ke ATAS supaya bacaan terakhir (yang mungkin jatuh di tengah
 *  bucket) tetap masuk ke jendela paling baru — kalau dibulatkan ke bawah,
 *  jendela berakhir tepat sebelum bacaan itu dan grafik tampak kosong.
 */
function windowFor(mode: BarMode, offset: number, anchor: number) {
  const spec = BAR_MODES[mode];
  const end = Math.ceil(anchor / spec.bucketMs) * spec.bucketMs - offset * spec.windowMs;
  return { from: end - spec.windowMs, to: end };
}

function BarTrend({ spec, points, mode, from, loading }: {
  spec: Spec; points: TelemetryPoint[]; mode: BarMode; from: number; loading: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  // klik/tap "menempel"; hover hanya sementara
  const [pinned, setPinned] = useState<number | null>(null);
  const mspec = BAR_MODES[mode];
  const bars = useMemo(() => buildBars(points, spec.key, mode, from), [points, spec.key, mode, from]);
  const stats = barStats(bars);
  const vals = bars.map((b) => b.v).filter((v): v is number => v != null);

  if (!vals.length) {
    return <article className="bar-card">
      <header className="bar-card-head">
        <div className="bar-card-title"><span className="bar-card-icon" aria-hidden="true">{spec.icon}</span>
          <div><h3>{spec.title}</h3><p>Sentuh batang untuk melihat detail</p></div></div>
      </header>
      <p className="bar-empty">{loading ? 'Memuat data…' : 'Tidak ada pembacaan pada jendela ini. Geser untuk melihat waktu lain.'}</p>
    </article>;
  }

  const scale = scaleFor(vals, spec.minSpan, spec.low, spec.high, spec.clamp);
  const plotW = W - L - R, plotH = H - T - B;
  const slotW = plotW / mspec.slots;
  const barW = Math.max(5, Math.min(34, slotW * 0.62));
  const y = (v: number) => T + (1 - (v - scale.lo) / (scale.hi - scale.lo)) * plotH;
  const gridVals = Array.from({ length: 4 }, (_, i) => scale.lo + ((scale.hi - scale.lo) / 3) * i);
  const shown = pinned ?? active;
  const sel = shown != null ? bars[shown] : null;
  const selLevel = sel ? barLevel(sel.v, spec.low, spec.high) : 'unknown';
  const showValues = mspec.slots <= 8;
  const pick = (i: number) => setPinned((cur) => (cur === i ? null : i));

  return <article className="bar-card">
    <header className="bar-card-head">
      <div className="bar-card-title">
        <span className="bar-card-icon" aria-hidden="true">{spec.icon}</span>
        <div><h3>{spec.title}</h3><p>Sentuh batang untuk melihat detail</p></div>
      </div>
      {stats && <span className={`bar-badge is-${barLevel(stats.avg, spec.low, spec.high)}`}>
        avg {fmtNumber(stats.avg)}{spec.unit}
      </span>}
    </header>

    <svg className="bar-chart" viewBox={`0 0 ${W} ${H}`} role="img"
         aria-label={`Grafik batang ${spec.title}`}>
      {gridVals.map((v, i) => (
        <g key={i}>
          <line x1={L} y1={y(v)} x2={W - R} y2={y(v)} className="bar-grid" />
          <text x={L - 6} y={y(v) + 4} className="bar-tick" textAnchor="end">{fmtNumber(Math.round(v * 10) / 10)}</text>
        </g>
      ))}

      {[spec.low, spec.high].map((lim, i) => lim != null && lim >= scale.lo && lim <= scale.hi
        ? <g key={`lim${i}`}>
            <line x1={L} y1={y(lim)} x2={W - R} y2={y(lim)} className="bar-limit" />
            <text x={L + 4} y={y(lim) - 5} className="bar-limit-text">batas {fmtNumber(lim)}{spec.unit}</text>
          </g>
        : null)}

      {bars.map((b, i) => {
        const lvl = barLevel(b.v, spec.low, spec.high);
        const cx = L + i * slotW + slotW / 2;
        return <g key={b.t}>
          {b.v != null && (
            <rect x={cx - barW / 2} y={y(b.v)} width={barW}
                  height={Math.max(2, H - B - y(b.v))}
                  rx={Math.min(5, barW / 3)}
                  className={`bar-rect is-${lvl}${shown === i ? ' is-active' : ''}`} />
          )}
          {b.v != null && showValues && (
            <text x={cx} y={y(b.v) - 6} className="bar-value" textAnchor="middle">{fmtNumber(b.v)}</text>
          )}
          <rect x={L + i * slotW} y={T} width={slotW} height={plotH}
                fill="transparent" role="button" tabIndex={0}
                aria-label={`${b.span}: ${b.v != null ? `${fmtNumber(b.v)}${spec.unit}` : 'tidak ada data'}`}
                onClick={() => pick(i)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} />
          <text x={cx} y={H - 14} className="bar-tick" textAnchor="middle">
            {mspec.slots > 12 ? (i % 3 === 0 ? b.label : '') : b.label}
          </text>
        </g>;
      })}
      <line x1={L} y1={H - B} x2={W - R} y2={H - B} className="bar-base" />
    </svg>

    <div className="bar-detail" aria-live="polite">
      {sel
        ? <>{sel.span}: <strong>{sel.v != null ? `${fmtNumber(sel.v)}${spec.unit}` : 'tidak ada data'}</strong>
            {sel.v != null && <span className={`bar-detail-level is-${selLevel}`}>
              {selLevel === 'high' ? spec.words.high : selLevel === 'low' ? spec.words.low : 'Normal'}
            </span>}</>
        : <span className="bar-detail-hint">
            {stats ? `Terendah ${fmtNumber(stats.min)}${spec.unit} · tertinggi ${fmtNumber(stats.max)}${spec.unit} · ${stats.count}/${mspec.slots} slot terisi` : ''}
          </span>}
    </div>
  </article>;
}

export function TrendBars({ coopId, rules, onError }: {
  coopId: string;
  rules: { tempMin: number | null; tempMax: number | null; humMin: number | null; humMax: number | null } | null;
  onError: (e: unknown) => string;
}) {
  const [mode, setMode] = useState<BarMode>('jam');
  const [offset, setOffset] = useState(0);
  const [points, setPoints] = useState<TelemetryPoint[] | null>(null);
  const [anchor, setAnchor] = useState<number>(() => Date.now());
  const [error, setError] = useState('');
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!coopId) return;
    let alive = true;
    const load = () => {
      const to = new Date();
      const from = new Date(to.getTime() - LOOKBACK_DAYS * 86_400_000);
      api.telemetry(coopId, from, 5000, to, 60).then(
        (r) => {
          if (!alive) return;
          setPoints(r.points);
          setError('');
          // buka pada bacaan terbaru; kalau data masih segar, pakai "sekarang"
          const last = r.points.length ? new Date(r.points[r.points.length - 1].recordedAt).getTime() : 0;
          const now = Date.now();
          setAnchor(last && now - last < 3_600_000 ? now : (last || now));
        },
        (cause) => { if (alive) setError(onError(cause)); },
      );
    };
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [coopId, onError]);

  const { from, to } = windowFor(mode, offset, anchor);
  const mspec = BAR_MODES[mode];
  const slice = useMemo(
    () => (points ?? []).filter((p) => {
      const t = new Date(p.recordedAt).getTime();
      return t >= from && t < to;
    }),
    [points, from, to],
  );

  const shift = (dir: 1 | -1) => setOffset((o) => Math.max(0, o + dir));

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    if (!start) return;
    touch.current = null;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy)) return;
    // geser ke kiri (dx < 0) = mundur ke jendela lebih lama
    shift(dx < 0 ? 1 : -1);
  };

  const specs: Spec[] = [
    { title: 'Suhu', key: 'temperatureC', unit: '°C', color: 'var(--ds-data-temp)', minSpan: 2,
      low: rules?.tempMin ?? null, high: rules?.tempMax ?? null,
      words: { high: 'Terlalu panas', low: 'Terlalu dingin' }, icon: '🌡️' },
    { title: 'Kelembapan', key: 'humidityPercent', unit: '%', color: 'var(--ds-data-humidity)', minSpan: 10, clamp: [0, 100],
      low: rules?.humMin ?? null, high: rules?.humMax ?? null,
      words: { high: 'Terlalu lembap', low: 'Terlalu kering' }, icon: '💧' },
  ];

  return <section className="bar-section">
    <div className="bar-toolbar">
      <div className="bar-heading">
        <span className="bar-heading-icon" aria-hidden="true">📊</span>
        <div><h2>{mode === 'jam' ? 'Perkembangan per jam' : 'Perkembangan harian'}</h2>
          <p>{mode === 'jam' ? 'Rata-rata per 10 menit, jendela 1 jam' : 'Rata-rata per jam, jendela 24 jam'}</p></div>
      </div>
      <label className="bar-select">
        <span className="sr-only">Rentang</span>
        <select value={mode} onChange={(e) => { setMode(e.target.value as BarMode); setOffset(0); }}>
          <option value="jam">Per jam</option>
          <option value="hari">Harian</option>
        </select>
      </label>
    </div>

    <div className="bar-window">
      <button className="bar-nav" type="button" onClick={() => shift(-1)} disabled={offset === 0}
              aria-label="Jendela lebih baru">‹</button>
      <div className="bar-window-label">
        <strong>{windowLabel(mode, from, to)}</strong>
        <small>{offset === 0 ? 'Paling baru' : `${offset} ${mode === 'jam' ? 'jam' : 'hari'} sebelumnya`}</small>
      </div>
      <button className="bar-nav" type="button" onClick={() => shift(1)}
              aria-label="Jendela lebih lama">›</button>
    </div>

    {error && <p className="form-error" role="alert">{error}</p>}

    <div className="bar-grid-2" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {specs.map((s) => <BarTrend key={s.key} spec={s} points={slice} mode={mode} from={from} loading={points === null} />)}
    </div>

    <div className="bar-legend">
      <span className="bar-legend-item"><i />Normal</span>
      <span className="bar-legend-item"><i className="is-warn" />Mendekati batas</span>
      <span className="bar-legend-item"><i className="is-bad" />Di luar batas</span>
      <span className="bar-legend-hint">Geser kartu ke kiri/kanan untuk pindah {mode === 'jam' ? 'jam' : 'hari'}</span>
    </div>
  </section>;
}
