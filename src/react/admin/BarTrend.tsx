/** Grafik batang suhu/kelembapan — kartu tunggal, tanpa garis bantu.
 *
 *  Keputusan desain:
 *  - TIDAK ada garis apa pun di belakang batang (tanpa gridline, tanpa garis
 *    batas putus-putus, tanpa track vertikal). Zona aman/waspada dikomunikasikan
 *    lewat bidang warna lembut, bukan garis.
 *  - Nilai batas tetap terbaca dari chip di kepala metrik ("Aman 22,0–32,0°C")
 *    dan dari warna batang, jadi informasi tidak hilang.
 *  - Satu kartu berisi dua metrik agar grafik dapat ruang vertikal lebih besar.
 *  - Status tidak hanya warna: ada teks pada pill dan label pada tooltip.
 */
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { api, type TelemetryPoint } from '../../api.ts';
import {
  BAR_MODES, barLevel, barStats, buildBars, levelCounts, levelLabel,
  type BarLevel, type BarMode,
} from '../../bar-chart.ts';
import { fmtNumber } from '../../trend.ts';
import '../../bar-trend.css';

type Kind = 'temperatureC' | 'humidityPercent';

interface Spec {
  title: string;
  key: Kind;
  unit: string;
  minSpan: number;
  clamp?: [number, number];
  low: number | null;
  high: number | null;
  words: { high: string; low: string };
  icon: string;
}

const W = 600, H = 176, L = 4, R = 4, T = 26, B = 26;
const LOOKBACK_DAYS = 7;

/** Batang dengan sudut atas membulat, kaki rata di garis dasar.
 *
 *  Ditulis eksplisit dengan 4 sudut supaya lebar batang selalu terpakai —
 *  versi sebelumnya bisa menghasilkan garis tipis saat h kecil.
 */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const bottom = y + h;
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return [
    `M${x},${bottom}`,
    `L${x},${y + rr}`,
    `Q${x},${y} ${x + rr},${y}`,
    `L${x + w - rr},${y}`,
    `Q${x + w},${y} ${x + w},${y + rr}`,
    `L${x + w},${bottom}`,
    'Z',
  ].join(' ');
}

function scaleFor(
  values: number[],
  minSpan: number,
  low: number | null,
  high: number | null,
  clamp?: [number, number],
) {
  const dLo = Math.min(...values), dHi = Math.max(...values);
  let lo = dLo, hi = dHi;
  const maxStretch = 6;
  for (const l of [low, high]) {
    if (l == null) continue;
    const span = Math.max(hi - lo, minSpan);
    if (Math.abs(l - lo) <= span * maxStretch && Math.abs(l - hi) <= span * maxStretch) {
      lo = Math.min(lo, l);
      hi = Math.max(hi, l);
    }
  }
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const pad = (hi - lo) * 0.1;
  lo -= pad; hi += pad;
  if (clamp) { lo = Math.max(clamp[0], lo); hi = Math.min(clamp[1], hi); }
  return { lo, hi };
}

const dmy = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const p2 = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${p2(d.getHours())}.${p2(d.getMinutes())}`;

function windowLabel(mode: BarMode, from: number, to: number) {
  const a = new Date(from), b = new Date(to);
  return mode === 'jam' ? `${hm(a)}–${hm(b)}` : `${dmy(a)} ${hm(a)} – ${dmy(b)} ${hm(b)}`;
}

function windowFor(mode: BarMode, offset: number, anchor: number) {
  const spec = BAR_MODES[mode];
  const end = Math.ceil(anchor / spec.bucketMs) * spec.bucketMs - offset * spec.windowMs;
  return { from: end - spec.windowMs, to: end };
}

function MetricChart({ spec, points, mode, from, loading, gid }: {
  spec: Spec; points: TelemetryPoint[]; mode: BarMode; from: number;
  loading: boolean; gid: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const mspec = BAR_MODES[mode];
  const bars = useMemo(() => buildBars(points, spec.key, mode, from), [points, spec.key, mode, from]);
  const stats = barStats(bars);
  const counts = levelCounts(bars, spec.low, spec.high, spec.key);
  const vals = bars.map((b) => b.v).filter((v): v is number => v != null);
  const shown = pinned ?? hover;

  const empty = !vals.length;
  const scale = empty ? { lo: 0, hi: 1 } : scaleFor(vals, spec.minSpan, spec.low, spec.high, spec.clamp);
  const plotW = W - L - R, plotH = H - T - B;
  const slotW = plotW / mspec.slots;
  const barW = Math.max(8, Math.min(30, slotW * 0.6));
  const y = (v: number) => T + (1 - (v - scale.lo) / (scale.hi - scale.lo)) * plotH;
  const pick = (i: number) => setPinned((cur) => (cur === i ? null : i));

  const overall: BarLevel = counts.bad > 0 ? 'high' : counts.warn > 0 ? 'warn' : counts.normal > 0 ? 'normal' : 'unknown';

  // tanda sumbu Y dibulatkan ke angka rapi
  const niceStep = (() => {
    const raw = (scale.hi - scale.lo) / 2;
    const steps = [0.5, 1, 2, 2.5, 5, 10, 20, 25];
    return steps.find((s) => s >= raw) ?? Math.ceil(raw);
  })();
  const ticks = [scale.hi, scale.lo + (scale.hi - scale.lo) / 2, scale.lo]
    .map((t) => Math.round(t / niceStep) * niceStep);

  const showValues = mspec.slots <= 8;

  return <section className="mc">
    <header className="mc-head">
      <div className="mc-lead">
        <span className="mc-icon" aria-hidden="true">{spec.icon}</span>
        <div className="mc-lead-text">
          <span className="mc-name">{spec.title}</span>
          <span className="mc-hero">
            <small className="mc-avg-label">Rata-rata</small>
            <strong>{stats ? fmtNumber(stats.avg) : '–'}</strong>
            <small>{spec.unit}</small>
          </span>
        </div>
      </div>
      <div className="mc-side">
        <span className={`mc-pill is-${overall}`}>
          <i aria-hidden="true" />
          {overall === 'unknown' ? 'Tidak ada data'
            : overall === 'normal' ? 'Semua normal'
            : overall === 'warn' ? `${counts.warn} mendekati`
            : `${counts.bad} di luar batas`}
        </span>
        <span className="mc-range">
          {spec.low != null && spec.high != null
            ? `Aman ${fmtNumber(spec.low)}–${fmtNumber(spec.high)}${spec.unit}`
            : spec.high != null ? `Aman maks ${fmtNumber(spec.high)}${spec.unit}`
            : spec.low != null ? `Aman min ${fmtNumber(spec.low)}${spec.unit}`
            : 'Batas belum diatur'}
        </span>
      </div>
    </header>

    <div className="mc-plot">
      <div className="mc-axis" aria-hidden="true">
        {ticks.map((t, i) => (
          <span key={i} style={{ top: `${(y(t) / H) * 100}%` }}>{fmtNumber(t)}</span>
        ))}
      </div>

      <svg className="mc-svg" viewBox={`0 0 ${W} ${H}`} role="img"
           aria-label={`Grafik batang ${spec.title}, rata-rata ${stats ? fmtNumber(stats.avg) : 'tidak ada data'} ${spec.unit}`}>
        <defs>
          {(['normal', 'warn', 'bad'] as const).map((k) => (
            <linearGradient key={k} id={`${gid}-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={`var(--bar-${k}-top)`} />
              <stop offset="100%" stopColor={`var(--bar-${k})`} />
            </linearGradient>
          ))}
        </defs>

        {/* batang — tanpa track, tanpa gridline */}
        {bars.map((b, i) => {
          const lvl = barLevel(b.v, spec.low, spec.high, spec.key);
          const cx = L + i * slotW + slotW / 2;
          const x = cx - barW / 2;
          const dim = shown != null && shown !== i;
          const fill = lvl === 'normal' ? `url(#${gid}-normal)`
            : lvl === 'warn' ? `url(#${gid}-warn)`
            : (lvl === 'high' || lvl === 'low') ? `url(#${gid}-bad)` : 'transparent';
          return <g key={b.t}>
            {b.v != null && (
              <>
                <path d={barPath(x, y(b.v), barW, H - B - y(b.v), barW / 2)}
                      className={`mc-bar${dim ? ' is-dim' : ''}${shown === i ? ' is-active' : ''}`}
                      fill={fill} />
                {showValues && (
                  <text x={cx} y={y(b.v) - 8} className="mc-val" textAnchor="middle">{fmtNumber(b.v)}</text>
                )}
              </>
            )}
            <rect x={L + i * slotW} y={T - 8} width={slotW} height={plotH + 8}
                  fill="transparent" role="button" tabIndex={0}
                  aria-label={`${b.span}: ${b.v != null ? `${fmtNumber(b.v)}${spec.unit}, ${levelLabel(lvl, spec.words)}` : 'tidak ada data'}`}
                  onClick={() => pick(i)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }}
                  onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            <text x={cx} y={H - 7} className="mc-tick" textAnchor="middle">
              {mspec.slots > 12 ? (i % 4 === 0 ? b.label : '') : b.label}
            </text>
          </g>;
        })}
      </svg>


      {empty && <p className="mc-empty">{loading ? 'Memuat…' : 'Tidak ada data pada jendela ini'}</p>}
    </div>

    <footer className="mc-foot">
      {stats
        ? <>
            <span><i className="dot is-min" />Terendah <b>{fmtNumber(stats.min)}{spec.unit}</b></span>
            <span><i className="dot is-max" />Tertinggi <b>{fmtNumber(stats.max)}{spec.unit}</b></span>
            <span className="mc-filled">{stats.count}/{mspec.slots} slot</span>
          </>
        : <span className="mc-filled">Belum ada pembacaan</span>}
    </footer>
  </section>;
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
    // geser ke KANAN (dx > 0) = tarik data lama masuk dari kiri
    shift(dx > 0 ? 1 : -1);
  };

  const specs: Spec[] = [
    {
      title: 'Suhu', key: 'temperatureC', unit: '°C', minSpan: 2,
      low: rules?.tempMin ?? null, high: rules?.tempMax ?? null,
      words: { high: 'Terlalu panas', low: 'Terlalu dingin' }, icon: '🌡️',
    },
    {
      title: 'Kelembapan', key: 'humidityPercent', unit: '%', minSpan: 10, clamp: [0, 100],
      low: rules?.humMin ?? null, high: rules?.humMax ?? null,
      words: { high: 'Terlalu lembap', low: 'Terlalu kering' }, icon: '💧',
    },
  ];

  const hasRules = specs.some((s) => s.low != null && s.high != null);

  return <section className="bar-wrap">
    <div className="bar-top">
      <div className="bar-top-title">
        <h2>Tren lingkungan</h2>
        <p>{mode === 'jam' ? 'Rata-rata tiap 10 menit' : 'Rata-rata tiap jam'}</p>
      </div>
      <div className="seg" role="group" aria-label="Rentang waktu">
        {(Object.keys(BAR_MODES) as BarMode[]).map((m) => (
          <button key={m} type="button"
                  className={m === mode ? 'is-on' : ''}
                  aria-pressed={m === mode}
                  onClick={() => { setMode(m); setOffset(0); }}>
            {m === 'jam' ? 'Per jam' : 'Harian'}
          </button>
        ))}
      </div>
    </div>

    <div className="bar-window2">
      {/* Kiri = waktu lebih lama (data sebelumnya ada di kiri), kanan = lebih baru. */}
      <button className="bw-nav" type="button" onClick={() => shift(1)}
              aria-label="Jendela sebelumnya">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div className="bw-mid">
        <strong>{windowLabel(mode, from, to)}</strong>
        <span>{offset === 0 ? 'Paling baru' : `${offset} ${mode === 'jam' ? 'jam' : 'hari'} sebelumnya`}</span>
      </div>
      <button className="bw-nav" type="button" onClick={() => shift(-1)} disabled={offset === 0}
              aria-label="Jendela berikutnya">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </div>

    {error && <p className="form-error" role="alert">{error}</p>}

    <div className="bar-card2" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {specs.map((s, i) => (
        <MetricChart key={s.key} spec={s} points={slice} mode={mode} from={from}
                     loading={points === null} gid={`g${i}-${s.key}`} />
      ))}

      <div className="bar-legend2">
        <span><i className="lg is-normal" />Normal</span>
        <span><i className="lg is-warn" />Mendekati batas</span>
        <span><i className="lg is-bad" />Di luar batas</span>
        {hasRules && <em>Warna batang menunjukkan status</em>}
      </div>
    </div>
  </section>;
}
