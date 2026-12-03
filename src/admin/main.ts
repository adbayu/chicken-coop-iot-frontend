import { api, ApiError, MUSIC_TRACKS, type Actuator, type AuditEntry, type Command, type Coop, type Dashboard, type Device, type TelemetryPoint, type User } from '../api.ts';
import { chartPoints, filterUsers, normalizeAdminPage, parseFlockCount, resolveTheme, summarize, type AdminPage, type ThemeChoice } from './state.ts';

interface NavItem { id: AdminPage; label: string; icon: string; title: string; lede: string }
type Modal =
  | { type: 'user'; id: string | null }
  | { type: 'coop'; id: string | null }
  | { type: 'members'; id: string }
  | { type: 'device'; id: string | null }
  | { type: 'key'; key: string };

const app = document.querySelector<HTMLElement>('#app')!;
const liveAnnouncer = document.querySelector<HTMLElement>('#live-announcer');

let me: User | null = null;
let booting = true;
let users: User[] = [];
let coops: Coop[] = [];
let devices: Device[] = [];
let audit: AuditEntry[] = [];
let dashboards = new Map<string, Dashboard>();
let history: TelemetryPoint[] = [];
let coopId = '';
let loadError = '';
let formError = '';
let modal: Modal | null = null;
let userSearch = '';
let userRole = 'all';
let moreOpen = false;
const pending = new Set<string>();

/** Semua teks dari server/input wajib lewat sini sebelum masuk innerHTML. */
const esc = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const P: Record<string, string> = {
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M2.6 20a6.4 6.4 0 0 1 12.8 0"/><path d="M16.2 5.3a3.4 3.4 0 0 1 0 6.4M17.8 20a6.4 6.4 0 0 0-1.9-4.6"/>',
  coop: '<path d="m3.2 10.4 8.8-6.9 8.8 6.9"/><path d="M5.4 9.6V20.4h13.2V9.6M9.6 20.4v-5.6h4.8v5.6"/>',
  sliders: '<path d="M4 7h6M14 7h6M4 17h8M16 17h4"/><circle cx="12" cy="7" r="2.2"/><circle cx="14" cy="17" r="2.2"/>',
  camera: '<path d="M4 8h2.6l1.4-2h8l1.4 2H20a1 1 0 0 1 1 1v10H3V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.4" r="3.4"/>',
  logs: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12.5h6M9 16h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h13M12.5 6.5 19 12l-6.5 5.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11.2v5M12 7.9h.01"/>',
  warn: '<path d="M12 3.2 2.8 19.8h18.4L12 3.2Z"/><path d="M12 9.6v4.2M12 17.1h.01"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="2.4"/><path d="M10 3.2v3.6M14 3.2v3.6M10 17.2v3.6M14 17.2v3.6M3.2 10h3.6M3.2 14h3.6M17.2 10h3.6M17.2 14h3.6"/>',
  logout: '<path d="M10 20.5H5V3.5h5"/><path d="M15.5 15.8 20 12l-4.5-3.8M20 12H9.4"/>',
  plus: '<path d="M12 5.2v13.6M5.2 12h13.6"/>',
  bell: '<path d="M18 15.6V10a6 6 0 1 0-12 0v5.6L4.4 18h15.2L18 15.6Z"/><path d="M10.4 21h3.2"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/>',
  water: '<path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z"/><path d="M9.4 15a2.6 2.6 0 0 0 2.6 2.6"/>',
  light: '<path d="M9.4 18.2h5.2M10.4 20.8h3.2M8.6 14.6a6.6 6.6 0 1 1 6.8 0c-.9.7-1.2 1.4-1.4 2.4h-4c-.2-1-.5-1.7-1.4-2.4Z"/>',
  music: '<path d="M9.4 17.6V5.2l11-2v12"/><circle cx="6.6" cy="17.8" r="2.8"/><circle cx="17.6" cy="15.6" r="2.8"/>',
  calendar: '<rect x="3.2" y="4.8" width="17.6" height="16" rx="3"/><path d="M8 2.8v4M16 2.8v4M3.2 10h17.6"/>',
};
const icon = (name: string) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.info}</svg>`;

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid', title: 'Dashboard', lede: 'Ringkasan kandang, perangkat, dan pengguna.' },
  { id: 'riwayat', label: 'Riwayat', icon: 'calendar', title: 'Riwayat sensor', lede: 'Pembacaan suhu dan kelembapan 24 jam terakhir.' },
  { id: 'users', label: 'Pengguna', icon: 'users', title: 'Pengguna', lede: 'Kelola akun pengguna dan admin.' },
  { id: 'coops', label: 'Kandang', icon: 'coop', title: 'Kandang & perangkat', lede: 'Data kandang, anggota, dan perangkat ESP32.' },
  { id: 'control', label: 'Kontrol', icon: 'sliders', title: 'Kontrol perangkat', lede: 'Pompa air, lampu, dan musik. Status mengikuti laporan perangkat.' },
  { id: 'notifications', label: 'Notifikasi', icon: 'bell', title: 'Notifikasi', lede: 'Pemberitahuan kandang.' },
  { id: 'rules', label: 'Aturan', icon: 'sliders', title: 'Aturan & otomasi', lede: 'Ambang sensor dan jadwal.' },
  { id: 'cameras', label: 'Kamera', icon: 'camera', title: 'Kamera kandang', lede: 'Sumber kamera.' },
  { id: 'logs', label: 'Log', icon: 'logs', title: 'Log aktivitas', lede: '100 perubahan terakhir.' },
  { id: 'settings', label: 'Pengaturan', icon: 'gear', title: 'Pengaturan', lede: 'Akun admin dan tampilan.' },
];
const BOTTOM_IDS: AdminPage[] = ['dashboard', 'users', 'coops', 'control'];

const cur = () => normalizeAdminPage(window.location.hash.replace(/^#\/?/, ''));
const coopName = (id: string) => coops.find((c) => c.id === id)?.name ?? 'Tanpa kandang';
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/* ---------- tema ---------- */

const THEME_KEY = 'smart-poultry-admin-theme-v2';
const THEMES: [ThemeChoice, string][] = [['auto', 'Otomatis'], ['aurora', 'Terang'], ['sore', 'Sore'], ['night', 'Gelap']];
let theme: ThemeChoice = 'auto';
try {
  const saved = window.localStorage.getItem(THEME_KEY);
  theme = THEMES.find(([id]) => id === saved)?.[0] ?? 'auto';
} catch { /* penyimpanan tidak tersedia: pakai otomatis */ }

function setTheme(next: ThemeChoice): void {
  theme = next;
  try { window.localStorage.setItem(THEME_KEY, next); } catch { /* hanya berlaku selama halaman terbuka */ }
  render();
}

/* ---------- potongan markup ---------- */

const head = (title: string, detail: string, extra = '') => `<div class="card-head"><div><h2>${title}</h2>${detail ? `<p>${detail}</p>` : ''}</div>${extra}</div>`;
const empty = (title: string, detail: string, name = 'info') => `<div class="empty"><span class="empty-icon">${icon(name)}</span><strong>${title}</strong><p>${detail}</p></div>`;
const chip = (ok: boolean, yes: string, no: string) => `<span class="chip chip--${ok ? 'ok' : 'neutral'}">${ok ? yes : no}</span>`;
const actionButton = (action: string, label: string, id = '', cls = '') => `<button class="btn btn--sm ${cls}" type="button" data-action="${action}" data-id="${esc(id)}"${pending.has(`${action}:${id}`) ? ' disabled aria-busy="true"' : ''}>${label}</button>`;
const card = (body: string) => `<section class="card">${body}</section>`;
const table = (headings: string[], rows: string[], emptyTitle: string) => (rows.length
  ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${headings.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
  : empty(emptyTitle, 'Data akan muncul di sini.'));
const field = (label: string, control: string) => `<label class="field field-full"><span class="label">${label}</span>${control}</label>`;
const errorBox = (text: string) => (text ? `<div class="form-error" role="alert">${icon('warn')}<span>${esc(text)}</span></div>` : '');
const coopOptions = (selected: string) => coops.map((c) => `<option value="${esc(c.id)}"${c.id === selected ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
const coopPicker = () => `<label class="field field-filter"><span class="label">Kandang</span><select id="coop-picker">${coopOptions(coopId)}</select></label>`;
const kpi = (label: string, value: string, note: string, name: string) => `<article class="kpi"><div class="kpi-head"><span class="kpi-icon">${icon(name)}</span></div><span class="kpi-label">${label}</span><div class="kpi-value">${value}</div><div class="kpi-foot"><span class="kpi-note">${note}</span></div></article>`;

/* ---------- halaman ---------- */

function dashboardView(): string {
  const s = summarize(users, devices);
  const cards = coops.map((c) => {
    const d = dashboards.get(c.id);
    const t = d?.telemetry;
    return `<article class="coop"><div class="coop-top"><div><h3>${esc(c.name)}</h3><p>${esc(c.location)}</p></div>${chip(Boolean(d?.connection.online), 'Online', 'Offline')}</div>
      <div class="coop-stats"><div class="coop-stat"><b>${t?.temperatureC?.toFixed(1) ?? '—'}</b><span>°C</span></div><div class="coop-stat"><b>${t?.humidityPercent?.toFixed(1) ?? '—'}</b><span>% RH</span></div><div class="coop-stat"><b>${c.flockCount}</b><span>ekor</span></div></div>
      <p class="cell-sub">Data terakhir: ${when(t?.recordedAt ?? null)}</p></article>`;
  }).join('');
  return `<div class="stack">
    <div class="kpi-grid">${kpi('Total kandang', String(coops.length), `${coops.filter((c) => c.status === 'aktif').length} aktif`, 'coop')}
      ${kpi('Perangkat online', `${s.onlineDevices}<small>/${s.totalDevices}</small>`, 'Lapor dalam 60 detik', 'chip')}
      ${kpi('Pengguna aktif', `${s.activeUsers}<small>/${s.totalUsers}</small>`, 'Termasuk admin', 'users')}</div>
    ${card(`${head('Kondisi kandang', 'Pembacaan terbaru tiap kandang.')}${cards ? `<div class="coop-grid">${cards}</div>` : empty('Belum ada kandang', 'Tambahkan di menu Kandang.', 'coop')}`)}
  </div>`;
}

function historyView(): string {
  if (!coops.length) return card(empty('Belum ada kandang', 'Tambahkan di menu Kandang.', 'coop'));
  const chart = (title: string, key: 'temperatureC' | 'humidityPercent', unit: string, color: string) => {
    const values = history.map((p) => p[key]).filter((v): v is number => v != null);
    return card(`${head(title, values.length ? `Min ${Math.min(...values).toFixed(1)}${unit} · maks ${Math.max(...values).toFixed(1)}${unit} · ${values.length} pembacaan` : '')}
      ${values.length ? `<div class="chart-wrap"><svg class="chart" viewBox="0 0 640 160" role="img" aria-label="Grafik ${title}"><polyline points="${chartPoints(history, key)}" fill="none" stroke="${color}" stroke-width="2"/></svg></div>` : empty('Belum ada pembacaan', 'Sensor belum mengirim data dalam 24 jam terakhir.')}`);
  };
  return `<div class="stack">${coopPicker()}${chart('Suhu', 'temperatureC', '°C', 'var(--orange)')}${chart('Kelembapan', 'humidityPercent', '%', 'var(--mint)')}</div>`;
}

function usersView(): string {
  const rows = filterUsers(users, userSearch, userRole).map((u) => `<tr>
    <td><div class="cell-id"><span class="cell-id-copy"><span class="cell-strong">${esc(u.name)}</span><span class="cell-sub">${esc(u.email)}</span></span></div></td>
    <td><span class="tag tag--${u.role === 'admin' ? 'admin' : 'user'}">${u.role}</span></td>
    <td>${u.role === 'admin' ? 'Semua kandang' : esc(u.coopIds.map(coopName).join(', ') || 'Tanpa kandang')}</td>
    <td>${chip(u.active, 'Aktif', 'Nonaktif')}</td><td><span class="cell-sub">${when(u.lastActiveAt)}</span></td>
    <td class="is-right"><div class="cell-actions">${actionButton('edit-user', 'Ubah', u.id)}${u.id === me?.id ? '' : actionButton('toggle-user', u.active ? 'Nonaktifkan' : 'Aktifkan', u.id, u.active ? 'btn--danger' : 'btn--ok')}</div></td></tr>`);
  const seg = [['all', 'Semua'], ['admin', 'Admin'], ['pengguna', 'Pengguna']]
    .map(([k, l]) => `<button type="button" class="${userRole === k ? 'is-on' : ''}" data-action="user-role" data-id="${k}" aria-pressed="${userRole === k}">${l}</button>`).join('');
  return card(`${head('Daftar pengguna', `${rows.length} dari ${users.length} akun.`, actionButton('new-user', `${icon('plus')}Tambah pengguna`, '', 'btn--primary'))}
    <div class="toolbar"><label class="search"><input type="search" id="user-search" placeholder="Cari nama atau email" value="${esc(userSearch)}" aria-label="Cari pengguna"></label><div class="segmented" role="group" aria-label="Filter peran">${seg}</div></div>
    ${table(['Nama', 'Peran', 'Kandang', 'Status', 'Terakhir aktif', 'Aksi'], rows, 'Pengguna tidak ditemukan')}`);
}

function coopsView(): string {
  const coopRows = coops.map((c) => `<tr><td><span class="cell-strong">${esc(c.name)}</span><br><span class="cell-sub">${esc(c.location)}</span></td>
    <td>${c.flockCount} ekor</td><td>${chip(c.status === 'aktif', 'Aktif', 'Nonaktif')}</td>
    <td class="is-right"><div class="cell-actions">${actionButton('edit-coop', 'Ubah', c.id)}${actionButton('members', 'Anggota', c.id)}</div></td></tr>`);
  const deviceRows = devices.map((d) => `<tr><td><span class="cell-strong">${esc(d.name)}</span><br><span class="cell-sub">${esc(d.type.toUpperCase())} · ${esc(d.firmware ?? 'firmware belum dilaporkan')}${d.rssi === null ? '' : ` · ${d.rssi} dBm`}</span></td>
    <td>${esc(coopName(d.coopId))}</td><td>${chip(d.status === 'online', 'Online', 'Offline')}</td><td><span class="cell-sub">${when(d.lastSeenAt)}</span></td>
    <td class="is-right"><div class="cell-actions">${actionButton('edit-device', 'Ubah', d.id)}${d.type === 'esp' ? actionButton('rotate-key', 'Kunci baru', d.id) : ''}${d.hasApiKey ? actionButton('revoke-key', 'Cabut kunci', d.id, 'btn--danger') : ''}</div></td></tr>`);
  return `<div class="stack">
    ${card(`${head('Kandang', `${coops.length} terdaftar.`, actionButton('new-coop', `${icon('plus')}Tambah kandang`, '', 'btn--primary'))}${table(['Kandang', 'Populasi', 'Status', 'Aksi'], coopRows, 'Belum ada kandang')}`)}
    ${card(`${head('Perangkat', `${devices.length} terdaftar.`, coops.length ? actionButton('new-device', `${icon('plus')}Tambah perangkat`, '', 'btn--primary') : '')}${table(['Perangkat', 'Kandang', 'Status', 'Terakhir lapor', 'Aksi'], deviceRows, 'Belum ada perangkat')}`)}
  </div>`;
}

const ACTUATORS: { id: Actuator; key: 'waterPump' | 'lighting' | 'music'; title: string; icon: string }[] = [
  { id: 'water_pump', key: 'waterPump', title: 'Pompa air', icon: 'water' },
  { id: 'lighting', key: 'lighting', title: 'Lampu kandang', icon: 'light' },
  { id: 'music', key: 'music', title: 'Musik kandang', icon: 'music' },
];

function controlView(): string {
  const d = dashboards.get(coopId);
  if (!d) return card(empty('Belum ada data kandang', 'Tambahkan kandang dan perangkat terlebih dahulu.', 'coop'));
  const cards = ACTUATORS.map((a) => {
    const report = d.actuators[a.key];
    const busy = pending.has(`cmd:${coopId}:${a.id}`);
    return `<article class="act-card${report.on ? ' is-on' : ''}"><div class="act-head"><span class="act-icon">${icon(a.icon)}</span></div><h3 class="act-title">${a.title}</h3>
      <div class="act-meta"><div class="act-row"><span>Status</span><b>${report.reportedAt ? (report.on ? 'Menyala' : 'Mati') : 'Belum ada data'}</b></div><div class="act-row"><span>Dilaporkan</span><b>${when(report.reportedAt)}</b></div></div>
      <button class="btn${report.on ? ' btn--danger' : ' btn--primary'}" type="button" data-action="command" data-id="${a.id}"${busy ? ' disabled aria-busy="true"' : ''}>${busy ? 'Menunggu perangkat…' : report.on ? 'Matikan' : 'Nyalakan'}</button>
      ${a.id === 'music' ? `<label class="field field-full"><span class="label">Lagu</span><select id="music-track"${busy ? ' disabled' : ''}>${MUSIC_TRACKS.map((name, i) => `<option value="${i + 1}"${(d.actuators.music.track ?? 1) === i + 1 ? ' selected' : ''}>${name}</option>`).join('')}</select></label>` : ''}
      ${a.id === 'music' ? `<form class="vol-form" data-form="volume"><label class="vol-label" for="volume">Volume (%)</label><div class="vol-row"><input id="volume" name="volume" type="number" min="0" max="100" step="1" required value="${d.actuators.music.volume ?? 50}"><button class="btn btn--sm" type="submit"${busy ? ' disabled' : ''}>Kirim</button></div></form>` : ''}</article>`;
  }).join('');
  return `<div class="stack">${coopPicker()}<div class="note">${icon('info')}<span>${d.connection.online ? 'Perangkat online.' : 'Perangkat offline. Perintah yang tidak diambil dalam 60 detik dibatalkan.'}</span></div><div class="act-grid">${cards}</div></div>`;
}

function logsView(): string {
  const rows = audit.map((e) => `<div class="tl-row"><span class="tl-node"></span><div class="tl-copy"><strong>${esc(e.action)}</strong><small>${esc(e.targetType)} · ${esc(e.actorName)}</small></div><time>${when(e.createdAt)}</time></div>`).join('');
  return card(rows ? `<div class="timeline">${rows}</div>` : empty('Belum ada aktivitas', 'Perubahan akan tercatat di sini.', 'logs'));
}

function settingsView(): string {
  return `<div class="stack">
    ${card(`${head('Akun', `${esc(me?.name)} · ${esc(me?.email)}`)}<form data-form="password"><div class="form-grid">
      ${field('Kata sandi lama', '<input type="password" name="current" autocomplete="current-password" required>')}
      ${field('Kata sandi baru', '<input type="password" name="next" autocomplete="new-password" minlength="8" maxlength="200" required>')}</div>
      ${modal ? '' : errorBox(formError)}
      <div class="modal-actions"><button class="btn btn--primary" type="submit">Ganti kata sandi</button></div></form>`)}
    ${card(`${head('Tema', '')}<div class="segmented" role="group" aria-label="Tema">${THEMES.map(([id, label]) => `<button type="button" class="${theme === id ? 'is-on' : ''}" data-action="theme" data-id="${id}" aria-pressed="${theme === id}">${label}</button>`).join('')}</div>`)}
  </div>`;
}

const unavailable = (name: string, detail: string) => () => card(empty('Belum tersedia', detail, name));

const VIEWS: Record<AdminPage, () => string> = {
  dashboard: dashboardView,
  riwayat: historyView,
  users: usersView,
  coops: coopsView,
  control: controlView,
  notifications: unavailable('bell', 'Pemberitahuan otomatis belum diaktifkan di server.'),
  rules: unavailable('sliders', 'Mesin aturan dan jadwal belum diaktifkan di server.'),
  cameras: unavailable('camera', 'Belum ada kamera yang terhubung ke sistem.'),
  logs: logsView,
  settings: settingsView,
};

/* ---------- dialog ---------- */

function modalView(): string {
  if (!modal) return '';
  let title: string;
  let body: string;
  const isKey = modal.type === 'key';
  if (modal.type === 'key') {
    title = 'Kunci perangkat';
    body = `<p>Salin sekarang dan masukkan ke firmware ESP32. Kunci ini tidak akan ditampilkan lagi.</p><div class="form-grid">${field('API key', `<input class="mono" id="api-key" readonly value="${esc(modal.key)}">`)}</div>`;
  } else if (modal.type === 'user') {
    const id = modal.id;
    const u = users.find((x) => x.id === id);
    title = u ? 'Ubah pengguna' : 'Tambah pengguna';
    body = `<div class="form-grid">${field('Nama lengkap', `<input name="name" maxlength="80" required value="${esc(u?.name)}">`)}
      ${field('Email', `<input type="email" name="email" required value="${esc(u?.email)}"${u ? ' readonly' : ''}>`)}
      ${field('Telepon', `<input type="tel" name="phone" maxlength="30" value="${esc(u?.phone)}">`)}
      ${field('Peran', `<select name="role"><option value="pengguna">Pengguna</option><option value="admin"${u?.role === 'admin' ? ' selected' : ''}>Admin</option></select>`)}
      ${field(u ? 'Kata sandi baru (kosongkan bila tetap)' : 'Kata sandi', `<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="200"${u ? '' : ' required'}>`)}</div>`;
  } else if (modal.type === 'coop') {
    const id = modal.id;
    const c = coops.find((x) => x.id === id);
    title = c ? 'Ubah kandang' : 'Tambah kandang';
    body = `<div class="form-grid">${field('Nama', `<input name="name" maxlength="80" required value="${esc(c?.name)}">`)}
      ${field('Lokasi', `<input name="location" maxlength="120" value="${esc(c?.location)}">`)}
      ${field('Jumlah ayam', `<input type="number" name="flockCount" min="0" max="100000" step="1" required value="${c?.flockCount ?? 0}">`)}
      ${c ? field('Status', `<select name="status"><option value="aktif">Aktif</option><option value="nonaktif"${c.status === 'nonaktif' ? ' selected' : ''}>Nonaktif</option></select>`) : ''}</div>`;
  } else if (modal.type === 'members') {
    const id = modal.id;
    title = `Anggota ${esc(coopName(id))}`;
    const list = users.filter((u) => u.role === 'pengguna').map((u) => `<label><input type="checkbox" name="userIds" value="${esc(u.id)}"${u.coopIds.includes(id) ? ' checked' : ''}> ${esc(u.name)} (${esc(u.email)})</label>`).join('');
    body = list ? `<div class="form-grid">${list}</div>` : empty('Belum ada pengguna', 'Daftarkan pengguna terlebih dahulu.', 'users');
  } else {
    const id = modal.id;
    const d = devices.find((x) => x.id === id);
    title = d ? 'Ubah perangkat' : 'Tambah perangkat ESP32';
    body = `<div class="form-grid">${field('Nama', `<input name="name" maxlength="80" required value="${esc(d?.name)}">`)}${field('Kandang', `<select name="coopId" required>${coopOptions(d?.coopId ?? coopId)}</select>`)}</div>`;
  }
  return `<div class="modal-backdrop" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
    <div class="modal-head"><div><h2 id="mt">${title}</h2></div><button class="btn btn--icon btn--ghost" type="button" data-action="close-modal" aria-label="Tutup dialog">${icon('x')}</button></div>
    <form data-form="${modal.type}">${body}${errorBox(formError)}
    <div class="modal-actions">${isKey ? '<button class="btn" type="button" data-action="copy-key">Salin</button>' : ''}<button class="btn" type="button" data-action="close-modal">${isKey ? 'Selesai' : 'Batal'}</button>${isKey ? '' : '<button class="btn btn--primary" type="submit">Simpan</button>'}</div></form></div></div>`;
}

/* ---------- kerangka ---------- */

function gate(): string {
  const wrap = (body: string) => `<div class="gate">${card(body)}</div>`;
  if (booting) return wrap(empty('Memuat…', 'Memeriksa sesi.'));
  if (me) {
    return wrap(`${empty('Khusus admin', `Akun ${esc(me.email)} tidak punya akses panel admin.`, 'warn')}<div class="modal-actions"><a class="btn" href="./index.html">Panel pengguna</a><button class="btn btn--primary" type="button" data-action="exit">Keluar</button></div>`);
  }
  return wrap(`${head('Masuk panel admin', 'Gunakan akun admin.')}<form data-form="login"><div class="form-grid">
    ${field('Email', '<input type="email" name="email" autocomplete="username" required>')}
    ${field('Kata sandi', '<input type="password" name="password" autocomplete="current-password" required>')}</div>
    ${errorBox(formError)}
    <div class="modal-actions"><a class="btn" href="./landing.html">Beranda</a><button class="btn btn--primary" type="submit">Masuk</button></div></form>`);
}

const navLink = (item: NavItem, id: AdminPage, cls: string, labelClass = '') => `<a class="${cls}${item.id === id ? ' is-active' : ''}" href="#/${item.id}" data-page="${item.id}"${item.id === id ? ' aria-current="page"' : ''} title="${item.label}">${icon(item.icon)}<span class="${labelClass}">${item.label}</span></a>`;

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function toast(text: string): void {
  const el = document.querySelector<HTMLElement>('#toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  if (liveAnnouncer) liveAnnouncer.textContent = text;
}

function render(): void {
  document.documentElement.dataset.theme = resolveTheme(theme);
  const toastBox = '<div class="toast" id="toast" role="status" aria-live="polite"></div>';
  if (me?.role !== 'admin') {
    app.innerHTML = `${gate()}${toastBox}`;
    return;
  }
  const id = cur();
  const page = NAV.find((p) => p.id === id)!;
  const exit = (cls: string, inner: string) => `<button class="${cls}" type="button" data-action="exit">${inner}</button>`;
  const rail = (items: NavItem[]) => items.map((i) => navLink(i, id, 'rail-item', 'rail-label')).join('');
  app.classList.toggle('more-open', moreOpen);
  app.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="shell">
    <aside class="rail" id="nav" aria-label="Navigasi admin">
      <a class="rail-logo" href="#/dashboard" data-page="dashboard" aria-label="Smart Poultry admin, ke dashboard"><span class="rail-mark"><img src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="28" height="28"></span><span class="rail-word"><b>Smart Poultry</b><span>Panel admin</span></span></a>
      <nav class="rail-nav">${rail(NAV.slice(0, 4))}<span class="rail-sep" aria-hidden="true"></span>${rail(NAV.slice(4))}</nav>
      <div class="rail-foot">${exit('rail-item', `${icon('logout')}<span class="rail-label">Keluar</span>`)}<div class="rail-user"><span class="avatar">${esc(me.name.slice(0, 2).toUpperCase())}</span><span class="rail-user-copy"><strong>${esc(me.name)}</strong><small>Administrator</small></span></div></div>
    </aside>
    <div class="main">
      <header class="topbar"><div class="topbar-left"><div class="crumb"><span>Panel admin</span>${icon('arrow')}<b>${page.label}</b></div></div>
        <div class="topbar-right"><button class="icon-btn" type="button" data-action="cycle-theme" aria-label="Ganti tema" title="Ganti tema">${icon('sun')}</button></div></header>
      <main class="canvas" id="main" tabindex="-1">
        <div class="page-head"><div><h1 id="page-title" tabindex="-1">${page.title}</h1><p>${page.lede}</p></div></div>
        ${errorBox(loadError)}
        ${VIEWS[id]()}
      </main>
    </div>
    ${modalView()}
    <nav class="bottombar" aria-label="Navigasi utama">${BOTTOM_IDS.map((pid) => navLink(NAV.find((n) => n.id === pid)!, id, 'bb-item')).join('')}
      <button class="bb-item${BOTTOM_IDS.includes(id) ? '' : ' is-active'}" type="button" data-action="more" aria-expanded="${moreOpen}" aria-controls="more-sheet">${icon('menu')}<span>Lainnya</span></button></nav>
    <div class="more-sheet${moreOpen ? ' is-open' : ''}" id="more-sheet" role="dialog" aria-label="Menu lainnya"${moreOpen ? ' aria-modal="true"' : ' inert'}><div class="more-panel">
      <div class="more-head"><strong>Menu lainnya</strong><button class="icon-btn" type="button" data-action="more" aria-label="Tutup menu">${icon('x')}</button></div>
      <div class="more-list">${NAV.filter((n) => !BOTTOM_IDS.includes(n.id)).map((n) => navLink(n, id, 'more-item')).join('')}</div>
      <div class="more-foot">${exit('btn btn--ghost', `${icon('logout')}Keluar`)}</div></div></div>
    ${toastBox}
  </div>`;
}

/* ---------- data ---------- */

function endSession(): void {
  me = null; users = []; coops = []; devices = []; audit = []; history = []; dashboards = new Map();
  modal = null; coopId = ''; loadError = ''; formError = ''; moreOpen = false;
  pending.clear();
}

function handleError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401 && me) endSession();
  return message(error);
}

async function load(): Promise<void> {
  const [u, c, d, a] = await Promise.all([api.admin.users(), api.admin.coops(), api.admin.devices(), api.admin.auditLog()]);
  users = u.users; coops = c.coops; devices = d.devices; audit = a.entries;
  if (!coops.some((x) => x.id === coopId)) coopId = coops[0]?.id ?? '';
  const list = await Promise.all(coops.map((x) => api.dashboard(x.id)));
  dashboards = new Map(list.map((x) => [x.coop.id, x]));
  if (coopId && cur() === 'riwayat') history = (await api.telemetry(coopId, new Date(Date.now() - 24 * 60 * 60_000))).points;
  loadError = '';
}

async function reload(): Promise<void> {
  try {
    await load();
  } catch (error) {
    loadError = handleError(error);
  }
}

let refreshing = false;

/** Jangan render ulang saat admin sedang mengisi sesuatu atau dialog terbuka. */
const busyTyping = () => Boolean(modal) || document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement;

async function refresh(): Promise<void> {
  if (refreshing || me?.role !== 'admin' || document.hidden || busyTyping()) return;
  refreshing = true;
  await reload();
  refreshing = false;
  if (!busyTyping()) render();
}

/** Jalankan aksi tulis sekali (anti klik ganda), muat ulang, lalu beri tahu hasilnya. */
async function act(key: string, task: () => Promise<string>): Promise<void> {
  if (pending.has(key)) return;
  pending.add(key);
  render();
  let text: string;
  try {
    text = await task();
    await reload();
  } catch (error) {
    text = handleError(error);
  }
  pending.delete(key);
  render();
  toast(text);
}

async function runCommand(actuator: Actuator, body: { on: boolean; volume?: number; track?: number }): Promise<void> {
  const target = coopId;
  await act(`cmd:${target}:${actuator}`, async () => {
    let command: Command = (await api.sendCommand(target, actuator, body)).command;
    for (let i = 0; i < 35 && me && (command.status === 'pending' || command.status === 'sent'); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      command = (await api.command(command.id)).command;
    }
    if (command.status === 'done') return 'Perangkat menjalankan perintah.';
    if (command.status === 'failed') return `Perangkat gagal: ${command.error ?? 'tanpa keterangan'}`;
    return 'Perangkat tidak merespons. Periksa daya dan Wi-Fi.';
  });
}

/* ---------- formulir ---------- */

async function save(kind: string, data: FormData): Promise<{ done: string; next: Modal | null }> {
  const text = (name: string) => String(data.get(name) ?? '').trim();
  const secret = (name: string) => String(data.get(name) ?? '');
  let next: Modal | null = null;

  if (kind === 'password') {
    await api.changePassword(secret('current'), secret('next'));
    return { done: 'Kata sandi diganti.', next };
  }
  if (modal?.type === 'user') {
    const id = modal.id;
    const base = { name: text('name'), phone: text('phone'), role: text('role') as User['role'] };
    const password = secret('password');
    if (id) {
      // role hanya dikirim bila berubah: server mencabut sesi setiap kali role dikirim
      const changed = users.find((u) => u.id === id)?.role !== base.role;
      await api.admin.updateUser(id, { name: base.name, phone: base.phone, ...(changed && { role: base.role }), ...(password && { password }) });
    } else {
      await api.admin.createUser({ ...base, email: text('email'), password });
    }
  } else if (modal?.type === 'coop') {
    const body = { name: text('name'), location: text('location'), flockCount: parseFlockCount(text('flockCount')) };
    if (modal.id) await api.admin.updateCoop(modal.id, { ...body, status: text('status') as Coop['status'] });
    else await api.admin.createCoop(body);
  } else if (modal?.type === 'members') {
    await api.admin.setMembers(modal.id, data.getAll('userIds').map(String));
  } else if (modal?.type === 'device') {
    const body = { name: text('name'), coopId: text('coopId') };
    if (modal.id) {
      await api.admin.updateDevice(modal.id, body);
    } else {
      const { apiKey } = await api.admin.createDevice({ ...body, type: 'esp' });
      if (apiKey) next = { type: 'key', key: apiKey };
    }
  }
  return { done: 'Tersimpan.', next };
}

async function submit(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const kind = form.dataset.form ?? '';
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button?.disabled) return;

  if (kind === 'volume') {
    const volume = Number(data.get('volume'));
    (document.activeElement as HTMLElement | null)?.blur();
    await runCommand('music', { on: dashboards.get(coopId)?.actuators.music.on ?? false, volume });
    return;
  }

  if (button) button.disabled = true;
  try {
    if (kind === 'login') {
      me = (await api.login(String(data.get('email')).trim(), String(data.get('password')))).user;
      formError = '';
      if (me.role === 'admin') await reload();
      render();
      return;
    }
    const { done, next } = await save(kind, data);
    modal = next;
    formError = '';
    await reload();
    render();
    toast(done);
  } catch (error) {
    // salah sandi juga 401: tampilkan pesannya, jangan keluarkan sesi
    formError = error instanceof ApiError && error.code === 'invalid_credentials' ? error.message : handleError(error);
    // isian dipertahankan: tampilkan pesan tanpa menggambar ulang formulir
    const box = form.querySelector('.form-error');
    if (button) button.disabled = false;
    if (!form.isConnected || !me && kind !== 'login') render();
    else if (box) box.outerHTML = errorBox(formError);
    else form.querySelector('.modal-actions')?.insertAdjacentHTML('beforebegin', errorBox(formError));
  }
}

app.addEventListener('submit', (event) => {
  event.preventDefault();
  void submit(event.target as HTMLFormElement);
});

const OPENERS: Record<string, Modal['type']> = {
  'new-user': 'user', 'edit-user': 'user', 'new-coop': 'coop', 'edit-coop': 'coop', members: 'members', 'new-device': 'device', 'edit-device': 'device',
};

app.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  if (target.closest('[data-page]')) { moreOpen = false; return; }
  const el = target.closest<HTMLElement>('[data-action]');
  if (!el) return;
  const action = el.dataset.action!;
  const id = el.dataset.id ?? '';

  if (action === 'close-modal') {
    if (el.classList.contains('modal-backdrop') && target !== el) return;
    modal = null; formError = ''; render();
  } else if (action in OPENERS) {
    modal = { type: OPENERS[action], id: id || null } as Modal;
    formError = ''; render();
    app.querySelector<HTMLInputElement>('.modal input')?.focus();
  } else if (action === 'more') {
    moreOpen = !moreOpen; render();
  } else if (action === 'theme') {
    setTheme(id as ThemeChoice);
  } else if (action === 'cycle-theme') {
    setTheme(resolveTheme(theme) === 'night' ? 'aurora' : 'night');
  } else if (action === 'user-role') {
    userRole = id; render();
  } else if (action === 'copy-key') {
    const input = app.querySelector<HTMLInputElement>('#api-key')!;
    try {
      await navigator.clipboard.writeText(input.value);
      toast('Kunci disalin.');
    } catch {
      input.select();
      toast('Tekan Ctrl+C untuk menyalin.');
    }
  } else if (action === 'toggle-user') {
    const user = users.find((u) => u.id === id);
    if (!user || (user.active && !window.confirm(`Nonaktifkan ${user.name}?`))) return;
    await act(`toggle-user:${id}`, async () => { await api.admin.updateUser(id, { active: !user.active }); return 'Status pengguna diperbarui.'; });
  } else if (action === 'rotate-key') {
    if (!window.confirm('Buat kunci baru? Kunci lama langsung tidak berlaku dan ESP32 harus di-flash ulang.')) return;
    await act(`rotate-key:${id}`, async () => { modal = { type: 'key', key: (await api.admin.rotateKey(id)).apiKey }; return 'Kunci baru dibuat.'; });
  } else if (action === 'revoke-key') {
    if (!window.confirm('Cabut kunci? Perangkat tidak bisa mengirim data sampai diberi kunci baru.')) return;
    await act(`revoke-key:${id}`, async () => { await api.admin.updateDevice(id, { revokeKey: true }); return 'Kunci dicabut.'; });
  } else if (action === 'command') {
    const found = ACTUATORS.find((a) => a.id === id);
    const dashboard = dashboards.get(coopId);
    if (found && dashboard) await runCommand(found.id, { on: !dashboard.actuators[found.key].on });
  } else if (action === 'exit') {
    try {
      await api.logout();
    } catch (error) {
      toast(message(error));
      return;
    }
    endSession();
    render();
  }
});

app.addEventListener('input', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id !== 'user-search') return;
  userSearch = input.value;
  const pos = input.selectionStart;
  render();
  const next = app.querySelector<HTMLInputElement>('#user-search');
  next?.focus();
  next?.setSelectionRange(pos, pos);
});

app.addEventListener('change', async (event) => {
  const picker = event.target as HTMLSelectElement;
  if (picker.id === 'music-track') {
    picker.blur();
    await runCommand('music', { on: dashboards.get(coopId)?.actuators.music.on ?? false, track: Number(picker.value) });
    return;
  }
  if (picker.id !== 'coop-picker') return;
  coopId = picker.value;
  history = [];
  picker.blur();
  await reload();
  render();
});

window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || (!modal && !moreOpen)) return;
  modal = null; moreOpen = false; formError = '';
  render();
});

window.addEventListener('hashchange', async () => {
  formError = ''; modal = null; moreOpen = false;
  render();
  app.querySelector<HTMLElement>('#page-title')?.focus({ preventScroll: true });
  if (cur() === 'riwayat' && me?.role === 'admin') {
    await reload();
    render();
  }
});

render();
try {
  me = (await api.me()).user;
  if (me.role === 'admin') await reload();
} catch (error) {
  if (!(error instanceof ApiError && error.status === 401)) formError = message(error);
}
booting = false;
render();
setInterval(() => void refresh(), 10_000);
