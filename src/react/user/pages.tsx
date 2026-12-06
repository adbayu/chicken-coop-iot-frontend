import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, MUSIC_TRACKS, type ActivityItem, type Alert, type Dashboard, type Rules, type TelemetryPoint, type User } from '../../api.ts';
import { fmtClock, fmtNumber, fmtTick, gapFor, niceScale, segments, timeTicks, trendLevel, trendPoints, trendStats, TREND_RANGES, type TrendKey, type TrendLevel, type TrendPoint, type TrendRange } from '../../trend.ts';
import { alertDuration, describeAlert } from '../../alerts.ts';
import { describeActivity } from '../../activity.ts';
import { type ControlKey, type getDashboardModel } from '../../state.ts';
import { Empty, Icon, Lottie, SectionHeading, StatePill } from './ui.tsx';
import { useAutoVolume } from '../useAutoVolume.ts';
import { ShareMenu } from './Share.tsx';
import { coopStatusText } from '../../share-text.ts';
import { notifyPermission, requestNotifyPermission, type NotifyPermission } from '../../system-notify.ts';

type Model = ReturnType<typeof getDashboardModel>;
const on = (label: string) => label === 'Menyala';

function Environment({ model, caption }: { model: Model; caption: string }) {
  return <div className="environment-main">
    <div className="environment-temperature"><span className="environment-kicker"><Icon name="activity" /> Suhu kandang</span><div className="environment-reading"><strong>{model.temperatureC}</strong><small>°C</small></div><p>{caption}</p></div>
    <div className="environment-divider" aria-hidden="true" />
    <div className="environment-humidity"><span className="environment-humidity-icon"><Icon name="water" /></span><div><small>Kelembapan</small><strong>{model.humidityPercent}%</strong><small>Udara kandang</small></div></div>
  </div>;
}

function Status({ icon, title, label, active = on(label) }: { icon: string; title: string; label: string; active?: boolean }) {
  return <div className="environment-status"><span className="module-icon"><Icon name={icon} /></span><div><small>{title}</small><StatePill label={label} active={active} /></div></div>;
}

function AlertCards({ alerts }: { alerts: Alert[] }) {
  const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return <ol className="alert-cards">{alerts.map((a) => {
    const d = describeAlert(a);
    return <li key={a.id} className={`alert-card${a.resolvedAt ? ' is-resolved' : ''}`}>
      <span className="alert-card-icon"><Icon name={a.kind === 'offline' ? 'wifi' : a.kind.startsWith('temp') ? 'thermometer' : 'droplet'} /></span>
      <div><p><strong>{d.title}</strong> {d.text}</p><small>{a.resolvedAt ? 'Selesai' : 'Berlangsung'} · mulai {when(a.startedAt)} · {alertDuration(a)}</small></div>
    </li>;
  })}</ol>;
}

export function Home({ model, notify, alerts }: { model: Model; notify: (text: string) => void; alerts: Alert[] }) {
  return <div className="page-stack home-dashboard">
    {alerts.length > 0 && <section className="surface-card alert-banner" role="alert"><AlertCards alerts={alerts} /><Link className="secondary-button" to="/app/notifications">Lihat notifikasi</Link></section>}
    <section className="coop-hero">
      <div className="coop-hero-art"><img className="coop-hero-photo" src="/src/assets/commons/red-hens-coop.jpg" alt="Ayam Rhode Island Red berkumpul di dalam kandang" width="1400" height="1246" fetchPriority="high" /></div>
      <div className="coop-hero-copy"><p className="eyebrow">Selamat datang, {model.displayName}</p><h2>Kondisi kandang hari ini</h2><p>{model.coopName} · suhu, kelembapan, dan perangkat.</p><div className="coop-hero-actions"><div className="coop-connection-status"><StatePill label={model.connectionLabel} active={model.online} /></div><Link className="primary-button coop-hero-link" to="/app/monitor">Monitoring <Icon name="arrow" /></Link><ShareMenu className="coop-hero-share" title="Bagikan kondisi kandang" getText={() => coopStatusText(model)} notify={notify} /></div></div>
      <div className="coop-flock-count"><span>Jumlah ayam</span><strong>{model.flockCount}</strong><small>ekor</small></div>
    </section>
    <section className="environment-masthead" aria-label="Ringkasan lingkungan kandang">
      <Environment model={model} caption="Suhu udara" />
      <div className="environment-statuses"><Status icon="water" title="Pompa air" label={model.pumpLabel} /><Status icon="light" title="Lampu" label={model.lightingLabel} /></div>
    </section>
    <section className="quick-access-section"><SectionHeading title="Akses kandang" detail="Pilih menu yang ingin dibuka." />
      <div className="quick-menu-grid">
        <Link className="quick-menu-tile" to="/app/monitor"><span className="quick-menu-icon"><Icon name="activity" /></span><span className="quick-menu-copy"><strong>Monitoring</strong><small>Suhu dan kelembapan</small></span></Link>
        <Link className="quick-menu-tile" to="/app/controls"><span className="quick-menu-icon"><Icon name="sliders" /></span><span className="quick-menu-copy"><strong>Kontrol</strong><small>Pompa, lampu, dan musik</small></span></Link>
        <Link className="quick-menu-tile quick-menu-camera" to="/app/eggs"><img className="quick-menu-photo" src="/src/assets/commons/red-hens-coop.jpg" alt="" aria-hidden="true" /><span className="quick-menu-copy"><strong>Catatan telur</strong><small>Telur harian dan jumlah ayam</small></span></Link>
        <Link className="quick-menu-tile" to="/app/notifications"><span className="quick-menu-icon"><Icon name="bell" /></span><span className="quick-menu-copy"><strong>Notifikasi</strong><small>Aktivitas anggota kandang</small></span></Link>
      </div>
    </section>
  </div>;
}

interface TrendSpec {
  title: string; unit: string; color: string; minSpan: number; clamp?: [number, number];
  low: number | null; high: number | null; words: { high: string; low: string };
}

function Trend({ spec, points, from, to, range, now }: { spec: TrendSpec; points: TrendPoint[]; from: number; to: number; range: TrendRange; now: number | null }) {
  const { title, unit, color, low, high } = spec;
  const stats = trendStats(points);
  const label = TREND_RANGES[range].label;
  const limitText = low != null && high != null ? `${fmtTick(low)}–${fmtTick(high)} ${unit}`
    : high != null ? `maksimal ${fmtTick(high)} ${unit}` : low != null ? `minimal ${fmtTick(low)} ${unit}` : '';
  const head = (level: TrendLevel) => <div className="trend-card-head"><h3>{title}</h3>
    {level !== 'unknown' && (low != null || high != null) && <span className={`trend-level is-${level}`}>{level === 'high' ? spec.words.high : level === 'low' ? spec.words.low : 'Dalam batas aman'}</span>}</div>;
  if (!stats) {
    return <article className="trend-card">{head('unknown')}<p className="trend-empty">Belum ada pembacaan dalam {label} terakhir. Pastikan perangkat online.</p></article>;
  }

  // angka besar = pembacaan langsung (sama dengan ringkasan di atas); grafik = rata-rata per slot
  const current = now ?? stats.last;
  const delta = Math.round((current - points[0].v) * 10) / 10;
  const level = trendLevel(current, low, high);
  const scale = niceScale(points.map((p) => p.v), spec.minSpan, [low, high], spec.clamp);
  const W = 560, H = 220, L = 46, R = 14, T = 14, B = 34;
  const x = (t: number) => L + ((t - from) / (to - from)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - scale.lo) / (scale.hi - scale.lo)) * (H - T - B);
  const inView = (v: number | null): v is number => v != null && v >= scale.lo && v <= scale.hi;
  const segs = segments(points, gapFor(range));
  const bandTop = y(Math.min(high ?? scale.hi, scale.hi)), bandBottom = y(Math.max(low ?? scale.lo, scale.lo));
  const lateStart = stats.since - from > gapFor(range);
  const change = Math.abs(delta) < 0.1 ? 'stabil' : `${delta > 0 ? 'naik' : 'turun'} ${fmtNumber(Math.abs(delta))} ${unit}`;
  const summary = `${title} sekarang ${fmtNumber(current)} ${unit}, ${change} dalam ${label} terakhir. Terendah ${fmtNumber(stats.min)}, rata-rata ${fmtNumber(stats.avg)}, tertinggi ${fmtNumber(stats.max)} ${unit}.`;

  return <article className={`trend-card is-${level}`}>
    {head(level)}
    <div className="trend-now"><strong>{fmtNumber(current)}</strong><span>{unit}</span><small>{change} {lateStart ? `sejak ${fmtClock(stats.since)}` : `dalam ${label} terakhir`}</small></div>
    <dl className="trend-stats">
      <div><dt>Terendah</dt><dd>{fmtNumber(stats.min)}</dd></div>
      <div><dt>Rata-rata</dt><dd>{fmtNumber(stats.avg)}</dd></div>
      <div><dt>Tertinggi</dt><dd>{fmtNumber(stats.max)}</dd></div>
    </dl>
    <svg className="trend-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
      {(low != null || high != null) && bandBottom > bandTop && <rect x={L} y={bandTop} width={W - L - R} height={bandBottom - bandTop} className="trend-band" />}
      {scale.ticks.map((v) => <g key={v}><line x1={L} y1={y(v)} x2={W - R} y2={y(v)} className="chart-gridline" /><text x={L - 8} y={y(v) + 5} className="trend-tick" textAnchor="end">{fmtTick(v)}</text></g>)}
      {[low, high].filter(inView).map((v) => <g key={`lim-${v}`}><line x1={L} y1={y(v)} x2={W - R} y2={y(v)} className="trend-limit" /><text x={L + 6} y={y(v) - 6} className="trend-limit-text">batas {fmtTick(v)}</text></g>)}
      {timeTicks(from, to, TREND_RANGES[range].tickMs).map((t) => <text key={t} x={x(t)} y={H - 8} className="trend-tick" textAnchor="middle">{fmtClock(t)}</text>)}
      {segs.map((seg, i) => seg.length > 1
        ? <polyline key={i} points={seg.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        : <circle key={i} cx={x(seg[0].t)} cy={y(seg[0].v)} r="3" fill={color} />)}
      {points.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="9" fill="transparent"><title>{`${fmtClock(p.t)}: ${fmtNumber(p.v)} ${unit}`}</title></circle>)}
      <circle cx={x(points.at(-1)!.t)} cy={y(stats.last)} r="6" fill="var(--surface)" stroke={color} strokeWidth="3" />
    </svg>
    <p className="trend-foot">
      {limitText ? <>Batas aman: <strong>{limitText}</strong>. </> : 'Belum ada batas aman; admin bisa mengaturnya di menu Aturan. '}
      {lateStart && `Data baru ada sejak ${fmtClock(stats.since)}. `}
      {segs.length > 1 && 'Garis terputus berarti perangkat sempat tidak mengirim data.'}
    </p>
  </article>;
}

export function Monitor({ model, live, coopId, onError }: { model: Model; live: TelemetryPoint | null; coopId: string; onError: (error: unknown) => string }) {
  const [range, setRange] = useState<TrendRange>('30m');
  const [data, setData] = useState<{ points: TelemetryPoint[]; from: number; to: number; range: TrendRange } | null>(null);
  const [rules, setRules] = useState<Rules | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.rules(coopId).then(({ rules: r }) => { if (alive) setRules(r); }, () => {});
    return () => { alive = false; };
  }, [coopId]);

  useEffect(() => {
    let alive = true;
    const spec = TREND_RANGES[range];
    const load = () => {
      const to = Date.now(), from = to - spec.ms;
      api.telemetry(coopId, new Date(from), 2000, new Date(to), spec.bucketS).then(
        (r) => { if (alive) { setData({ points: r.points, from, to, range }); setError(''); } },
        (cause) => { if (alive) setError(onError(cause)); },
      );
    };
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, range === '30m' ? 15_000 : 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [coopId, range, onError]);

  const specs: [TrendSpec, TrendKey][] = [
    [{ title: 'Suhu udara', unit: '°C', color: 'var(--ds-data-temp)', minSpan: 2, low: rules?.tempMin ?? null, high: rules?.tempMax ?? null, words: { high: 'Terlalu panas', low: 'Terlalu dingin' } }, 'temperatureC'],
    [{ title: 'Kelembapan udara', unit: '%', color: 'var(--ds-data-humidity)', minSpan: 10, clamp: [0, 100], low: rules?.humMin ?? null, high: rules?.humMax ?? null, words: { high: 'Terlalu lembap', low: 'Terlalu kering' } }, 'humidityPercent'],
  ];

  return <div className="page-stack monitor-dashboard">
    <section className="environment-masthead monitor-environment" aria-label="Ringkasan sensor kandang">
      <Environment model={model} caption={model.coopName} />
      <div className="environment-statuses"><Status icon="activity" title="Koneksi" label={model.connectionLabel} active={model.online} /><Status icon="water" title="Pompa air" label={model.pumpLabel} /></div>
    </section>
    <section className="monitor-trend-section">
      <div className="trend-section-head">
        <SectionHeading title="Tren lingkungan kandang" detail={`Rata-rata per ${TREND_RANGES[range].bucketS >= 600 ? `${TREND_RANGES[range].bucketS / 60} menit` : 'menit'}, ${TREND_RANGES[range].label} terakhir.`} />
        <div className="trend-range" role="group" aria-label="Rentang waktu">
          {(Object.keys(TREND_RANGES) as TrendRange[]).map((r) => <button key={r} type="button" className={r === range ? 'is-active' : ''} aria-pressed={r === range} onClick={() => setRange(r)}>{TREND_RANGES[r].label}</button>)}
        </div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="trend-grid">
        {data ? specs.map(([spec, key]) => <Trend key={key} spec={spec} points={trendPoints(data.points, key)} from={data.from} to={data.to} range={data.range} now={live?.[key] ?? null} />)
          : specs.map(([spec]) => <article key={spec.title} className="trend-card"><div className="trend-card-head"><h3>{spec.title}</h3></div><p className="trend-empty">Memuat data…</p></article>)}
      </div>
    </section>
    <section className="surface-card monitor-summary"><SectionHeading title="Perangkat kandang" detail="Status terakhir yang dilaporkan perangkat." />
      <div className="device-status-list monitor-device-list">
        <div className="device-status-row"><span className="module-icon"><Icon name="light" /></span><div><strong>Lampu kandang</strong><small>Relay lampu</small></div><StatePill label={model.lightingLabel} active={on(model.lightingLabel)} /></div>
        <div className="device-status-row"><span className="module-icon"><Icon name="music" /></span><div><strong>Musik kandang</strong><small>Volume {model.musicVolume === null ? '—' : `${model.musicVolume}%`}</small></div><StatePill label={model.musicLabel} active={on(model.musicLabel)} /></div>
      </div>
    </section>
  </div>;
}

export type RunCommand = (key: ControlKey, body: { on: boolean; volume?: number; track?: number }) => void;

/** Slider volume: nilai dikirim otomatis setelah berhenti digeser. */
function VolumeSlider({ music, busy, disabled, run }: { music: Dashboard['actuators']['music']; busy: boolean; disabled: boolean; run: RunCommand }) {
  const volume = useAutoVolume(music.volume, busy, (next) => run('music', { on: music.on, volume: next }));
  return <div className="volume-form"><label htmlFor="music-volume">Volume</label>
    <div className="volume-row volume-slider"><input id="music-volume" type="range" min={0} max={100} step={1} disabled={disabled} value={volume.value} onChange={(e) => volume.change(Number(e.target.value))} aria-valuetext={`${volume.value}%`} /><output htmlFor="music-volume">{volume.value}%</output></div>
  </div>;
}

export function Controls({ model, actuators, pending, run }: {
  model: Model; actuators: Dashboard['actuators']; pending: ReadonlySet<ControlKey>; run: RunCommand; notify: (text: string) => void;
}) {
  const { waterPump, lighting, music } = actuators;
  // perangkat offline: perintah tidak akan sampai, jadi kontrol dikunci sampai tersambung lagi
  const offline = !model.online;
  // arah tombol yang terakhir ditekan, supaya label loading tahu "menyalakan" atau "mematikan"
  const [intent, setIntent] = useState<Partial<Record<ControlKey, boolean>>>({});
  useEffect(() => {
    setIntent((current) => {
      const kept = Object.fromEntries(Object.entries(current).filter(([key]) => pending.has(key as ControlKey)));
      return Object.keys(kept).length === Object.keys(current).length ? current : kept;
    });
  }, [pending]);

  const button = (key: ControlKey, label: string, tone: string, active: boolean) => {
    // remote = perintah dari pengguna lain yang belum selesai
    const remote = actuators[key].busy && !pending.has(key);
    const busy = pending.has(key) || remote;
    const target = remote ? undefined : intent[key];
    const busyText = remote ? 'Diproses pengguna lain…' : target === undefined ? 'Mengirim…' : target ? 'Menyalakan…' : 'Mematikan…';
    return <button className={`action-button ${tone}${active ? ' is-active' : ''}${busy ? ' is-loading' : ''}${offline && !busy ? ' is-offline' : ''}`} type="button" aria-label={label} aria-pressed={active} aria-busy={busy} disabled={busy || offline}
      onClick={() => { setIntent((current) => ({ ...current, [key]: !active })); run(key, { on: !active }); }}>
      <span>{label}</span>
      <span className="button-state" aria-live="polite">{busy ? <><span className="spinner" aria-hidden="true" />{busyText}</> : active ? 'Matikan' : 'Nyalakan'}</span>
    </button>;
  };
  const stateLine = (title: string, label: string) =>
    <div className="control-state-line"><span>{title}</span><StatePill label={label} active={on(label)} /></div>;

  return <div className="page-stack">
    <figure className="controls-scene-strip"><img src="/src/assets/stitch/coop-controls.jpg" alt="Ilustrasi kandang ayam dengan tenggeran dan tempat pakan" /><figcaption className={model.online ? 'is-online' : 'is-offline'}><span className="state-dot" aria-hidden="true" />{model.coopName} · {model.connectionLabel}</figcaption></figure>
    {!model.online && <div className="offline-banner" role="status"><Icon name="info" /><span><strong>{model.connectionLabel}.</strong> Kontrol dinonaktifkan sampai perangkat tersambung lagi.</span></div>}
    <div className="control-grid">
      <article className="surface-card control-card" data-on={!offline && waterPump.on}><div className="control-card-head"><span className="control-icon water-icon"><Lottie name="droplet" active={!offline && waterPump.on} fallback="water" /></span><span className="control-kicker">Air minum</span></div><h2>Pompa air</h2><p className="control-description">Nyalakan atau matikan pompa air.</p>
        {stateLine('Status pompa', model.pumpLabel)}
        {button('waterPump', 'Pompa air', 'action-water', waterPump.on)}
      </article>
      <article className="surface-card control-card" data-on={!offline && lighting.on}><div className="control-card-head"><span className="control-icon light-icon"><Lottie name="bulb" active={!offline && lighting.on} fallback="light" /></span><span className="control-kicker">Pencahayaan</span></div><h2>Lampu kandang</h2><p className="control-description">Nyalakan atau matikan lampu kandang.</p>
        {stateLine('Status lampu', model.lightingLabel)}
        {button('lighting', 'Lampu kandang', 'action-neutral', lighting.on)}
      </article>
      <article className="surface-card control-card music-control-card" data-on={!offline && music.on}><div className="control-card-head"><span className="control-icon music-icon"><Lottie name="music" active={!offline && music.on} fallback="music" /></span><span className="control-kicker">Audio</span></div><h2>Musik kandang</h2><p className="control-description">Atur pemutar dan volume musik.</p>
        {stateLine('Status musik', model.musicLabel)}
        {button('music', 'Musik kandang', 'action-neutral', music.on)}
        <div className="volume-form"><label htmlFor="music-track">Lagu</label><div className="volume-row"><select id="music-track" value={music.track ?? 1} disabled={offline || pending.has('music') || music.busy} onChange={(e) => run('music', { on: music.on, track: Number(e.target.value) })}>{MUSIC_TRACKS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select></div></div>
        <VolumeSlider music={music} busy={pending.has('music') || music.busy} disabled={offline} run={run} />
      </article>
    </div>
  </div>;
}

export function Camera() {
  return <div className="page-stack"><section className="surface-card camera-view-card"><SectionHeading title="Kamera kandang" detail="Area kandang." /><Empty icon="camera" title="Kamera belum tersedia" detail="Belum ada kamera yang terhubung ke sistem." /></section></div>;
}

/** Log aktivitas kandang: siapa menyalakan/mematikan alat, mencatat telur, atau mengubah jumlah ayam. */
export function Notifications({ activity, alerts, meId, coopName }: { activity: ActivityItem[] | null; alerts: Alert[]; meId: string; coopName: string }) {
  const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return <div className="page-stack">
    <DeviceNotify />
    <section className="surface-card notifications-card"><SectionHeading title="Peringatan kandang" detail="Suhu, kelembapan, dan perangkat offline. Batasnya diatur admin." />
      {alerts.length ? <AlertCards alerts={alerts} /> : <Empty icon="bell" title="Semua aman" detail="Belum ada peringatan untuk kandang ini." />}
    </section>
    <section className="surface-card notifications-card"><SectionHeading title="Aktivitas kandang" detail={`Semua yang dilakukan anggota ${coopName || 'kandang'}, terbaru di atas.`} />
    {!activity ? <Empty icon="info" title="Memuat aktivitas" detail="Mengambil log kandang…" />
      : !activity.length ? <Empty icon="bell" title="Belum ada aktivitas" detail="Aktivitas menyalakan atau mematikan alat dan catatan telur akan muncul di sini." />
        : <ol className="activity-list">{activity.map((item) => {
          const view = describeActivity(item, meId);
          return <li key={item.id} className={`activity-item${item.actor.id === meId ? ' is-mine' : ''}`} data-on={view.on}>
            <span className="activity-icon"><Icon name={view.icon} /></span>
            <div className="activity-copy"><p>{view.text}</p><small><time dateTime={item.at}>{when(item.at)}</time>{view.label && <span className={`activity-result is-${view.tone}`}>{view.label}</span>}</small></div>
          </li>;
        })}</ol>}
  </section></div>;
}

/** Ajak pengguna menyalakan notifikasi sistem. Hilang sendiri setelah diizinkan. */
function DeviceNotify() {
  const [permission, setPermission] = useState<NotifyPermission>(notifyPermission);
  if (permission === 'granted' || permission === 'unsupported') return null;
  const denied = permission === 'denied';
  return <section className="surface-card notify-optin" aria-live="polite">
    <span className="notify-optin-icon"><Icon name="bell" /></span>
    <div><h2>{denied ? 'Notifikasi perangkat diblokir' : 'Dapat kabar walau aplikasi tidak dibuka'}</h2>
      <p>{denied ? 'Izinkan notifikasi untuk situs ini di pengaturan browser, lalu muat ulang halaman.' : 'Peringatan suhu, kelembapan, perangkat offline, dan aktivitas anggota akan muncul di layar HP atau komputer selama aplikasi masih terbuka di latar belakang.'}</p></div>
    {!denied && <button className="primary-button" type="button" onClick={() => void requestNotifyPermission().then(setPermission)}>Aktifkan</button>}
  </section>;
}

export function Profile({ user, onSaved, onLogout }: { user: User; onSaved: (user: User) => void; onLogout: () => void }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('Memproses…');
    try {
      const result = await api.updateMe({ name: String(data.get('name')).trim(), phone: String(data.get('phone')).trim() });
      setMessage('');
      onSaved(result.user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
    setBusy(false);
  };
  return <div className="page-stack">
    <section className="profile-summary surface-card"><span className="profile-avatar" aria-hidden="true">{(user.name || 'P').slice(0, 1).toUpperCase()}</span><div><p className="eyebrow">Akun pengguna</p><h2>{user.name}</h2><p>{user.email}</p></div><span className="role-pill">{user.role === 'admin' ? 'Admin' : 'Pengguna'}</span></section>
    <section className="surface-card profile-form-card"><SectionHeading title="Informasi profil" detail="Perbarui data akun pengguna." />
      <form id="profile-form" className="profile-form" onSubmit={submit}>
        <div className="form-field"><label htmlFor="profile-name">Nama</label><input id="profile-name" name="name" type="text" maxLength={80} defaultValue={user.name} required /></div>
        <div className="form-field"><label htmlFor="profile-email">Email</label><input id="profile-email" name="email" type="email" value={user.email} readOnly /></div>
        <div className="form-field"><label htmlFor="profile-phone">Nomor telepon</label><input id="profile-phone" name="phone" type="tel" maxLength={30} defaultValue={user.phone} /></div>
        <p className="form-message" role="status" aria-live="polite">{message}</p>
        <div className="form-actions"><button className="primary-button" type="submit" disabled={busy}>Simpan profil</button><button className="secondary-button" type="button" onClick={onLogout}>Keluar akun</button></div>
      </form>
    </section>
  </div>;
}
