import { useState, type FormEvent, type ReactNode } from 'react';
import { api, MUSIC_TRACKS, type Actuator, type User } from '../../api.ts';
import { filterUsers, summarize, type ThemeChoice } from '../../admin/state.ts';
import { layingRate, percent } from '../../egg-report.ts';
import { AlertList, CardTable } from './ops.tsx';
import { Link } from 'react-router-dom';
import type { AdminData } from './AdminApp.tsx';
import type { Modal } from './Modal.tsx';
import { Card, CardHead, Empty, ErrorBox, Field, Icon } from './ui.tsx';
import { useAutoVolume } from '../useAutoVolume.ts';
import { actuatorStatus } from '../../state.ts';

export const THEMES: [ThemeChoice, string][] = [['auto', 'Otomatis'], ['aurora', 'Terang'], ['sore', 'Sore'], ['night', 'Gelap']];

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const coopName = (data: AdminData, id: string) => data.coops.find((c) => c.id === id)?.name ?? 'Tanpa kandang';

function Chip({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return <span className={`chip chip--${ok ? 'ok' : 'neutral'}`}>{ok ? yes : no}</span>;
}

function Action({ label, onClick, tone = '', busy = false }: { label: ReactNode; onClick: () => void; tone?: string; busy?: boolean }) {
  return <button className={`btn btn--sm ${tone}`} type="button" onClick={onClick} disabled={busy} aria-busy={busy || undefined}>{label}</button>;
}

function CoopPicker({ data, coopId, pickCoop }: { data: AdminData; coopId: string; pickCoop: (id: string) => void }) {
  return <label className="field field-filter"><span className="label">Kandang</span><select id="coop-picker" value={coopId} onChange={(e) => pickCoop(e.target.value)}>{data.coops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>;
}

function Kpi({ label, value, note, icon }: { label: string; value: ReactNode; note: string; icon: string }) {
  return <article className="kpi"><div className="kpi-head"><span className="kpi-icon"><Icon name={icon} /></span></div><span className="kpi-label">{label}</span><div className="kpi-value">{value}</div><div className="kpi-foot"><span className="kpi-note">{note}</span></div></article>;
}

export function DashboardPage({ data }: { data: AdminData }) {
  const { users, coops, devices, dashboards, alerts, eggsToday } = data;
  const s = summarize(users, devices);
  const eggs = eggsToday.reduce((sum, l) => sum + l.eggCount, 0);
  const openAlerts = alerts.filter((a) => !a.resolvedAt);
  return <div className="stack">
    <div className="kpi-grid">
      <Kpi label="Telur hari ini" value={eggs} note={`${eggsToday.length}/${coops.length} kandang sudah mencatat`} icon="egg" />
      <Kpi label="Peringatan aktif" value={openAlerts.length} note={openAlerts.length ? 'Lihat menu Notifikasi' : 'Semua kandang aman'} icon="bell" />
      <Kpi label="Perangkat online" value={<>{s.onlineDevices}<small>/{s.totalDevices}</small></>} note="Lapor dalam 60 detik" icon="chip" />
      <Kpi label="Pengguna aktif" value={<>{s.activeUsers}<small>/{s.totalUsers}</small></>} note={`${coops.filter((c) => c.status === 'aktif').length} kandang aktif`} icon="users" />
    </div>
    {openAlerts.length > 0 && <Card><CardHead title="Perlu perhatian" detail="Peringatan yang sedang berlangsung." extra={<Link className="card-link" to="/admin/notifications">Semua<Icon name="arrow" /></Link>} /><AlertList alerts={openAlerts.slice(0, 4)} /></Card>}
    <Card>
      <CardHead title="Kondisi kandang" detail="Pembacaan terbaru dan telur hari ini." />
      {coops.length ? <div className="coop-grid">{coops.map((c) => {
        const d = dashboards.get(c.id);
        const t = d?.telemetry;
        const egg = eggsToday.find((l) => l.coopId === c.id);
        return <article className="coop" key={c.id}><div className="coop-top"><div><h3>{c.name}</h3><p>{c.location || '—'}</p></div><Chip ok={Boolean(d?.connection.online)} yes="Online" no="Offline" /></div>
          <dl className="coop-facts">
            <div><dt>Suhu</dt><dd>{t?.temperatureC != null ? `${t.temperatureC.toFixed(1)}°C` : '—'}</dd></div>
            <div><dt>Kelembapan</dt><dd>{t?.humidityPercent != null ? `${t.humidityPercent.toFixed(0)}%` : '—'}</dd></div>
            <div><dt>Ayam</dt><dd>{c.flockCount.toLocaleString('id-ID')}</dd></div>
            <div><dt>Telur hari ini</dt><dd>{egg ? `${egg.eggCount} · ${percent(layingRate(egg))}` : 'belum dicatat'}</dd></div>
          </dl>
          <p className="cell-sub">Data sensor terakhir: {when(t?.recordedAt ?? null)}</p></article>;
      })}</div> : <Empty title="Belum ada kandang" detail="Tambahkan di menu Kandang." icon="coop" />}
    </Card>
  </div>;
}

interface CoopProps { data: AdminData; coopId: string; pickCoop: (id: string) => void; pending: ReadonlySet<string> }

export function Users({ data, meId, pending, open, toggle }: {
  data: AdminData; meId: string; pending: ReadonlySet<string>; open: (modal: Modal) => void; toggle: (user: User) => void;
}) {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const filtered = filterUsers(data.users, search, role);
  const rows = filtered.map((u) => ({ key: u.id, cells: [
    <div className="cell-id"><span className="cell-id-copy"><span className="cell-strong">{u.name}</span><span className="cell-sub">{u.email}</span></span></div>,
    <span className={`tag tag--${u.role === 'admin' ? 'admin' : 'user'}`}>{u.role}</span>,
    u.role === 'admin' ? 'Semua kandang' : u.coopIds.map((id) => coopName(data, id)).join(', ') || 'Tanpa kandang',
    <Chip ok={u.active} yes="Aktif" no="Nonaktif" />, <span className="cell-sub">{when(u.lastActiveAt)}</span>,
    <div className="cell-actions"><Action label="Ubah" onClick={() => open({ type: 'user', id: u.id })} />{u.id !== meId && <Action label={u.active ? 'Nonaktifkan' : 'Aktifkan'} tone={u.active ? 'btn--danger' : 'btn--ok'} busy={pending.has(`toggle-user:${u.id}`)} onClick={() => toggle(u)} />}</div>,
  ] }));
  return <Card>
    <CardHead title="Daftar pengguna" detail={`${rows.length} dari ${data.users.length} akun.`} extra={<Action label={<><Icon name="plus" />Tambah pengguna</>} tone="btn--primary" onClick={() => open({ type: 'user', id: null })} />} />
    <div className="toolbar">
      <label className="search"><input type="search" id="user-search" placeholder="Cari nama atau email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Cari pengguna" /></label>
      <div className="segmented" role="group" aria-label="Filter peran">{[['all', 'Semua'], ['admin', 'Admin'], ['pengguna', 'Pengguna']].map(([key, label]) => <button key={key} type="button" className={role === key ? 'is-on' : ''} aria-pressed={role === key} onClick={() => setRole(key)}>{label}</button>)}</div>
    </div>
    <CardTable head={['Nama', 'Peran', 'Kandang', 'Status', 'Terakhir aktif', 'Aksi']} rows={rows} empty="Pengguna tidak ditemukan" />
  </Card>;
}

export function Coops({ data, pending, open, rotate, revoke, remove }: {
  data: AdminData; pending: ReadonlySet<string>; open: (modal: Modal) => void; rotate: (id: string) => void; revoke: (id: string) => void; remove: (id: string) => void;
}) {
  const { coops, devices, users } = data;
  const members = (coopId: string) => users.filter((u) => u.role === 'pengguna' && u.coopIds.includes(coopId));
  const coopRows = coops.map((c) => ({ key: c.id, cells: [
    <><span className="cell-strong">{c.name}</span><br /><span className="cell-sub">{c.location || '—'}</span></>,
    `${c.flockCount.toLocaleString('id-ID')} ekor`,
    <span className="cell-sub">{members(c.id).map((u) => u.name).join(', ') || 'Belum ada'}</span>,
    <Chip ok={c.status === 'aktif'} yes="Aktif" no="Nonaktif" />,
    <div className="cell-actions"><Action label="Ubah" onClick={() => open({ type: 'coop', id: c.id })} /><Action label="Anggota" onClick={() => open({ type: 'members', id: c.id })} /></div>,
  ] }));
  const deviceRows = devices.map((d) => ({ key: d.id, cells: [
    <><span className="cell-strong">{d.name}</span><br /><span className="cell-sub">{d.type.toUpperCase()} · {d.firmware ? `v${d.firmware}` : 'firmware belum dilaporkan'}{d.rssi === null ? '' : ` · ${d.rssi} dBm${d.rssi < -80 ? ' (lemah)' : ''}`}</span></>,
    coopName(data, d.coopId), <Chip ok={d.status === 'online'} yes="Online" no="Offline" />, <span className="cell-sub">{when(d.lastSeenAt)}</span>,
    <div className="cell-actions">
      <Action label="Ubah" onClick={() => open({ type: 'device', id: d.id })} />
      {d.type === 'esp' && <Action label="Kunci baru" busy={pending.has(`rotate-key:${d.id}`)} onClick={() => rotate(d.id)} />}
      {d.hasApiKey && <Action label="Cabut kunci" tone="btn--danger" busy={pending.has(`revoke-key:${d.id}`)} onClick={() => revoke(d.id)} />}
      <Action label={<><Icon name="trash" />Hapus</>} tone="btn--danger" busy={pending.has(`delete-device:${d.id}`)} onClick={() => remove(d.id)} />
    </div>,
  ] }));
  return <div className="stack">
    <Card><CardHead title="Kandang" detail={`${coops.length} terdaftar.`} extra={<Action label={<><Icon name="plus" />Tambah kandang</>} tone="btn--primary" onClick={() => open({ type: 'coop', id: null })} />} /><CardTable head={['Kandang', 'Populasi', 'Anggota', 'Status', 'Aksi']} rows={coopRows} empty="Belum ada kandang" /></Card>
    <Card><CardHead title="Perangkat" detail={`${devices.length} terdaftar.`} extra={coops.length ? <Action label={<><Icon name="plus" />Tambah perangkat</>} tone="btn--primary" onClick={() => open({ type: 'device', id: null })} /> : null} /><CardTable head={['Perangkat', 'Kandang', 'Status', 'Terakhir lapor', 'Aksi']} rows={deviceRows} empty="Belum ada perangkat" /></Card>
  </div>;
}

const ACTUATORS: { id: Actuator; key: 'waterPump' | 'lighting' | 'music'; title: string; icon: string }[] = [
  { id: 'water_pump', key: 'waterPump', title: 'Pompa air', icon: 'water' },
  { id: 'lighting', key: 'lighting', title: 'Lampu kandang', icon: 'light' },
  { id: 'music', key: 'music', title: 'Musik kandang', icon: 'music' },
];

/** Slider volume: nilai dikirim otomatis setelah berhenti digeser. */
function VolumeSlider({ reported, busy, disabled, send }: { reported: number | null; busy: boolean; disabled: boolean; send: (volume: number) => void }) {
  const volume = useAutoVolume(reported, busy, send);
  return <div className="vol-form"><label className="vol-label" htmlFor="volume">Volume</label>
    <div className="vol-row vol-slider"><input id="volume" type="range" min={0} max={100} step={1} disabled={disabled} value={volume.value} onChange={(e) => volume.change(Number(e.target.value))} aria-valuetext={`${volume.value}%`} /><output htmlFor="volume">{volume.value}%</output></div>
  </div>;
}

export function Control({ data, coopId, pickCoop, pending, run }: CoopProps & { run: (actuator: Actuator, body: { on: boolean; volume?: number; track?: number }) => void }) {
  // arah tombol yang terakhir ditekan per aktuator, untuk label loading
  const [intent, setIntent] = useState<Partial<Record<Actuator, boolean>>>({});
  const d = data.dashboards.get(coopId);
  if (!d) return <Card><Empty title="Belum ada data kandang" detail="Tambahkan kandang dan perangkat terlebih dahulu." icon="coop" /></Card>;
  const { music } = d.actuators;
  const online = d.connection.online;
  return <div className="stack">
    <CoopPicker data={data} coopId={coopId} pickCoop={pickCoop} />
    <div className={`conn-banner ${online ? 'is-online' : 'is-offline'}`} role="status"><span className="conn-dot" aria-hidden="true" /><b>{online ? 'Perangkat online' : 'Perangkat offline'}</b><span>{online ? `Terakhir lapor ${when(d.connection.lastSeenAt)}.` : `Terakhir lapor ${when(d.connection.lastSeenAt)}. Kontrol dinonaktifkan sampai perangkat tersambung lagi.`}</span></div>
    <div className="act-grid">{ACTUATORS.map((a) => {
      const report = d.actuators[a.key];
      const mine = pending.has(`cmd:${coopId}:${a.id}`);
      // perintah dari pengguna lain yang belum selesai juga mengunci tombol
      const remote = report.busy && !mine;
      const busy = mine || remote;
      const target = mine ? intent[a.id] : undefined;
      const busyText = remote ? 'Diproses pengguna lain…' : target === undefined ? 'Mengirim…' : target ? 'Menyalakan…' : 'Mematikan…';
      const label = actuatorStatus(report, online);
      const tone = label === 'Menyala' ? ' is-on' : label === 'Mati' ? ' is-off' : '';
      return <article className={`act-card${online && report.on ? ' is-on' : ''}`} key={a.id}><div className="act-head"><span className="act-icon"><Icon name={a.icon} /></span></div><h3 className="act-title">{a.title}</h3>
        <div className="act-meta"><div className="act-row"><span>Status</span><b className={`act-state${tone}`}><i aria-hidden="true" />{label}</b></div><div className="act-row"><span>Dilaporkan</span><b>{when(report.reportedAt)}</b></div></div>
        <button className={`btn${report.on ? ' btn--danger' : ' btn--primary'}${busy ? ' is-loading' : ''}`} type="button" disabled={busy || !online} aria-busy={busy || undefined} onClick={() => { setIntent((current) => ({ ...current, [a.id]: !report.on })); run(a.id, { on: !report.on }); }}>{busy ? <><span className="spinner" aria-hidden="true" />{busyText}</> : report.on ? 'Matikan' : 'Nyalakan'}</button>
        {a.id === 'music' && <>
          <label className="field field-full"><span className="label">Lagu</span><select id="music-track" disabled={busy || !online} value={music.track ?? 1} onChange={(e) => { e.target.blur(); run('music', { on: music.on, track: Number(e.target.value) }); }}>{MUSIC_TRACKS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select></label>
          <VolumeSlider reported={music.volume} busy={busy} disabled={!online} send={(volume) => run('music', { on: music.on, volume })} />
        </>}
      </article>;
    })}</div>
  </div>;
}

export function Settings({ me, theme, setTheme, notify, handleError }: {
  me: User; theme: ThemeChoice; setTheme: (next: ThemeChoice) => void; notify: (text: string) => void; handleError: (error: unknown) => string;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try {
      await api.changePassword(String(data.get('current')), String(data.get('next')));
      form.reset();
      setError('');
      notify('Kata sandi diganti.');
    } catch (cause) {
      setError(handleError(cause));
    }
    setBusy(false);
  };
  return <div className="stack">
    <Card>
      <CardHead title="Akun" detail={`${me.name} · ${me.email}`} />
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field label="Kata sandi lama"><input type="password" name="current" autoComplete="current-password" required /></Field>
          <Field label="Kata sandi baru"><input type="password" name="next" autoComplete="new-password" minLength={8} maxLength={200} required /></Field>
        </div>
        <ErrorBox text={error} />
        <div className="modal-actions"><button className="btn btn--primary" type="submit" disabled={busy}>Ganti kata sandi</button></div>
      </form>
    </Card>
    <Card><CardHead title="Tema" /><div className="segmented" role="group" aria-label="Tema">{THEMES.map(([id, label]) => <button key={id} type="button" className={theme === id ? 'is-on' : ''} aria-pressed={theme === id} onClick={() => setTheme(id)}>{label}</button>)}</div></Card>
  </div>;
}

export function Unavailable({ icon, detail }: { icon: string; detail: string }) {
  return <Card><Empty title="Belum tersedia" detail={detail} icon={icon} /></Card>;
}
