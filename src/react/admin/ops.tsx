/** Halaman admin yang memuat datanya sendiri: log, produksi, peringatan, aturan, riwayat sensor. */
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, type AdminLogItem, type Alert, type DeviceLog, type EggLog, type FlockEvent, type LightWindow, type Rules } from '../../api.ts';
import { CATEGORY_LABELS, LOG_HEAD, actorName, dayBounds, logAction, logRow, logStatus } from '../../admin/logs.ts';
import { TrendBars } from './BarTrend.tsx';
import { alertDuration, describeAlert } from '../../alerts.ts';
import { buildEggReport, dateLabel, feedConversion, feedPerBird, layingRate, localDate, localMonth, monthLabel, monthRange, percent, summarize } from '../../egg-report.ts';
import { downloadCsv, downloadTablePdf, slug } from '../../export.ts';
import type { AdminData } from './AdminApp.tsx';
import { Card, CardHead, Empty, ErrorBox, Icon } from './ui.tsx';

interface Common { data: AdminData; notify: (text: string) => void; handleError: (error: unknown) => string }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const num = (n: number | null, digits = 0) => (n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: digits }));
const coopName = (data: AdminData, id: string) => data.coops.find((c) => c.id === id)?.name ?? 'Kandang terhapus';
const daysAgo = (n: number) => localDate(new Date(Date.now() - n * 86_400_000));
/** "Sab, 5 Des" untuk sel tabel (tahun sudah terlihat di judul bulan). */
const shortDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

function Filter({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field field-filter"><span className="label">{label}</span>{children}</label>;
}

function CoopSelect({ data, value, onChange, all = true }: { data: AdminData; value: string; onChange: (id: string) => void; all?: boolean }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)}>
    {all && <option value="">Semua kandang</option>}
    {data.coops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
  </select>;
}

function Busy({ busy, children, onClick, tone = '' }: { busy: boolean; children: ReactNode; onClick: () => void; tone?: string }) {
  return <button className={`btn btn--sm ${tone}`} type="button" disabled={busy} aria-busy={busy || undefined} onClick={onClick}>{children}</button>;
}

/* ------------------------------------------------------------------ log */

export function LogsPage({ data, notify, handleError }: Common) {
  const [filter, setFilter] = useState({ from: daysAgo(6), to: localDate(), coopId: '', actorId: '', category: '' });
  const [items, setItems] = useState<AdminLogItem[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  const query = useCallback(() => ({ ...dayBounds(filter.from, filter.to), coopId: filter.coopId, actorId: filter.actorId, category: filter.category }), [filter]);

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    try {
      const page = await api.admin.logs({ ...query(), before, limit: 100 });
      setItems((current) => (before ? [...current, ...page.items] : page.items));
      setNext(page.nextBefore);
      setError('');
    } catch (cause) {
      setError(handleError(cause));
    }
    setLoading(false);
  }, [query, handleError]);

  useEffect(() => { void load(); }, [load]);

  const exportAs = async (kind: 'csv' | 'pdf') => {
    setExporting(kind);
    try {
      // ambil semua halaman sesuai filter (maks. 5.000 baris)
      const all: AdminLogItem[] = [];
      let before: number | undefined;
      for (let i = 0; i < 5; i += 1) {
        const page = await api.admin.logs({ ...query(), before, limit: 1000 });
        all.push(...page.items);
        if (!page.nextBefore) break;
        before = page.nextBefore;
      }
      const name = `log-smart-poultry-${filter.from || 'awal'}-sd-${filter.to || 'sekarang'}`;
      const rows = all.map(logRow);
      if (kind === 'csv') downloadCsv(`${name}.csv`, LOG_HEAD, rows);
      else await downloadTablePdf(`${name}.pdf`, 'Log aktivitas Smart Poultry', describeFilter(data, filter), LOG_HEAD, rows);
      notify(`${all.length.toLocaleString('id-ID')} baris diekspor.`);
    } catch (cause) {
      notify(handleError(cause));
    }
    setExporting('');
  };

  const set = (key: keyof typeof filter) => (value: string) => setFilter((f) => ({ ...f, [key]: value }));

  return <Card>
    <CardHead title="Riwayat perubahan & kontrol" detail="Siapa melakukan apa, di kandang mana. Perintah alat menyertakan hasil dari perangkat."
      extra={<div className="cell-actions"><Busy busy={exporting === 'csv'} onClick={() => void exportAs('csv')}><Icon name="download" />CSV</Busy><Busy busy={exporting === 'pdf'} onClick={() => void exportAs('pdf')}><Icon name="download" />PDF</Busy></div>} />
    <div className="filter-bar">
      <Filter label="Dari"><input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => set('from')(e.target.value)} /></Filter>
      <Filter label="Sampai"><input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => set('to')(e.target.value)} /></Filter>
      <Filter label="Kandang"><CoopSelect data={data} value={filter.coopId} onChange={set('coopId')} /></Filter>
      <Filter label="Pelaku"><select value={filter.actorId} onChange={(e) => set('actorId')(e.target.value)}>
        <option value="">Semua</option><option value="system">Jadwal otomatis</option>
        {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select></Filter>
      <Filter label="Jenis"><select value={filter.category} onChange={(e) => set('category')(e.target.value)}>
        <option value="">Semua</option>{Object.entries(CATEGORY_LABELS).filter(([k]) => k !== 'lainnya').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select></Filter>
    </div>
    <ErrorBox text={error} />
    {items.length
      ? <div className="timeline">{items.map((item) => {
        const status = logStatus(item);
        const bad = item.detail.status === 'failed' || item.detail.status === 'expired';
        return <div className="tl-row" key={item.id}><span className="tl-node" /><div className="tl-copy">
          <strong>{actorName(item)} {logAction(item)}</strong>
          <small>{[item.coop?.name, CATEGORY_LABELS[item.category]].filter(Boolean).join(' · ')}{status && <> · <span className={bad ? 'text-bad' : ''}>{status}</span></>}</small>
        </div><time dateTime={item.at}>{when(item.at)}</time></div>;
      })}</div>
      : !loading && <Empty title="Tidak ada aktivitas" detail="Coba ubah rentang tanggal atau filter." icon="logs" />}
    {loading && <p className="hint load-hint">Memuat…</p>}
    {next && !loading && <div className="load-more"><button className="btn" type="button" onClick={() => void load(next)}>Muat lebih banyak</button></div>}
  </Card>;
}

function describeFilter(data: AdminData, f: { from: string; to: string; coopId: string; actorId: string; category: string }) {
  const parts = [`${f.from ? dateLabel(f.from) : 'awal'} – ${f.to ? dateLabel(f.to) : 'sekarang'}`];
  parts.push(f.coopId ? coopName(data, f.coopId) : 'semua kandang');
  if (f.actorId) parts.push(f.actorId === 'system' ? 'Jadwal otomatis' : data.users.find((u) => u.id === f.actorId)?.name ?? '');
  if (f.category) parts.push(CATEGORY_LABELS[f.category as keyof typeof CATEGORY_LABELS]);
  return parts.join(' · ');
}

/* --------------------------------------------------------- log perangkat */

const uptime = (s: number | null) => {
  if (s == null) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} jam ${m} mnt` : m ? `${m} mnt` : `${s} dtk`;
};

/** Log yang dikirim ESP32: saat menyala lagi (dengan jejak sebelum restart) dan berkala. */
export function DeviceLogsPage({ data, handleError }: Common) {
  const esp = data.devices.filter((d) => d.type === 'esp');
  const [deviceId, setDeviceId] = useState('');
  const [items, setItems] = useState<DeviceLog[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    try {
      const page = await api.admin.deviceLogs({ deviceId, before, limit: 30 });
      setItems((current) => (before ? [...current, ...page.items] : page.items));
      setNext(page.nextBefore);
      setError('');
    } catch (cause) {
      setError(handleError(cause));
    }
    setLoading(false);
  }, [deviceId, handleError]);

  useEffect(() => { void load(); }, [load]);

  return <Card>
    <CardHead title="Log dari ESP32" detail="Dikirim saat perangkat menyala lagi (berisi jejak sebelum restart) dan tiap 10 menit (baris baru saja). Butuh firmware 1.1.6."
      extra={<button className="btn btn--sm" type="button" disabled={loading} onClick={() => void load()}>Muat ulang</button>} />
    <div className="filter-bar">
      <Filter label="Perangkat"><select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
        <option value="">Semua perangkat</option>
        {esp.map((d) => <option key={d.id} value={d.id}>{d.name} · {coopName(data, d.coopId)}</option>)}
      </select></Filter>
    </div>
    <ErrorBox text={error} />
    {items.length
      ? <div className="device-logs">{items.map((item, i) => <details className="device-log" key={item.id} open={i === 0}>
        <summary>
          <span className="device-log-head">
            <strong>{item.kind === 'boot' ? `Menyala lagi: ${item.resetReason ?? 'alasan tidak diketahui'}` : 'Log berkala'}</strong>
            <small>{[item.deviceName, item.firmware && `fw ${item.firmware}`, `nyala ${uptime(item.uptimeS)}`].filter(Boolean).join(' · ')}</small>
          </span>
          <time dateTime={item.receivedAt}>{when(item.receivedAt)}</time>
        </summary>
        {item.kind === 'boot' && <>
          <h4>Sebelum restart</h4>
          <pre>{item.previousLog?.trim() || '(kosong: listrik sempat padam total atau baru di-flash)'}</pre>
          <h4>Sejak menyala</h4>
        </>}
        <pre>{item.log.trim() || '(kosong)'}</pre>
      </details>)}</div>
      : !loading && <Empty title="Belum ada log perangkat" detail="Log muncul setelah ESP32 memakai firmware 1.1.6 dan tersambung ke server." icon="logs" />}
    {loading && <p className="hint load-hint">Memuat…</p>}
    {next && !loading && <div className="load-more"><button className="btn" type="button" onClick={() => void load(next)}>Muat lebih banyak</button></div>}
  </Card>;
}

/* ------------------------------------------------------------- produksi */

const KIND_LABEL: Record<FlockEvent['kind'], string> = { mati: 'Mati', afkir: 'Afkir', tambah: 'Tambah' };

export function ProductionPage({ data, notify, handleError }: Common) {
  const [month, setMonth] = useState(localMonth());
  const [coopId, setCoopId] = useState('');
  const [logs, setLogs] = useState<(EggLog & { coopId: string })[]>([]);
  const [events, setEvents] = useState<(FlockEvent & { coopId: string })[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let alive = true;
    const { from, to } = monthRange(month);
    api.admin.eggs(from, to, coopId || undefined).then((res) => {
      if (!alive) return;
      setLogs(res.logs); setEvents(res.flockEvents); setError('');
    }, (cause) => { if (alive) setError(handleError(cause)); });
    return () => { alive = false; };
  }, [month, coopId, handleError]);

  const s = summarize(logs);
  const loss = (kind: FlockEvent['kind']) => events.filter((e) => e.kind === kind).reduce((sum, e) => sum + e.count, 0);
  const place = coopId ? coopName(data, coopId) : 'Semua kandang';
  const head = ['Tanggal', 'Kandang', 'Telur', 'Ayam', 'Produksi', 'Pakan (kg)', 'g/ekor', 'Berat telur (kg)', 'FCR', 'Catatan', 'Dicatat oleh'];
  const row = (l: EggLog & { coopId: string }, short = false) => [short ? shortDate(l.date) : dateLabel(l.date), coopName(data, l.coopId), num(l.eggCount), num(l.flockCount), percent(layingRate(l)),
    num(l.feedKg, 2), num(feedPerBird(l)), num(l.eggKg, 2), num(feedConversion(l.feedKg, l.eggKg), 2), l.note || '—', l.updatedBy ?? '—'];

  const exportAs = async (kind: 'csv' | 'pdf') => {
    setBusy(kind);
    try {
      const name = `produksi-${slug(place)}-${month}`;
      if (kind === 'csv') {
        downloadCsv(`${name}.csv`, head, logs.map((l) => [l.date, coopName(data, l.coopId), l.eggCount, l.flockCount, layingRate(l)?.toFixed(1) ?? null,
          l.feedKg, feedPerBird(l)?.toFixed(0) ?? null, l.eggKg, feedConversion(l.feedKg, l.eggKg)?.toFixed(2) ?? null, l.note, l.updatedBy]));
      } else if (coopId) {
        (await buildEggReport(place, month, logs)).save();
      } else {
        await downloadTablePdf(`${name}.pdf`, 'Laporan produksi telur', `${place} · ${monthLabel(month)} · total ${num(s.total)} butir`, head, [...logs].reverse().map((l) => row(l)));
      }
    } catch (cause) {
      notify(handleError(cause));
    }
    setBusy('');
  };

  return <div className="stack">
    <div className="filter-bar">
      <Filter label="Bulan"><input type="month" value={month} max={localMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Filter>
      <Filter label="Kandang"><CoopSelect data={data} value={coopId} onChange={setCoopId} /></Filter>
    </div>
    <ErrorBox text={error} />
    <div className="kpi-grid">
      <Stat label="Total telur" value={num(s.total)} note={`${s.days} catatan · ${num(s.average, 1)} butir/hari`} />
      <Stat label="Produksi rata-rata" value={percent(s.rate)} note="Telur ÷ jumlah ayam" />
      <Stat label="Pakan" value={s.feedKg == null ? '—' : `${num(s.feedKg, 1)} kg`} note={s.feedPerBird == null ? 'Belum dicatat' : `${num(s.feedPerBird)} g/ekor/hari`} />
      <Stat label="FCR" value={num(s.fcr, 2)} note={s.fcr == null ? 'Butuh pakan & berat telur' : 'kg pakan per kg telur'} />
    </div>
    <Card>
      <CardHead title={`Catatan harian · ${monthLabel(month)}`} detail={place}
        extra={<div className="cell-actions"><Busy busy={busy === 'csv'} onClick={() => void exportAs('csv')}><Icon name="download" />CSV</Busy><Busy busy={busy === 'pdf'} onClick={() => void exportAs('pdf')}><Icon name="download" />PDF</Busy></div>} />
      <CardTable head={head.slice(0, 7).concat(['Catatan', 'Dicatat oleh'])} empty="Belum ada catatan telur bulan ini"
        rows={logs.map((l) => ({ key: `${l.coopId}-${l.date}`, cells: row(l, true).filter((_, i) => i < 7 || i > 8) }))} />
    </Card>
    <Card>
      <CardHead title="Mutasi populasi" detail={`Mati ${num(loss('mati'))} · afkir ${num(loss('afkir'))} · tambah ${num(loss('tambah'))} ekor`} />
      <CardTable head={['Tanggal', 'Kandang', 'Jenis', 'Jumlah', 'Sisa ayam', 'Catatan', 'Dicatat oleh']} empty="Tidak ada ayam mati, afkir, atau tambahan bulan ini"
        rows={events.map((e) => ({ key: String(e.id), cells: [shortDate(e.date), coopName(data, e.coopId), <span className={`tag tag--${e.kind === 'tambah' ? 'user' : 'admin'}`}>{KIND_LABEL[e.kind]}</span>, `${num(e.count)} ekor`, num(e.flockAfter), e.note || '—', e.createdBy ?? '—'] }))} />
    </Card>
  </div>;
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return <article className="kpi"><span className="kpi-label">{label}</span><div className="kpi-value">{value}</div><div className="kpi-foot"><span className="kpi-note">{note}</span></div></article>;
}

/** Tabel yang berubah jadi kartu bertanda di layar sempit (lihat .tbl-cards di styles.css). */
export function CardTable({ head, rows, empty }: { head: string[]; rows: { key: string; cells: ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <Empty title={empty} detail="Data akan muncul di sini." />;
  return <div className="tbl-wrap"><table className="tbl tbl-cards"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((cell, i) => <td key={i} data-label={head[i]} className={head[i] === 'Aksi' ? 'is-right' : undefined}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

/* ----------------------------------------------------------- peringatan */

export function AlertList({ alerts, showCoop = true }: { alerts: Alert[]; showCoop?: boolean }) {
  return <div className="alert-list">{alerts.map((a) => {
    const d = describeAlert(a);
    const open = !a.resolvedAt;
    return <article className={`alert${open ? ' is-unread' : ''}`} key={a.id}>
      <span className={`alert-dot ${open ? 'is-kritis' : 'is-info'}`}><Icon name={d.icon} /></span>
      <div className="alert-body"><strong>{showCoop && a.coopName ? `${a.coopName}: ` : ''}{d.title}</strong><p>{d.text}</p>
        <div className="alert-meta"><span className={`chip chip--${open ? 'bad' : 'ok'}`}>{open ? 'Berlangsung' : 'Selesai'}</span>
          <span>Mulai {when(a.startedAt)} · {alertDuration(a)}</span></div></div>
    </article>;
  })}</div>;
}

export function AlertsPage({ handleError }: Common) {
  const [status, setStatus] = useState<'open' | 'all'>('all');
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api.admin.alerts(status, 200).then((r) => { if (alive) { setAlerts(r.alerts); setError(''); } }, (cause) => { if (alive) setError(handleError(cause)); });
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 15_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [status, handleError]);

  const openCount = alerts?.filter((a) => !a.resolvedAt).length ?? 0;
  return <Card>
    <CardHead title="Peringatan otomatis" detail={`${openCount} sedang berlangsung. Ambang diatur di menu Aturan.`}
      extra={<div className="segmented" role="group" aria-label="Filter peringatan">{([['all', 'Semua'], ['open', 'Berlangsung']] as const).map(([key, label]) =>
        <button key={key} type="button" className={status === key ? 'is-on' : ''} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</button>)}</div>} />
    <ErrorBox text={error} />
    {alerts && (alerts.length ? <AlertList alerts={alerts} /> : <Empty title={status === 'open' ? 'Semua aman' : 'Belum ada peringatan'} detail="Peringatan muncul saat suhu/kelembapan melewati batas atau perangkat berhenti lapor." icon="bell" />)}
  </Card>;
}

/* ---------------------------------------------------------------- aturan */

const optNum = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
const show = (v: number | null) => (v == null ? '' : String(v));

export function RulesPage({ data, coopId, pickCoop, notify, handleError }: Common & { coopId: string; pickCoop: (id: string) => void }) {
  const [rules, setRules] = useState<Rules | null>(null);
  const [meta, setMeta] = useState({ updatedAt: null as string | null, updatedBy: null as string | null, timeZone: '' });
  const [schedule, setSchedule] = useState<LightWindow[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!coopId) return;
    let alive = true;
    setRules(null);
    api.rules(coopId).then(({ rules: r, timeZone }) => {
      if (!alive) return;
      setRules(r); setSchedule(r.lightSchedule); setMeta({ updatedAt: r.updatedAt, updatedBy: r.updatedBy, timeZone }); setError('');
    }, (cause) => { if (alive) setError(handleError(cause)); });
    return () => { alive = false; };
  }, [coopId, handleError]);

  if (!data.coops.length) return <Card><Empty title="Belum ada kandang" detail="Tambahkan di menu Kandang." icon="coop" /></Card>;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const get = (name: string) => optNum(String(f.get(name) ?? ''));
    const body: Rules = { tempMin: get('tempMin'), tempMax: get('tempMax'), humMin: get('humMin'), humMax: get('humMax'), offlineMin: get('offlineMin'), lightSchedule: schedule };
    if (Object.values(body).some((v) => typeof v === 'number' && !Number.isFinite(v))) { setError('Isi angka yang valid.'); return; }
    setBusy(true);
    try {
      await api.saveRules(coopId, body);
      setRules(body); setError('');
      setMeta((m) => ({ ...m, updatedAt: new Date().toISOString(), updatedBy: 'Anda' }));
      notify('Aturan disimpan.');
    } catch (cause) {
      setError(handleError(cause));
    }
    setBusy(false);
  };

  const editWindow = (i: number, key: keyof LightWindow, value: string) => setSchedule((list) => list.map((w, j) => (j === i ? { ...w, [key]: value } : w)));

  return <div className="stack">
    <div className="filter-bar"><Filter label="Kandang"><CoopSelect data={data} value={coopId} onChange={pickCoop} all={false} /></Filter></div>
    {rules ? <form onSubmit={submit} key={coopId}>
      <div className="rule-grid">
        <Card>
          <div className="rule-head"><div><h3>Suhu kandang</h3><p>Peringatan muncul bila suhu keluar dari batas. Kosongkan untuk tidak memantau.</p></div></div>
          <div className="rule-fields">
            <label className="field"><span className="label">Minimum (°C)</span><input name="tempMin" inputMode="decimal" type="number" step="0.1" min={-20} max={60} defaultValue={show(rules.tempMin)} placeholder="tidak dipantau" /></label>
            <label className="field"><span className="label">Maksimum (°C)</span><input name="tempMax" inputMode="decimal" type="number" step="0.1" min={-20} max={60} defaultValue={show(rules.tempMax)} placeholder="tidak dipantau" /></label>
          </div>
        </Card>
        <Card>
          <div className="rule-head"><div><h3>Kelembapan</h3><p>Dalam persen RH. Kosongkan untuk tidak memantau.</p></div></div>
          <div className="rule-fields">
            <label className="field"><span className="label">Minimum (%)</span><input name="humMin" type="number" step="1" min={0} max={100} defaultValue={show(rules.humMin)} placeholder="tidak dipantau" /></label>
            <label className="field"><span className="label">Maksimum (%)</span><input name="humMax" type="number" step="1" min={0} max={100} defaultValue={show(rules.humMax)} placeholder="tidak dipantau" /></label>
          </div>
        </Card>
        <Card>
          <div className="rule-head"><div><h3>Perangkat offline</h3><p>Peringatan bila perangkat tidak lapor selama waktu ini (mati listrik, Wi-Fi putus).</p></div></div>
          <div className="rule-fields">
            <label className="field"><span className="label">Batas (menit)</span><input name="offlineMin" type="number" step="1" min={1} max={1440} defaultValue={show(rules.offlineMin)} placeholder="tidak dipantau" /></label>
          </div>
        </Card>
        <Card>
          <div className="rule-head"><div><h3>Jadwal lampu</h3><p>Lampu dinyalakan dan dimatikan otomatis setiap hari (zona {meta.timeZone || 'server'}). Kontrol manual tetap bisa dipakai di antaranya.</p></div></div>
          <div className="schedule-list">
            {schedule.map((w, i) => <div className="schedule-row" key={i}>
              <label className="field"><span className="label">Nyala</span><input type="time" required value={w.on} onChange={(e) => editWindow(i, 'on', e.target.value)} /></label>
              <label className="field"><span className="label">Mati</span><input type="time" required value={w.off} onChange={(e) => editWindow(i, 'off', e.target.value)} /></label>
              <button className="btn btn--sm btn--ghost" type="button" aria-label={`Hapus jadwal ${i + 1}`} onClick={() => setSchedule((list) => list.filter((_, j) => j !== i))}><Icon name="trash" /></button>
            </div>)}
            {!schedule.length && <p className="hint">Belum ada jadwal.</p>}
            {schedule.length < 4 && <button className="btn btn--sm" type="button" onClick={() => setSchedule((list) => [...list, { on: '05:00', off: '07:00' }])}><Icon name="plus" />Tambah jadwal</button>}
          </div>
        </Card>
      </div>
      <ErrorBox text={error} />
      <div className="rules-save">
        <p className="hint">{meta.updatedAt ? `Terakhir diubah ${when(meta.updatedAt)}${meta.updatedBy ? ` oleh ${meta.updatedBy}` : ''}.` : 'Belum pernah diubah: memakai bawaan (suhu maks. 32°C, offline 5 menit).'}</p>
        <button className="btn btn--primary" type="submit" disabled={busy}>Simpan aturan</button>
      </div>
    </form> : <><ErrorBox text={error} />{!error && <p className="hint">Memuat…</p>}</>}
  </div>;
}

/* -------------------------------------------------------- riwayat sensor */

const RANGES = [['1', '24 jam'], ['7', '7 hari'], ['30', '30 hari'], ['custom', 'Pilih tanggal']] as const;

export function HistoryPage({ data, coopId, pickCoop, notify, handleError }: Common & { coopId: string; pickCoop: (id: string) => void }) {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>('1');
  const [custom, setCustom] = useState({ from: daysAgo(6), to: localDate() });
  const [rules, setRules] = useState<Rules | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!coopId) return;
    let alive = true;
    setRules(null);
    api.rules(coopId).then(({ rules: r }) => { if (alive) setRules(r); }, () => {});
    return () => { alive = false; };
  }, [coopId]);

  if (!data.coops.length) return <Card><Empty title="Belum ada kandang" detail="Tambahkan di menu Kandang." icon="coop" /></Card>;

  const exportCsv = async () => {
    const span = range === 'custom'
      ? { from: new Date(`${custom.from}T00:00:00`), to: new Date(`${custom.to}T23:59:59`) }
      : { from: new Date(Date.now() - Number(range) * 86_400_000), to: new Date() };
    const days = (span.to.getTime() - span.from.getTime()) / 86_400_000;
    // rentang panjang dirata-rata supaya file tetap ringan
    const bucket = days <= 1.01 ? undefined : days <= 7.01 ? 900 : 3600;
    setExporting(true);
    try {
      const { points } = await api.telemetry(coopId, span.from, 10_000, span.to, bucket);
      setError('');
      if (!points.length) { notify('Tidak ada data untuk diekspor.'); return; }
      downloadCsv(`sensor-${slug(coopName(data, coopId))}-${localDate(span.from)}-sd-${localDate(span.to)}.csv`, ['Waktu', 'Suhu (°C)', 'Kelembapan (%)'],
        points.map((p) => [new Date(p.recordedAt).toLocaleString('id-ID'), p.temperatureC, p.humidityPercent]));
    } catch (cause) {
      setError(handleError(cause));
    } finally {
      setExporting(false);
    }
  };

  return <div className="stack">
    <div className="filter-bar">
      <Filter label="Kandang"><CoopSelect data={data} value={coopId} onChange={pickCoop} all={false} /></Filter>
    </div>
    <Card><TrendBars key={coopId} coopId={coopId} rules={rules} onError={handleError} /></Card>
    <Card>
      <CardHead title="Ekspor data sensor" detail="Unduh pembacaan suhu dan kelembapan sebagai CSV." />
      <div className="filter-bar">
        <Filter label="Rentang"><select value={range} onChange={(e) => setRange(e.target.value as typeof range)}>{RANGES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></Filter>
        {range === 'custom' && <>
          <Filter label="Dari"><input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} /></Filter>
          <Filter label="Sampai"><input type="date" value={custom.to} min={custom.from} max={localDate()} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} /></Filter>
        </>}
        <button className="btn filter-action" type="button" onClick={exportCsv} disabled={exporting}><Icon name="download" />{exporting ? 'Mengekspor…' : 'Export CSV'}</button>
      </div>
      <ErrorBox text={error} />
      {range !== '1' && <p className="hint">Rentang panjang diekspor sebagai rata-rata per 15 menit (≤ 7 hari) atau per jam.</p>}
    </Card>
  </div>;
}
