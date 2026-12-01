import {
  acknowledgeAlert,
  addUser,
  allActuatorsOff,
  buildWeeklyTrend,
  closeModal,
  countActiveActuators,
  createAdminState,
  enterAsAdmin,
  exitSession,
  filterUsers,
  getEnvironmentModel,
  getSelectedHistory,
  getTimeTheme,
  historyMonthGrid,
  markAllNotificationsRead,
  markNotificationRead,
  normalizeAdminPage,
  openModal,
  resetAdminDemo,
  resolveTheme,
  setCoopFilter,
  selectHistoryDate,
  setHistoryMonth,
  setMusicVolume,
  setRuleValue,
  setThemePreference,
  setUserRoleFilter,
  setUserSearch,
  shiftHistoryMonth,
  summarize,
  toggleActuator,
  toggleCamera,
  toggleDeviceState,
  toggleRule,
  toggleTheme,
  toggleUserActive,
  unreadNotificationCount,
  updateUser,
} from './state.ts';
import type { AdminModal, AdminState } from './state.ts';

type HistoryDay = AdminState['sensorHistory'][number];
interface NavItem { id: string; label: string; icon: string; title: string; lede: string }

const app = document.querySelector<HTMLElement>('#app')!;
const liveAnnouncer = document.querySelector<HTMLElement>('#live-announcer');
let state = createAdminState();
let formError: string | null = null;

/* ---------- ikon ---------- */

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
  search: '<circle cx="11" cy="11" r="7"/><path d="m16.6 16.6 4 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11.2v5M12 7.9h.01"/>',
  warn: '<path d="M12 3.2 2.8 19.8h18.4L12 3.2Z"/><path d="M12 9.6v4.2M12 17.1h.01"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="2.4"/><path d="M10 3.2v3.6M14 3.2v3.6M10 17.2v3.6M14 17.2v3.6M3.2 10h3.6M3.2 14h3.6M17.2 10h3.6M17.2 14h3.6"/>',
  activity: '<path d="M3 12h3.6l2.6-6.6L13 18.6 15.6 12H21"/>',
  logout: '<path d="M10 20.5H5V3.5h5"/><path d="M15.5 15.8 20 12l-4.5-3.8M20 12H9.4"/>',
  plus: '<path d="M12 5.2v13.6M5.2 12h13.6"/>',
  check: '<path d="m5 12.8 4.6 4.6L19 7"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7"/>',
  moon: '<path d="M20 14.4A8.4 8.4 0 0 1 9.6 4a8.6 8.6 0 1 0 10.4 10.4Z"/>',
  up: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  down: '<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/>',
  bell: '<path d="M18 15.6V10a6 6 0 1 0-12 0v5.6L4.4 18h15.2L18 15.6Z"/><path d="M10.4 21h3.2"/>',
  shield: '<path d="M12 2.8 4.6 6v6c0 4.6 3.1 7.8 7.4 9.2 4.3-1.4 7.4-4.6 7.4-9.2V6L12 2.8Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
  water: '<path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z"/><path d="M9.4 15a2.6 2.6 0 0 0 2.6 2.6"/>',
  light: '<path d="M9.4 18.2h5.2M10.4 20.8h3.2M8.6 14.6a6.6 6.6 0 1 1 6.8 0c-.9.7-1.2 1.4-1.4 2.4h-4c-.2-1-.5-1.7-1.4-2.4Z"/>',
  music: '<path d="M9.4 17.6V5.2l11-2v12"/><circle cx="6.6" cy="17.8" r="2.8"/><circle cx="17.6" cy="15.6" r="2.8"/>',
  power: '<path d="M12 3v9"/><path d="M6.4 6.4a8 8 0 1 0 11.2 0"/>',
  calendar: '<rect x="3.2" y="4.8" width="17.6" height="16" rx="3"/><path d="M8 2.8v4M16 2.8v4M3.2 10h17.6"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
  thermo: '<path d="M14 14.6V5a2 2 0 1 0-4 0v9.6a4 4 0 1 0 4 0Z"/><path d="M12 17.4v-5"/>',
  drop: '<path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z"/>',
  chart: '<path d="M4 20V9M9.4 20V4.6M14.8 20v-7.4M20.2 20v-11"/>',
  'chart-line': '<path d="M3.4 16.4 8 11l3.6 3.2 5-6.4 4 3.2"/><path d="M3.4 20.4h17.2"/>',
  trend: '<path d="M3.4 17.6 9 12l3.4 3 4.6-5.6 3.6 2.8"/><path d="M16.6 8.2h4v4"/>',
  'chevron-l': '<path d="M14.5 6 8.5 12l6 6"/>',
  'chevron-r': '<path d="M9.5 6l6 6-6 6"/>',
};

const TYPE_ICON: Record<string, string> = { esp: 'chip', sensor: 'activity', actuator: 'sliders', camera: 'camera' };

/* Bottom bar di HP: 4 menu utama + "Lainnya" (sisanya di sheet). */
const BOTTOM_IDS = ['dashboard', 'users', 'coops', 'control'];
const BOTTOM_MORE = ['riwayat', 'notifications', 'rules', 'cameras', 'logs', 'settings'];

function icon(name: string, cls = ''): string {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.info}</svg>`;
}

/* ---------- halaman ---------- */

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid', title: 'Dashboard', lede: 'Ringkasan seluruh kandang, perangkat, dan pengguna dalam satu tampilan.' },
  { id: 'riwayat', label: 'Riwayat', icon: 'calendar', title: 'Riwayat sensor', lede: 'Pilih tanggal untuk melihat catatan pembacaan sensor dan grafik harian.' },
  { id: 'users', label: 'Pengguna', icon: 'users', title: 'Pengguna', lede: 'Kelola akun pengguna dan admin, peran, serta kandang yang mereka pantau.' },
  { id: 'coops', label: 'Kandang', icon: 'coop', title: 'Kandang & perangkat', lede: 'Data induk kandang, node ESP, sensor, dan aktuator yang terdaftar.' },
  { id: 'control', label: 'Kontrol', icon: 'power', title: 'Kontrol perangkat', lede: 'Nyalakan atau matikan valve air, lampu kandang, dan musik langsung dari panel admin.' },
  { id: 'notifications', label: 'Notifikasi', icon: 'bell', title: 'Notifikasi', lede: 'Pemberitahuan kandang yang juga tampil di panel pengguna.' },
  { id: 'rules', label: 'Aturan', icon: 'sliders', title: 'Aturan & otomasi', lede: 'Ambang sensor, jadwal aktuator, dan notifikasi yang dibaca panel pengguna.' },
  { id: 'cameras', label: 'Kamera', icon: 'camera', title: 'Kamera kandang', lede: 'Sumber stream yang terdaftar. Stream langsung belum aktif di kedua panel.' },
  { id: 'logs', label: 'Log', icon: 'logs', title: 'Log aktivitas', lede: 'Jejak setiap perubahan konfigurasi yang dilakukan admin.' },
  { id: 'settings', label: 'Pengaturan', icon: 'gear', title: 'Pengaturan', lede: 'Profil admin, mode data, dan status sistem.' },
];

const cur = () => normalizeAdminPage(window.location.hash.replace(/^#\/?/, ''));
const coopName = (id: string | null) => state.coops.find((c) => c.id === id)?.name || 'Tanpa kandang';
const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');
const THEME_LABEL: Record<string, string> = { aurora: 'Terang', sore: 'Sore', night: 'Gelap' };

/* ---------- tema: preferensi tersimpan (sama seperti panel pengguna) ---------- */

const THEME_KEY = 'smart-poultry-admin-theme-v1';
const storage = (() => { try { return window.localStorage; } catch { return null; } })();

function loadThemePreference() {
  try {
    const saved = storage?.getItem(THEME_KEY);
    const savedTheme = storage?.getItem(`${THEME_KEY}-mode`);
    const theme = savedTheme === 'night' || savedTheme === 'aurora' || savedTheme === 'sore' ? savedTheme : null;
    if (saved === 'auto' || saved === 'manual') return { preference: saved, theme };
    if (theme) return { preference: 'manual', theme };
  } catch { /* penyimpanan tidak tersedia */ }
  return { preference: null, theme: null };
}

function saveThemePreference() {
  try {
    storage?.setItem(THEME_KEY, state.themePreference);
    storage?.setItem(`${THEME_KEY}-mode`, state.theme);
  } catch { /* abaikan */ }
}

/* ---------- jam lokal + zona waktu (cermin panel pengguna) ---------- */

function localTimeZoneLabel(date: Date): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const indonesiaZones: Record<string, string> = {
      'Asia/Jakarta': 'WIB',
      'Asia/Pontianak': 'WIB',
      'Asia/Makassar': 'WITA',
      'Asia/Jayapura': 'WIT',
    };
    if (indonesiaZones[zone]) return indonesiaZones[zone];
    return new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value || '';
  } catch {
    return '';
  }
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function clockLabel(date = new Date()) {
  return `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

function timeReadout() {
  const now = new Date();
  const theme = getTimeTheme(now, 'auto');
  const zone = localTimeZoneLabel(now);
  return `<div class="clock-block" aria-label="Waktu lokal ${clockLabel(now)} ${zone}, periode ${theme.periodLabel}">
    <time class="clock-time" id="admin-clock" datetime="${now.toISOString()}">${clockLabel(now)}</time>
    ${zone ? `<span class="clock-zone">${zone}</span>` : ''}
    <span class="clock-period" data-period="${theme.period}">${theme.periodLabel}</span>
  </div>`;
}

function tickClock() {
  const now = new Date();
  const el = document.querySelector<HTMLTimeElement>('#admin-clock');
  if (!el) return;
  el.textContent = clockLabel(now);
  el.dateTime = now.toISOString();
}

function head(title: string, detail: string, extra = ''): string {
  return `<div class="card-head"><div><h2>${title}</h2>${detail ? `<p>${detail}</p>` : ''}</div>${extra}</div>`;
}

const link = (text: string, href: string, page: string) => `<a class="card-link" href="${href}" data-page="${page}">${text}${icon('arrow')}</a>`;

const empty = (title: string, detail: string, iconName = 'info') =>
  `<div class="empty"><span class="empty-icon">${icon(iconName)}</span><h3>${title}</h3><p>${detail}</p></div>`;

const CHIP: Record<string, [string, string]> = { online: ['ok', 'Online'], offline: ['bad', 'Offline'], warning: ['warn', 'Perlu cek'], aktif: ['ok', 'Aktif'], nonaktif: ['neutral', 'Nonaktif'] };
const chip = (s: string) => { const [t, l] = CHIP[s] || ['neutral', s]; return `<span class="chip chip--${t}">${l}</span>`; };

/* ---------- sparkline & ring ---------- */

function spark(values: number[], color: string, idx = 0): string {
  const w = 78, h = 27, min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [(i * w) / (values.length - 1), h - 3 - ((v - min) / span) * (h - 9)]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const id = `sg${idx}${values.length}${Math.round(min * 31 + max * 17)}`;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" style="--i:${idx}" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity=".30"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <polygon points="0,${h} ${line} ${w},${h}" fill="url(#${id})"/>
    <polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function ring(online: number, warning: number, offline: number, size = 104): string {
  const total = online + warning + offline || 1;
  const R = size / 2 - 8, C = 2 * Math.PI * R, c = size / 2;
  const seg: [number, string][] = [[online, 'var(--fresh)'], [warning, 'var(--gold)'], [offline, 'var(--orange)']];
  let off = 0;
  const arcs = seg.filter(([n]) => n > 0).map(([n, col], i) => {
    const len = (n / total) * C;
    const el = `<circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="${col}" stroke-width="8"
      stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"
      stroke-linecap="round" transform="rotate(-90 ${c} ${c})"
      style="animation: ring-in 900ms cubic-bezier(.32,.72,0,1) ${i * 140}ms both"/>`;
    off += len;
    return el;
  }).join('');
  return `<div class="hero-ring-wrap">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <style>@keyframes ring-in{from{stroke-dasharray:0 ${C.toFixed(2)}}}</style>
      <circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="8"/>
      ${arcs}
    </svg>
    <div class="hero-ring-center"><b>${Math.round((online / total) * 100)}%</b><span>sehat</span></div>
  </div>`;
}

/* ---------- gerbang (tidak dipakai lagi) ---------- */

/* ---------- lingkungan kandang (data yang sama dengan panel pengguna) ---------- */

function environmentPill(text: string, tone: string): string {
  return `<span class="env-pill env-pill--${tone}"><i></i>${text}</span>`;
}

const TEMP_TONE: Record<string, [string, string]> = { ok: ['ok', 'Dalam batas'], high: ['warn', 'Di atas batas'], low: ['warn', 'Di bawah batas'], off: ['neutral', 'Aturan mati'] };
const HUM_TONE: Record<string, [string, string]> = { ok: ['ok', 'Dalam batas'], high: ['warn', 'Di atas batas'], low: ['warn', 'Di bawah batas'], off: ['neutral', 'Aturan mati'] };

function renderEnvironment() {
  const e = getEnvironmentModel(state);
  const [tempTone, tempText] = TEMP_TONE[e.temperatureState] || TEMP_TONE.off;
  const [humTone, humText] = HUM_TONE[e.humidityState] || HUM_TONE.off;

  // Riwayat hari terpilih: memberi konteks tren, bukan cuma satu angka.
  const sel = getSelectedHistory(state);
  const tail = sel.readings.slice(-14);
  const tSeries = tail.map((r) => r.temperatureC);
  const hSeries = tail.map((r) => r.humidityPercent);
  const fSeries = tail.map((r) => r.feedLevelPercent);

  // Bar skala: posisi pembacaan di dalam rentang nyaman, biar terbaca "seberapa
  // dekat ke batas" tanpa harus membandingkan angka.
  const scale = (value: number, min: number, max: number) => {
    const pos = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
    return `<div class="env-scale" role="img" aria-label="Posisi ${value} dalam rentang ${min} sampai ${max}"><i style="left:${pos}%"></i></div>`;
  };

  return `<section class="card env-card rise" style="--i:4">
    ${head('Lingkungan kandang', 'Pembacaan sensor yang juga tampil di panel pengguna.', link('Atur ambang', '#/rules', 'rules'))}
    <div class="env-grid">
      <div class="env-main">
        <div class="env-reading">
          <span class="env-kicker">${icon('activity')}Suhu kandang</span>
          <div class="env-value"><b>${e.temperatureC}</b><small>°C</small></div>
          <div class="env-meta">${environmentPill(tempText, tempTone)}<span class="env-range">${e.temperatureRange}</span></div>
          ${scale(e.temperatureC, 24, 32)}
        </div>
        <div class="env-divider" aria-hidden="true"></div>
        <div class="env-reading">
          <span class="env-kicker">${icon('water')}Kelembapan</span>
          <div class="env-value"><b>${e.humidityPercent}</b><small>%</small></div>
          <div class="env-meta">${environmentPill(humText, humTone)}<span class="env-range">${e.humidityRange}</span></div>
          ${scale(e.humidityPercent, 55, 75)}
        </div>
      </div>
      <div class="env-side">
        <div class="env-feed">
          <span class="env-kicker">${icon('activity')}Pakan</span>
          <div class="env-value env-value--sm"><b>${e.feedLevelPercent}</b><small>%</small></div>
          <div class="env-meta">${environmentPill(e.feedLabel, e.feedAvailable ? 'ok' : 'warn')}</div>
          <div class="env-meter" role="img" aria-label="Level pakan ${e.feedLevelPercent}%">
            <i style="width:${e.feedLevelPercent}%"></i>
          </div>
          <span class="env-range">Level ${e.feedLevelPercent}%</span>
        </div>
      </div>
    </div>
    <div class="env-trends">
      <div class="env-trend">
        <span class="env-trend-label">Suhu 14 jam</span>
        ${spark(tSeries, 'var(--orange)', 91)}
      </div>
      <div class="env-trend">
        <span class="env-trend-label">RH 14 jam</span>
        ${spark(hSeries, 'var(--cyan)', 92)}
      </div>
      <div class="env-trend">
        <span class="env-trend-label">Pakan 14 jam</span>
        ${spark(fSeries, 'var(--violet)', 93)}
      </div>
    </div>
  </section>`;
}

/* ---------- dashboard ---------- */

/* ---------- tren mingguan (bar chart dashboard) ---------- */

function renderWeeklyTrend() {
  const week = buildWeeklyTrend(state);
  const labels = week.map((d) => d.label);
  const temps = week.map((d) => d.tAvg);
  const feed = week.map((d) => d.fAvg);
  const rule = state.rules;

  const avg = (arr: number[]) => Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1));
  const hotDays = week.filter((d) => d.tAvg > rule.temperature.max).length;
  const lowFeedDays = week.filter((d) => d.fAvg < 35).length;
  const healthyDays = week.filter((d) => d.healthy).length;

  return `<section class="card rise" style="--i:4">
    ${head('Tren tujuh hari', `Rata-rata harian dari ${week.length} hari terakhir. ${healthyDays} hari dalam batas.`)}
    <div class="stat-grid stat-grid--3">
      <div class="stat-tile" style="--tone:var(--orange)">
        <span class="stat-icon">${icon('thermo')}</span>
        <span class="stat-label">Suhu rata-rata</span>
        <b class="stat-value">${avg(temps)}<small>°C</small></b>
        <span class="stat-sub">${hotDays ? `${hotDays} hari di atas ${rule.temperature.max} °C` : 'Semua hari dalam ambang'}</span>
      </div>
      <div class="stat-tile" style="--tone:var(--mint)">
        <span class="stat-icon">${icon('activity')}</span>
        <span class="stat-label">Level pakan</span>
        <b class="stat-value">${avg(feed)}<small>%</small></b>
        <span class="stat-sub">${lowFeedDays ? `${lowFeedDays} hari menipis` : 'Stok aman sepekan'}</span>
      </div>
      <div class="stat-tile" style="--tone:var(--violet)">
        <span class="stat-icon">${icon('check')}</span>
        <span class="stat-label">Hari sehat</span>
        <b class="stat-value">${healthyDays}<small>/${week.length}</small></b>
        <span class="stat-sub">Suhu, RH, dan pakan dalam batas</span>
      </div>
    </div>
    <div class="riwayat-grid" style="margin-top:14px">
      <div>
        <span class="chart-caption">Suhu rata-rata harian</span>
        ${barChart(temps, labels, {
          unit: '°', tone: 'var(--orange)', id: 'week-temp', height: 170,
          threshold: rule.temperature.max,
          statusOf: (v: number) => (v > rule.temperature.max || v < rule.temperature.min ? 'warn' : 'ok'),
        })}
      </div>
      <div>
        <span class="chart-caption">Level pakan harian</span>
        ${barChart(feed, labels, {
          unit: '%', tone: 'var(--mint)', id: 'week-feed', base: 0, height: 170,
          statusOf: (v: number) => (v < 35 ? 'warn' : 'ok'),
        })}
      </div>
    </div>
  </section>`;
}

function renderDashboard() {
  const s = summarize(state);
  const open = state.alerts.filter((a) => !a.acknowledged);

  const kpi = [
    { label: 'Total kandang', value: s.totalCoops, note: `${s.activeCoops} aktif · ${s.flockTotal} ekor`, tone: 'var(--violet)', bg: 'var(--violet-tint)', icon: 'coop', series: [3, 3, 2, 3, 3, 3], delta: '+1', dir: 'up' },
    { label: 'Perangkat online', value: `${s.online}<small>/${s.totalDevices}</small>`, note: `${s.warning} perlu dicek · ${s.offline} offline`, tone: 'var(--mint)', bg: 'var(--mint-tint)', icon: 'chip', series: [2, 3, 3, 4, 3, s.online], delta: `${s.offline} mati`, dir: s.offline > 0 ? 'down' : 'flat' },
    { label: 'Pengguna aktif', value: `${s.activeUsers}<small>/${s.totalUsers}</small>`, note: 'Termasuk akun admin', tone: 'var(--cyan)', bg: 'var(--cyan-tint)', icon: 'users', series: [1, 2, 2, 3, 3, s.activeUsers], delta: `${s.totalUsers - s.activeUsers} nonaktif`, dir: 'flat' },
    { label: 'Alert terbuka', value: s.openAlerts, note: 'Belum ditandai dibaca', tone: 'var(--rose)', bg: 'var(--rose-tint)', icon: 'warn', series: [5, 4, 4, 3, 3, s.openAlerts], delta: 'turun', dir: 'down' },
  ];

  const kpiCards = kpi.map((k, i) => `<article class="kpi rise" style="--i:${i + 1};--tone:${k.tone};--tone-bg:${k.bg}">
    <div class="kpi-head">
      <span class="kpi-icon">${icon(k.icon)}</span>
      <span class="kpi-delta${k.dir === 'down' ? ' is-down' : k.dir === 'flat' ? ' is-flat' : ''}">${k.dir === 'up' ? icon('up') : k.dir === 'down' ? icon('down') : ''}${k.delta}</span>
    </div>
    <span class="kpi-label">${k.label}</span>
    <div class="kpi-value">${k.value}</div>
    <div class="kpi-foot"><span class="kpi-note">${k.note}</span>${spark(k.series, k.tone, i)}</div>
  </article>`).join('');

  const coopCards = state.coops.map((c) => {
    const dev = state.devices.filter((d) => d.coopId === c.id);
    const on = dev.filter((d) => d.status === 'online').length;
    const pct = dev.length ? Math.round((on / dev.length) * 100) : 0;
    return `<article class="coop">
      <div class="coop-top"><div><h3>${c.name}</h3><p>${c.location}</p></div>${chip(c.status)}</div>
      <div class="coop-stats">
        <div class="coop-stat"><b>${c.flockCount}</b><span>ekor</span></div>
        <div class="coop-stat"><b>${on}/${dev.length}</b><span>online</span></div>
        <div class="coop-stat"><b>${state.users.filter((u) => u.coopId === c.id).length}</b><span>user</span></div>
      </div>
      <div class="meter" role="img" aria-label="${pct}% perangkat online"><i style="width:${pct}%"></i></div>
    </article>`;
  }).join('');

  const devRows = state.devices.slice(0, 5).map((d) => `<div class="row">
    <span class="row-icon">${icon(TYPE_ICON[d.type] || 'chip')}</span>
    <span class="row-copy"><strong>${d.name}</strong><small>${coopName(d.coopId)} · ${d.lastHeartbeat}</small></span>
    ${chip(d.status)}
  </div>`).join('');

  const alerts = open.length
    ? `<div class="alert-list">${open.map((a) => `<div class="alert is-unread">
        <span class="alert-dot is-${a.level}">${icon(a.level === 'info' ? 'info' : a.level === 'kritis' ? 'warn' : 'bell')}</span>
        <div class="alert-body">
          <strong>${a.title}</strong><p>${a.detail}</p>
          <div class="alert-meta"><span>${a.time}</span><span>·</span><span>${coopName(a.coopId)}</span>
            <button class="btn btn--sm" type="button" data-action="ack-alert" data-alert-id="${a.id}">Tandai dibaca</button>
          </div>
        </div>
      </div>`).join('')}</div>`
    : empty('Tidak ada alert terbuka', 'Semua peringatan sudah ditandai dibaca.', 'check');

  const tl = state.auditLog.slice(0, 5).map((e) => `<div class="tl-row">
    <span class="tl-node"></span>
    <div class="tl-copy"><strong>${e.action}</strong><small>${e.target} · ${e.actor}</small></div>
    <time>${e.time}</time>
  </div>`).join('');

  return `<div class="stack">
    <section class="hero rise" style="--i:0">
      <div>
        <span class="hero-eyebrow">${icon('activity')}Ringkasan operasional</span>
        <h1 id="page-title" tabindex="-1">Semua kandang terkendali.</h1>
        <p class="hero-sub">${s.totalDevices} perangkat terdaftar di ${s.totalCoops} kandang, ${s.activeUsers} pengguna aktif, dan ${s.openAlerts} alert menunggu tindakan.</p>
        <div class="hero-stats">
          <span class="hero-stat"><b>${s.flockTotal}</b> ekor tercatat</span>
          <span class="hero-stat"><b>${s.online}/${s.totalDevices}</b> perangkat online</span>
          <span class="hero-stat"><b>${s.openAlerts}</b> alert terbuka</span>
        </div>
      </div>
      <div class="hero-ring">${ring(s.online, s.warning, s.offline)}</div>
    </section>

    <div class="kpi-grid">${kpiCards}</div>

    <div class="duo-eq rise" style="--i:4">
      ${calendarCard()}
      ${renderEnvironment()}
    </div>

    ${renderWeeklyTrend()}

    <div class="duo rise" style="--i:5">
      <section class="card">
        ${head('Kandang terdaftar', 'Populasi dan kesehatan perangkat tiap kandang.', link('Kelola', '#/coops', 'coops'))}
        <div class="coop-grid">${coopCards}</div>
      </section>
      <section class="card">
        ${head('Kesehatan perangkat', `${s.totalDevices} perangkat terdaftar.`)}
        <div class="health-bar" role="img" aria-label="${s.online} online, ${s.warning} perlu cek, ${s.offline} offline">
          <i class="is-ok" style="flex:${s.online || 0.0001}"></i>
          <i class="is-warn" style="flex:${s.warning || 0.0001}"></i>
          <i class="is-bad" style="flex:${s.offline || 0.0001}"></i>
        </div>
        <div class="legend">
          <div class="legend-row"><i style="background:var(--ok-dot)"></i><span>Online</span><b>${s.online}</b></div>
          <div class="legend-row"><i style="background:var(--warn-dot)"></i><span>Perlu cek</span><b>${s.warning}</b></div>
          <div class="legend-row"><i style="background:var(--bad-dot)"></i><span>Offline</span><b>${s.offline}</b></div>
        </div>
      </section>
    </div>

    <div class="duo-eq rise" style="--i:6">
      <section class="card">
        ${head('Status perangkat', 'Lima perangkat terakhir yang melapor.', link('Lihat semua', '#/coops', 'coops'))}
        <div class="row-list">${devRows}</div>
      </section>
      <section class="card">
        ${head('Alert terbuka', `${open.length} perlu tindakan.`)}
        ${alerts}
      </section>
    </div>

    <section class="card rise" style="--i:7">
      ${head('Aktivitas admin', 'Perubahan konfigurasi terakhir.', link('Buka log', '#/logs', 'logs'))}
      <div class="duo-eq" style="gap:22px">
        <div class="timeline">${tl}</div>
        <div class="audit-summary">
          <div class="audit-stat"><b>${state.auditLog.length}</b><span>total catatan</span></div>
          <div class="audit-stat"><b>${new Set(state.auditLog.map((e) => e.actor)).size}</b><span>aktor berbeda</span></div>
          <div class="audit-stat"><b>${Object.values(state.rules).filter((r) => r.enabled).length}/${Object.keys(state.rules).length}</b><span>aturan aktif</span></div>
          <div class="audit-stat"><b>${state.auditLog.filter((e) => e.time >= '09:00').length}</b><span>catatan hari ini</span></div>
          <div class="audit-stat"><b>${state.auditLog[0]?.time ?? '—'}</b><span>terakhir tercatat</span></div>
          <div class="audit-stat"><b>${state.auditLog.filter((e) => e.actor === 'Sistem').length}</b><span>oleh sistem</span></div>
        </div>
      </div>
    </section>
  </div>`;
}


/* ---------- kalender sensor ---------- */

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const DOW = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/* ---------- status harian: ikon ekspresif per kondisi ---------- */

/**
 * Setiap hari dipetakan ke satu status yang punya ikon wajah sendiri,
 * meniru pola kalender absensi: kondisi terbaca dari ekspresi, bukan cuma
 * warna titik. Urutan prioritas dipilih agar masalah paling berat menang.
 */
const DAY_STATUS: Record<string, { label: string; tip: string; tone: string }> = {
  ideal:  { label: 'Ideal',        tip: 'Semua sensor dalam rentang nyaman', tone: 'ok' },
  panas:  { label: 'Panas',        tip: 'Suhu di atas ambang nyaman',        tone: 'warn' },
  dingin: { label: 'Dingin',       tip: 'Suhu di bawah ambang nyaman',       tone: 'cool' },
  lembap: { label: 'Lembap',       tip: 'Kelembapan di atas ambang',         tone: 'cool' },
  kering: { label: 'Kering',       tip: 'Kelembapan di bawah rentang ideal', tone: 'warn' },
  pakan:  { label: 'Pakan tipis',  tip: 'Level pakan perlu diisi',           tone: 'bad' },
  kosong: { label: 'Tanpa data',   tip: 'Belum ada pembacaan',               tone: 'none' },
};

function dayStatus(rec: HistoryDay | null | undefined): string {
  if (!rec) return 'kosong';
  if (rec.fAvg < 35) return 'pakan';
  if (rec.tAvg > 30) return 'panas';
  if (rec.tAvg < 26) return 'dingin';
  if (rec.hAvg > 72) return 'lembap';
  if (rec.hAvg < 60) return 'kering';
  return 'ideal';
}

/**
 * Wajah status kalender.
 *
 * Satu sistem untuk ketujuh status supaya terasa satu keluarga:
 *   • mata   — selalu 2 bentuk simetris, hanya kemiringan/bukaan yang beda
 *   • mulut  — selalu satu lengkung, arah & kedalaman menyatakan sentimen
 *   • aksen  — opsional, hanya untuk status yang butuh penanda fisik
 *     (keringat = panas, tetes = lembap, garis = kering)
 *
 * Semua fitur memakai warna putih di atas lingkaran bergradasi, dengan
 * stroke 2 agar tetap terbaca di 34px.
 */
function dayFace(status: string, size = 30, uid = ''): string {
  // ID gradasi harus unik per instance — kalau tidak, sel ke-2 dst. memakai
  // definisi milik sel pertama (atau ringkasan) dan warnanya bisa salah.
  const gid = `g-${status}${uid ? '-' + uid : ''}`;

  const S = 'stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"';

  // Mata: dua bentuk identik, dicerminkan. h=tinggi, tilt=kemiringan.
  const eyes = (h: number, tilt = 0, w = 2.4) => {
    const cy = 10.2;
    const mk = (cx: number, dir: number) => `<path d="M${cx - w / 2} ${cy + tilt * dir}Q${cx} ${cy - h + tilt * dir} ${cx + w / 2} ${cy + tilt * dir}" ${S} stroke-width="1.9"/>`;
    return mk(8.4, -1) + mk(15.6, 1);
  };

  // Mulut: satu lengkung. depth>0 = senyum, <0 = sedih, 0 = datar.
  const mouth = (depth: number) => {
    const y = 14.4;
    return `<path d="M8.9 ${y}Q12 ${y + depth} 15.1 ${y}" ${S} stroke-width="1.9"/>`;
  };

  const face: Record<string, string> = {
    // Ideal — mata tenang, senyum penuh, pipi merona
    ideal: `${eyes(1.5)}${mouth(2.5)}
      <circle cx="6.6" cy="12.6" r="1.35" fill="currentColor" opacity=".30"/>
      <circle cx="17.4" cy="12.6" r="1.35" fill="currentColor" opacity=".30"/>`,

    // Panas — mata menyipit (mata tertutup ke atas), mulut terbuka, keringat
    panas: `${eyes(0.4, -0.9)}
      <path d="M9.6 13.9q2.4 3.2 4.8 0q-2.4 -1 -4.8 0Z" fill="currentColor" opacity=".95"/>
      <path d="M19 6.6c1.3 1.8 1.2 2.9.3 3.4-.9.4-1.7-.3-1.6-1.3.1-.8.7-1.4 1.3-2.1Z" fill="currentColor"/>`,

    // Dingin — mata bulat terbuka (kaget kedinginan), mulut kecil membulat
    dingin: `<circle cx="8.4" cy="10.1" r="1.5" fill="currentColor"/>
      <circle cx="15.6" cy="10.1" r="1.5" fill="currentColor"/>
      <ellipse cx="12" cy="15.1" rx="1.5" ry="1.9" fill="currentColor" opacity=".95"/>
      <path d="M4.2 8.6 2.9 7.4M19.8 8.6l1.3-1.2" ${S} stroke-width="1.3" opacity=".55"/>`,

    // Lembap — mata setengah (lelah), mulut bergelombang, tetes air
    lembap: `${eyes(0.7)}
      <path d="M9.2 14.6q1.4 1.5 2.8 0t2.8 0" ${S} stroke-width="1.8"/>
      <path d="M18.9 6.2c1.2 1.7 1.1 2.7.2 3.2-.9.4-1.6-.3-1.5-1.2.1-.8.7-1.3 1.3-2Z" fill="currentColor"/>`,

    // Kering — mata sipit tajam, mulut datar, garis retak di pipi
    kering: `${eyes(0.35, 1.1)}
      ${mouth(0)}
      <path d="M6 15.6l1.1 1.1-1.1 1.1M18 15.6l-1.1 1.1 1.1 1.1" ${S} stroke-width="1.2" opacity=".55"/>`,

    // Pakan tipis — mata sayu, mulut sedih, butiran pakan mengecil
    pakan: `${eyes(1.2, 0.5)}
      ${mouth(-2.2)}
      <circle cx="12" cy="6" r=".85" fill="currentColor" opacity=".5"/>
      <circle cx="9.4" cy="5.4" r=".6" fill="currentColor" opacity=".35"/>
      <circle cx="14.6" cy="5.4" r=".6" fill="currentColor" opacity=".35"/>`,

    // Kosong — mata garis putus (tidak aktif), mulut putus
    kosong: `<path d="M7.2 10.4h2.4M14.4 10.4h2.4" ${S} stroke-width="1.9"
        stroke-dasharray="1.5 1.7"/>
      <path d="M9.4 14.8h5.2" ${S} stroke-width="1.8" stroke-dasharray="1.5 1.7"/>`,
  };

  // Gradasi per status: warna atas lebih terang, bawah lebih pekat.
  // Warna dipilih agar tetap kontras di tema terang maupun gelap, dan agar
  // pasangan yang mirip tetap bisa dibedakan tanpa membaca label:
  // panas (oranye) vs kering (amber tua), dingin (biru) vs lembap (cyan).
  const grad: string[] = ({
    ideal:  ['#4FCB74', '#248F4E'],
    panas:  ['#FFA23A', '#DD6A05'],
    dingin: ['#5BB6EE', '#1668A8'],
    lembap: ['#6FD9E8', '#14909F'],
    kering: ['#F0C24B', '#B98210'],
    pakan:  ['#FF9A85', '#D94A30'],
    kosong: ['#C3CFCA', '#8B9994'],
  } as Record<string, string[]>)[status] || ['#C3CFCA', '#8B9994'];

  const base = `<circle cx="12" cy="12" r="10" fill="url(#${gid})"/>
    <circle cx="12" cy="12" r="10" fill="none" stroke="rgba(0,0,0,.12)" stroke-width=".8"/>`;

  return `<svg class="cal-face" viewBox="0 0 24 24" width="${size}" height="${size}"
    aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${grad[0]}"/>
      <stop offset="100%" stop-color="${grad[1]}"/>
    </linearGradient></defs>
    ${base}
    <g style="color:#FFFFFF">${face[status]}</g>
  </svg>`;
}

function calendarCard(compact = false) {
  const [year, month] = state.ui.historyMonth.split('-').map(Number);
  // grid dimulai Senin: geser padding
  const first = new Date(year, month - 1, 1);
  const pad = (first.getDay() + 6) % 7;
  const total = new Date(year, month, 0).getDate();
  const byKey = new Map(state.sensorHistory.map((d) => [d.key, d]));

  const cells = [];
  for (let i = 0; i < pad; i += 1) cells.push('<span class="cal-cell is-empty"></span>');
  for (let day = 1; day <= total; day += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const rec = byKey.get(key);
    const on = state.ui.historyDate === key;
    const status = dayStatus(rec);
    const meta = DAY_STATUS[status];
    const summary = rec
      ? `${rec.tAvg} °C · ${rec.hAvg}% RH · pakan ${rec.fAvg}%`
      : 'belum ada pembacaan';
    cells.push(`<button class="cal-cell is-${status}${on ? ' is-on' : ''}" type="button"
      data-action="pick-date" data-date="${key}"${on ? ' aria-current="date"' : ''}
      aria-label="${day} ${MONTH_NAMES[month - 1]} ${year}, ${meta.label}. ${summary}"
      ${rec ? '' : 'disabled'}>
      <span class="cal-face-wrap">${dayFace(status, 30, `d${day}`)}</span>
      <span class="cal-num">${day}</span>
      <span class="cal-tip" role="tooltip">${meta.label} · ${summary}</span>
    </button>`);
  }

  const sel = getSelectedHistory(state);
  const selStatus = dayStatus(sel);
  const selMeta = DAY_STATUS[selStatus];

  // Hitung sebaran status bulan ini untuk ringkasan di bawah kalender.
  const counts: Record<string, number> = Object.fromEntries(Object.keys(DAY_STATUS).map((k) => [k, 0]));
  for (let day = 1; day <= total; day += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    counts[dayStatus(byKey.get(key))] += 1;
  }
  const summaryRows = Object.entries(DAY_STATUS)
    .filter(([k]) => k !== 'kosong' && counts[k] > 0)
    .map(([k, m]) => `<div class="cal-sum-row is-${k}">
      <span class="cal-sum-face">${dayFace(k, 22, `s${k}`)}</span>
      <span class="cal-sum-label">${m.label}</span>
      <b class="cal-sum-count">${counts[k]}</b>
    </div>`).join('');

  return `<section class="card cal-card rise" style="--i:1">
    ${head('Kalender sensor', 'Pilih tanggal untuk membuka catatan harian.', compact ? '' : link('Buka riwayat', '#/riwayat', 'riwayat'))}
    <div class="cal">
      <div class="cal-head">
        <button class="cal-nav" type="button" data-action="cal-prev" aria-label="Bulan sebelumnya">${icon('chevron-l')}</button>
        <strong>${monthLabel(state.ui.historyMonth)}</strong>
        <button class="cal-nav" type="button" data-action="cal-next" aria-label="Bulan berikutnya">${icon('chevron-r')}</button>
      </div>
      <div class="cal-dow" aria-hidden="true">${DOW.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>
    <div class="cal-summary">
      <span class="cal-summary-title">Ringkasan bulan ini</span>
      <div class="cal-sum-grid">${summaryRows}</div>
    </div>
    <div class="cal-picked is-${selStatus}">
      <span class="cal-picked-icon">${dayFace(selStatus, 24, 'picked')}</span>
      <div>
        <strong>${sel.weekday}, ${sel.dateLabel}</strong>
        <small>${selMeta.label} · ${sel.tAvg} °C · ${sel.hAvg}% RH · pakan ${sel.fAvg}%</small>
      </div>
      <a class="btn btn--sm" href="#/riwayat" data-page="riwayat">Lihat grafik${icon('arrow')}</a>
    </div>
  </section>`;
}

/* ---------- grafik garis SVG ---------- */

interface ChartOpts { unit?: string; tone?: string; height?: number; id?: string }

function lineChart(series: number[], labels: string[], { unit = '', tone = 'var(--mint)', height = 190, id = 'c', floor = 1 }: ChartOpts & { floor?: number } = {}): string {
  // skala mengikuti data agar variasi terlihat (dengan padding 12%)
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const spanRaw = hi - lo || floor;
  const pad = spanRaw * 0.12;
  const min = Math.floor(lo - pad);
  const max = Math.ceil(hi + pad);
  const w = 640;
  const h = height;
  const padL = 42;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const span = max - min || 1;
  const x = (i: number) => padL + (innerW * i) / Math.max(1, series.length - 1);
  const y = (v: number) => padT + innerH - ((v - min) / span) * innerH;

  const pts = series.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const line = `M${pts.join(' L')}`;
  const area = `${line} L${x(series.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L${padL},${(padT + innerH).toFixed(1)} Z`;

  const ticks = [0, 0.5, 1].map((f) => {
    const v = min + span * f;
    const yy = y(v).toFixed(1);
    return `<line x1="${padL}" y1="${yy}" x2="${w - padR}" y2="${yy}" class="ch-grid"/>
      <text x="${padL - 8}" y="${(Number(yy) + 4).toFixed(1)}" class="ch-tick" text-anchor="end">${v.toFixed(0)}${unit}</text>`;
  }).join('');

  const step = Math.ceil(labels.length / 6);
  const xLabels = labels.map((l, i) => (i % step === 0
    ? `<text x="${x(i).toFixed(1)}" y="${h - 6}" class="ch-tick" text-anchor="middle">${l}</text>`
    : '')).join('');

  // Titik data + area tangkap hover. Tiap titik punya "band" selebar jarak antar
  // titik supaya kursor tak perlu tepat di bulatan kecil.
  const bandW = innerW / Math.max(1, series.length - 1);
  const hits = series.map((v, i) => {
    const cx = x(i);
    const bx = Math.max(padL, cx - bandW / 2);
    const bw = Math.min(w - padR - bx, bandW);
    return `<g class="ch-hit" tabindex="0" role="button"
        aria-label="${labels[i] ?? i}: ${v}${unit}"
        data-ch-index="${i}" data-ch-x="${cx.toFixed(1)}" data-ch-y="${y(v).toFixed(1)}"
        data-ch-label="${labels[i] ?? i}" data-ch-value="${v}${unit}">
        <rect x="${bx.toFixed(1)}" y="${padT}" width="${Math.max(1, bw).toFixed(1)}" height="${innerH}" fill="transparent"/>
      </g>`;
  }).join('');

  const dots = series.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.6" class="ch-dot"/>`).join('');

  return `<div class="chart-wrap" data-chart="${id}">
    <svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Grafik ${id}">
      <defs>
        <linearGradient id="grad-${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${tone}" stop-opacity=".34"/>
          <stop offset="100%" stop-color="${tone}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${ticks}
      <path d="${area}" fill="url(#grad-${id})"/>
      <path d="${line}" fill="none" stroke="${tone}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${xLabels}
      <line class="ch-cursor" x1="0" y1="${padT}" x2="0" y2="${padT + innerH}" />
      <circle class="ch-focus" r="4.5" cx="0" cy="0" />
      ${hits}
    </svg>
    <div class="ch-tip" aria-hidden="true">
      <span class="ch-tip-time"></span>
      <strong class="ch-tip-value"></strong>
    </div>
  </div>`;
}

/* ---------- grafik batang SVG ---------- */

/**
 * Grafik batang untuk perbandingan antar periode (per jam / per hari).
 *
 * Berbeda dari `lineChart` yang menonjolkan bentuk tren, batang menonjolkan
 * *besaran* tiap periode — jadi lebih mudah menjawab "jam berapa paling panas".
 *
 * `base` adalah garis dasar batang. `null` (default) berarti **adaptif**: garis
 * dasar diletakkan sedikit di bawah nilai terendah. Ini penting — kalau suhu
 * 28–30 °C digambar dari nol, semua batang nyaris sama tinggi dan variasi
 * harian hilang. Karena itu grafik memberi catatan "skala tidak dari nol" dan
 * setiap tick tetap berlabel angka asli, supaya tidak menyesatkan.
 *
 * Beri `base: 0` untuk besaran yang memang bermakna dari nol (mis. level pakan %).
 *
 * `statusOf` opsional: mengembalikan 'ok' | 'warn' untuk mewarnai batang yang
 * keluar ambang, sehingga pelanggaran langsung terlihat tanpa membaca sumbu.
 *
 * `threshold` opsional: nilai ambang yang digambar sebagai garis putus-putus.
 */
interface BarChartOpts extends ChartOpts { base?: number | null; statusOf?: ((v: number) => string) | null; threshold?: number | null }

function barChart(series: number[], labels: string[], { unit = '', tone = 'var(--mint)', height = 190, id = 'b', base = null, statusOf = null, threshold = null }: BarChartOpts = {}): string {
  const hi = Math.max(...series);
  const lo = Math.min(...series);
  const pad = Math.max(1, (hi - lo) * 0.15);
  const top = Math.ceil(hi + pad);
  // adaptif: mulai sedikit di bawah data supaya variasi terlihat
  const auto = base === null || base === undefined;
  const bottom = auto ? Math.floor(lo - pad) : Math.min(base, Math.floor(lo - pad));

  const w = 640;
  const h = height;
  const padL = 42;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const span = top - bottom || 1;

  const bandW = innerW / Math.max(1, series.length);
  const barW = Math.max(3, bandW * 0.58);
  const x = (i: number) => padL + bandW * i + bandW / 2;
  const y = (v: number) => padT + innerH - ((v - bottom) / span) * innerH;
  const zero = padT + innerH;

  const ticks = [0, 0.5, 1].map((f) => {
    const v = bottom + span * f;
    const yy = y(v).toFixed(1);
    return `<line x1="${padL}" y1="${yy}" x2="${w - padR}" y2="${yy}" class="ch-grid"/>
      <text x="${padL - 8}" y="${(Number(yy) + 4).toFixed(1)}" class="ch-tick" text-anchor="end">${v.toFixed(0)}${unit}</text>`;
  }).join('');

  const bars = series.map((v, i) => {
    const bx = (x(i) - barW / 2).toFixed(1);
    const by = y(v);
    const bh = Math.max(1, zero - by);
    const state = statusOf ? statusOf(v) : 'ok';
    return `<rect class="ch-bar is-${state}" x="${bx}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}"
      height="${bh.toFixed(1)}" rx="${Math.min(4, barW / 3).toFixed(1)}" fill="${state === 'warn' ? 'var(--warn-dot)' : tone}">
      <animate attributeName="height" from="0" to="${bh.toFixed(1)}" dur="520ms" fill="freeze"
        calcMode="spline" keySplines="0.32 0.72 0 1" keyTimes="0;1"/>
      <animate attributeName="y" from="${zero.toFixed(1)}" to="${by.toFixed(1)}" dur="520ms" fill="freeze"
        calcMode="spline" keySplines="0.32 0.72 0 1" keyTimes="0;1"/>
    </rect>`;
  }).join('');

  // Jumlah label sumbu-x dibatasi: 24 batang pada layar 390px hanya menyisakan
  // ~7px per label, jadi 8 label pasti bertumpuk. `maxTicks` menjaga jarak.
  const maxTicks = series.length > 16 ? 5 : 8;
  const step = Math.max(1, Math.ceil(labels.length / maxTicks));
  const xLabels = labels.map((l, i) => (i % step === 0
    ? `<text x="${x(i).toFixed(1)}" y="${h - 6}" class="ch-tick" text-anchor="middle">${l}</text>`
    : '')).join('');

  // Garis ambang: hanya digambar kalau nilainya masuk rentang gambar.
  const thLine = threshold !== null && threshold >= bottom && threshold <= top
    ? `<line class="ch-threshold" x1="${padL}" y1="${y(threshold).toFixed(1)}" x2="${w - padR}" y2="${y(threshold).toFixed(1)}"/>
       <text class="ch-threshold-label" x="${w - padR}" y="${(y(threshold) - 4).toFixed(1)}" text-anchor="end">ambang ${threshold}${unit}</text>`
    : '';

  const hits = series.map((v, i) => {
    const bx = Math.max(padL, padL + bandW * i);
    return `<g class="ch-hit" tabindex="0" role="button"
        aria-label="${labels[i] ?? i}: ${v}${unit}"
        data-ch-index="${i}" data-ch-x="${x(i).toFixed(1)}" data-ch-y="${y(v).toFixed(1)}"
        data-ch-label="${labels[i] ?? i}" data-ch-value="${v}${unit}">
        <rect x="${bx.toFixed(1)}" y="${padT}" width="${bandW.toFixed(1)}" height="${innerH}" fill="transparent"/>
      </g>`;
  }).join('');

  // Catatan kejujuran skala: batang tidak dari nol, jadi tinggi bukan perbandingan rasio.
  const scaleNote = auto
    ? `<span class="chart-scale-note">Skala ${bottom}–${top}${unit}, bukan dari nol</span>`
    : '';

  return `<div class="chart-wrap" data-chart="${id}">
    <svg class="chart chart--bar" viewBox="0 0 ${w} ${h}" role="img" aria-label="Grafik batang ${id}">
      ${ticks}
      <line x1="${padL}" y1="${zero.toFixed(1)}" x2="${w - padR}" y2="${zero.toFixed(1)}" class="ch-base"/>
      ${thLine}
      ${bars}
      ${xLabels}
      <circle class="ch-focus" r="4.5" cx="0" cy="0" />
      ${hits}
    </svg>
    <div class="ch-tip" aria-hidden="true">
      <span class="ch-tip-time"></span>
      <strong class="ch-tip-value"></strong>
    </div>
    ${scaleNote}
  </div>`;
}

/* ---------- halaman riwayat ---------- */

function renderRiwayat() {
  const sel = getSelectedHistory(state);
  const labels = sel.readings.map((r) => r.time);

  const stat = (label: string, value: string | number, sub: string, iconName: string, tone: string) => `<article class="stat-tile" style="--tone:${tone}">
    <span class="stat-icon">${icon(iconName)}</span>
    <span class="stat-label">${label}</span>
    <b class="stat-value">${value}</b>
    <span class="stat-sub">${sub}</span>
  </article>`;

  const rows = sel.readings.filter((_, i) => i % 3 === 0).map((r) => `<tr>
    <td><span class="mono">${r.time}</span></td>
    <td>${r.temperatureC} °C</td>
    <td>${r.humidityPercent}%</td>
    <td>${r.feedLevelPercent}%</td>
    <td>${r.flags.length
      ? `<span class="chip chip--warning">${r.flags[0]}</span>`
      : '<span class="chip chip--ok">normal</span>'}</td>
  </tr>`).join('');

  return `<div class="stack">
    <section class="hero rise" style="--i:0">
      <div>
        <span class="hero-eyebrow">${icon('calendar')}Catatan harian</span>
        <h1 id="page-title" tabindex="-1">${sel.weekday}, ${sel.dateLabel}</h1>
        <p class="hero-sub">${sel.readings.length} pembacaan sensor tercatat pada hari ini. Rata-rata suhu ${sel.tAvg} °C, kelembapan ${sel.hAvg}%, level pakan ${sel.fAvg}%.</p>
        <div class="hero-stats">
          <span class="hero-stat"><b>${sel.tMin}–${sel.tMax}</b> °C rentang suhu</span>
          <span class="hero-stat"><b>${sel.hMin}–${sel.hMax}</b>% rentang RH</span>
          <span class="hero-stat"><b>${sel.healthy ? 'Baik' : 'Perlu cek'}</b> kondisi harian</span>
        </div>
      </div>
      <div class="hero-ring">${ring(sel.okCount, sel.badCount, 0)}</div>
    </section>

    <div class="stat-grid">
      ${stat('Suhu rata-rata', `${sel.tAvg}<small>°C</small>`, `min ${sel.tMin} · maks ${sel.tMax}`, 'thermo', 'var(--orange)')}
      ${stat('Kelembapan', `${sel.hAvg}<small>%</small>`, `min ${sel.hMin} · maks ${sel.hMax}`, 'drop', 'var(--cyan)')}
      ${stat('Level pakan', `${sel.fAvg}<small>%</small>`, sel.fAvg < 35 ? 'Perlu pengisian' : 'Tersedia', 'activity', 'var(--mint)')}
      ${stat('Pembacaan', `${sel.readings.length}<small>×</small>`, 'per hari, tiap jam', 'clock', 'var(--violet)')}
    </div>

    <div class="riwayat-grid">
      <section class="card rise" style="--i:2">
        ${head('Suhu kandang', `Rata-rata ${sel.tAvg} °C sepanjang hari.`)}
        ${lineChart(sel.temperature, labels, { unit: '°', tone: 'var(--orange)', id: 'temp' })}
      </section>
      <section class="card rise" style="--i:3">
        ${head('Kelembapan', `Rata-rata ${sel.hAvg}% sepanjang hari.`)}
        ${lineChart(sel.humidity, labels, { unit: '%', tone: 'var(--cyan)', id: 'hum' })}
      </section>
    </div>

    <section class="card rise" style="--i:4">
      ${head('Level pakan', `Rata-rata ${sel.fAvg}% — ${sel.fAvg < 35 ? 'perlu pengisian' : 'stok aman'}.`)}
      ${lineChart(sel.feed, labels, { unit: '%', tone: 'var(--mint)', id: 'feed' })}
    </section>

    <section class="card rise" style="--i:5">
      ${head('Suhu per jam', 'Batang yang keluar ambang ditandai warna peringatan.')}
      ${barChart(sel.temperature, labels, {
        unit: '°', tone: 'var(--violet)', id: 'temp-bar',
        threshold: state.rules.temperature.max,
        statusOf: (v: number) => (v > state.rules.temperature.max || v < state.rules.temperature.min ? 'warn' : 'ok'),
      })}
      <div class="chart-legend">
        <span class="chart-legend-item"><i class="is-ok"></i>Dalam ambang ${state.rules.temperature.min}–${state.rules.temperature.max} °C</span>
        <span class="chart-legend-item"><i class="is-warn"></i>Keluar ambang</span>
      </div>
    </section>

    <div class="riwayat-grid">
      <section class="card rise" style="--i:6">
        ${head('Catatan hari ini', `${sel.events.length} kejadian tercatat.`)}
        <div class="event-list">
          ${sel.events.map((e) => `<div class="event is-${e.level}">
            <span class="event-dot">${icon(e.level === 'info' ? 'info' : 'warn')}</span>
            <span>${e.text}</span>
          </div>`).join('')}
        </div>
      </section>
      <section class="card rise" style="--i:7">
        ${head('Pilih tanggal lain', 'Klik tanggal untuk memuat catatan harinya.', link('Dashboard', '#/dashboard', 'dashboard'))}
        <div class="cal cal--mini">
          <div class="cal-head">
            <button class="cal-nav" type="button" data-action="cal-prev" aria-label="Bulan sebelumnya">${icon('chevron-l')}</button>
            <strong>${monthLabel(state.ui.historyMonth)}</strong>
            <button class="cal-nav" type="button" data-action="cal-next" aria-label="Bulan berikutnya">${icon('chevron-r')}</button>
          </div>
          <div class="cal-dow" aria-hidden="true">${DOW.map((d) => `<span>${d}</span>`).join('')}</div>
          <div class="cal-grid">${calendarCard(true).match(/<div class="cal-grid">([\s\S]*?)<\/div>/)?.[1] ?? ''}</div>
        </div>
      </section>
    </div>

    <section class="card rise" style="--i:8">
      ${head('Log pembacaan sensor', 'Cuplikan tiap tiga jam pada tanggal ini.')}
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Waktu</th><th>Suhu</th><th>Kelembapan</th><th>Pakan</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  </div>`;
}

/* ---------- pengguna ---------- */

function renderUsers() {
  const users = filterUsers(state);

  const rows = users.length ? users.map((u) => `<tr>
    <td><div class="cell-id"><span class="mini-avatar">${initials(u.name)}</span>
      <span class="cell-id-copy"><span class="cell-strong">${u.name}</span><span class="cell-sub">${u.email}</span></span></div></td>
    <td><span class="tag tag--${u.role === 'admin' ? 'admin' : 'user'}">${u.role}</span></td>
    <td>${u.role === 'admin' ? '<span class="cell-sub">Semua kandang</span>' : coopName(u.coopId)}</td>
    <td>${u.active ? '<span class="chip chip--ok">Aktif</span>' : '<span class="chip chip--neutral">Nonaktif</span>'}</td>
    <td><span class="cell-sub">${u.lastActive}</span></td>
    <td class="is-right"><div class="cell-actions">
      <button class="btn btn--sm" type="button" data-action="edit-user" data-user-id="${u.id}">Ubah</button>
      <button class="btn btn--sm ${u.active ? 'btn--danger' : 'btn--ok'}" type="button" data-action="toggle-user" data-user-id="${u.id}"${u.id === state.currentUser.id ? ' disabled title="Akun yang sedang dipakai"' : ''}>${u.active ? 'Nonaktifkan' : 'Aktifkan'}</button>
    </div></td>
  </tr>`).join('') : `<tr><td colspan="6">${empty('Pengguna tidak ditemukan', 'Ubah kata kunci atau filter peran.', 'users')}</td></tr>`;

  const seg = [['all', 'Semua'], ['admin', 'Admin'], ['pengguna', 'Pengguna']]
    .map(([k, l]) => `<button type="button" class="${state.ui.userRole === k ? 'is-on' : ''}" data-action="user-role" data-role="${k}" aria-pressed="${state.ui.userRole === k}">${l}</button>`).join('');

  return `<div class="stack">
    <section class="card card--flush rise" style="--i:0">
      <div class="card-pad">${head('Daftar pengguna', `${users.length} dari ${state.users.length} akun ditampilkan.`,
        `<button class="btn btn--primary" type="button" data-action="new-user">${icon('plus')}Tambah pengguna</button>`)}</div>
      <div class="card-pad-x">
        <div class="toolbar">
          <label class="search">${icon('search')}<input type="search" placeholder="Cari nama atau email" value="${state.ui.userSearch}" data-action="user-search" aria-label="Cari pengguna"></label>
          <div class="segmented" role="group" aria-label="Filter peran">${seg}</div>
        </div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Nama</th><th>Peran</th><th>Kandang</th><th>Status</th><th>Terakhir aktif</th><th class="is-right">Aksi</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  </div>`;
}

function renderUserModal() {
  const m = state.ui.modal as NonNullable<AdminModal>;
  const editing = m.mode === 'edit';
  const u = editing ? state.users.find((x) => x.id === m.userId) : null;
  const opts = state.coops.map((c) => `<option value="${c.id}"${u?.coopId === c.id ? ' selected' : ''}>${c.name}</option>`).join('');

  return `<div class="modal-backdrop" data-action="close-modal">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
      <div class="modal-head">
        <div><h2 id="mt">${editing ? 'Ubah pengguna' : 'Tambah pengguna'}</h2>
          <p>${editing ? 'Perubahan tercatat di log aktivitas.' : 'Akun baru langsung aktif dan tercatat di log aktivitas.'}</p></div>
        <button class="btn btn--icon btn--ghost" type="button" data-action="close-modal" aria-label="Tutup dialog">${icon('x')}</button>
      </div>
      <form data-action="submit-user" data-user-id="${u?.id || ''}" novalidate>
        <div class="form-grid">
          <label class="field field-full"><span class="label">Nama lengkap</span>
            <input type="text" name="name" value="${u?.name || ''}" placeholder="Nama pengguna" required></label>
          <label class="field field-full"><span class="label">Email</span>
            <input type="email" name="email" value="${u?.email || ''}" placeholder="nama@kandang.id" required></label>
          <label class="field"><span class="label">Peran</span>
            <select name="role">
              <option value="pengguna"${u?.role !== 'admin' ? ' selected' : ''}>Pengguna</option>
              <option value="admin"${u?.role === 'admin' ? ' selected' : ''}>Admin</option>
            </select><span class="hint">Admin mengakses seluruh kandang.</span></label>
          <label class="field"><span class="label">Kandang</span>
            <select name="coopId"><option value="">Tanpa kandang</option>${opts}</select>
            <span class="hint">Hanya untuk peran pengguna.</span></label>
        </div>
        ${formError ? `<div class="form-error" role="alert">${icon('warn')}<span>${formError}</span></div>` : ''}
        <div class="modal-actions">
          <button class="btn" type="button" data-action="close-modal">Batal</button>
          <button class="btn btn--primary" type="submit">${editing ? 'Simpan perubahan' : 'Tambah pengguna'}</button>
        </div>
      </form>
    </div>
  </div>`;
}

/* ---------- kandang ---------- */

function renderCoops() {
  const f = state.ui.coopFilter;
  const devs = f === 'all' ? state.devices : state.devices.filter((d) => d.coopId === f);
  const opts = state.coops.map((c) => `<option value="${c.id}"${f === c.id ? ' selected' : ''}>${c.name}</option>`).join('');

  const cards = state.coops.map((c) => {
    const own = state.devices.filter((d) => d.coopId === c.id);
    const on = own.filter((d) => d.status === 'online').length;
    const pct = own.length ? Math.round((on / own.length) * 100) : 0;
    return `<article class="coop">
      <div class="coop-top"><div><h3>${c.name}</h3><p>${c.location}</p></div>${chip(c.status)}</div>
      <div class="coop-stats">
        <div class="coop-stat"><b>${c.flockCount}</b><span>ekor</span></div>
        <div class="coop-stat"><b>${on}/${own.length}</b><span>online</span></div>
        <div class="coop-stat"><b>${state.users.filter((u) => u.coopId === c.id).length}</b><span>user</span></div>
      </div>
      <div class="meter"><i style="width:${pct}%"></i></div>
    </article>`;
  }).join('');

  const rows = devs.length ? devs.map((d) => `<tr>
    <td><div class="cell-id"><span class="row-icon">${icon(TYPE_ICON[d.type] || 'chip')}</span>
      <span class="cell-id-copy"><span class="cell-strong">${d.name}</span><span class="cell-sub">${d.type.toUpperCase()} · ${d.firmware}</span></span></div></td>
    <td>${coopName(d.coopId)}</td>
    <td>${chip(d.status)}</td>
    <td><span class="cell-sub">${d.lastHeartbeat}</span></td>
    <td class="is-right"><button class="btn btn--sm${d.status === 'offline' ? '' : ' btn--danger'}" type="button" data-action="toggle-device" data-device-id="${d.id}">${d.status === 'offline' ? 'Sambungkan' : 'Putuskan'}</button></td>
  </tr>`).join('') : `<tr><td colspan="5">${empty('Belum ada perangkat', 'Perangkat muncul setelah node ESP terhubung.', 'chip')}</td></tr>`;

  return `<div class="stack">
    <section class="card rise" style="--i:0">
      ${head('Kandang', 'Data induk yang dipakai panel pengguna.')}
      <div class="coop-grid">${cards}</div>
    </section>
    <section class="card card--flush rise" style="--i:1">
      <div class="card-pad">${head('Perangkat terdaftar', `${devs.length} perangkat ditampilkan.`)}</div>
      <div class="card-pad-x">
        <div class="toolbar">
          <label class="field field-filter"><span class="label">Filter kandang</span>
            <select class="select" data-action="coop-filter">
              <option value="all"${f === 'all' ? ' selected' : ''}>Semua kandang</option>${opts}
            </select></label>
        </div>
      </div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Perangkat</th><th>Kandang</th><th>Status</th><th>Heartbeat</th><th class="is-right">Aksi</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  </div>`;
}

/* ---------- kontrol aktuator ---------- */

function actuatorCard({ key, title, subtitle, iconName, on, tone, children }: { key: string; title: string; subtitle: string; iconName: string; on: boolean; tone: string; children: string }): string {
  return `<article class="card act-card rise${on ? ' is-on' : ''}" style="--i:0;--tone:${tone}">
    <div class="act-head">
      <span class="act-icon">${icon(iconName)}</span>
      <button class="switch" type="button" data-action="toggle-actuator" data-key="${key}" aria-pressed="${on}" aria-label="${title}">
        <i></i>${on ? 'Menyala' : 'Mati'}
      </button>
    </div>
    <h3 class="act-title">${title}</h3>
    <p class="act-sub">${subtitle}</p>
    ${children}
  </article>`;
}

function renderControl() {
  const a = state.actuators;
  const active = countActiveActuators(state);

  return `<div class="stack">
    <div class="note rise" style="--i:0">${icon('info')}<span>Mode simulasi — perintah tidak dikirim ke perangkat nyata. Setiap perubahan tercatat di log aktivitas.</span></div>

    <section class="card act-summary rise" style="--i:1">
      <div class="act-summary-copy">
        <span class="eyebrow-mini">Status aktuator</span>
        <strong>${active} dari 3 menyala</strong>
        <p>${active === 0 ? 'Semua perangkat dalam keadaan mati.' : 'Perangkat aktif akan tetap menyala sampai dimatikan manual atau dijalankan aturan otomasi.'}</p>
      </div>
      <button class="btn btn--danger" type="button" data-action="all-off"${active === 0 ? ' disabled' : ''}>${icon('power')}Matikan semua</button>
    </section>

    <div class="act-grid">
      ${actuatorCard({
        key: 'waterValve', title: 'Valve air minum', iconName: 'water', on: a.waterValve.on, tone: 'var(--cyan)',
        subtitle: 'Buka aliran air minum ke kandang.',
        children: `<div class="act-meta">
          <div class="act-row"><span>Status</span><b>${a.waterValve.on ? 'Terbuka' : 'Tertutup'}</b></div>
          <div class="act-row"><span>Debit</span><b>${a.waterValve.flowLpm.toFixed(1)} L/menit</b></div>
        </div>`,
      })}
      ${actuatorCard({
        key: 'lighting', title: 'Lampu kandang', iconName: 'light', on: a.lighting.on, tone: 'var(--amber)',
        subtitle: 'Nyalakan pencahayaan kandang.',
        children: `<div class="act-meta">
          <div class="act-row"><span>Status</span><b>${a.lighting.on ? 'Menyala' : 'Mati'}</b></div>
          <div class="act-row"><span>Mode cahaya</span><b>Merah + warm white</b></div>
        </div>
        <p class="act-locked">${icon('info')}Mode cahaya dikunci di panel pengguna.</p>`,
      })}
      ${actuatorCard({
        key: 'music', title: 'Musik klasik', iconName: 'music', on: a.music.on, tone: 'var(--violet)',
        subtitle: 'Putar musik untuk menenangkan ayam.',
        children: `<div class="act-meta">
          <div class="act-row"><span>Status</span><b>${a.music.on ? 'Memutar' : 'Berhenti'}</b></div>
          <div class="act-row"><span>Playlist</span><b>${a.music.track}</b></div>
        </div>
        <form class="vol-form" data-action="submit-volume">
          <label class="vol-label" for="act-volume">Volume (%)</label>
          <div class="vol-row">
            <input id="act-volume" name="volume" type="number" inputmode="numeric" min="0" max="100" step="1" value="${a.music.volume}" required>
            <button class="btn btn--sm" type="submit">Simpan</button>
          </div>
        </form>`,
      })}
    </div>
  </div>`;
}

/* ---------- notifikasi ---------- */

function renderNotifications() {
  const unread = unreadNotificationCount(state);
  const KIND_ICON: Record<string, string> = { feed: 'activity', sensor: 'activity', control: 'light' };

  const rows = state.notifications.length
    ? state.notifications.map((n) => `<div class="notif-row${n.read ? ' is-read' : ''}">
        <span class="notif-icon">${icon(KIND_ICON[n.kind] || 'bell')}</span>
        <div class="notif-copy">
          <strong>${n.title}</strong>
          <p>${n.message}</p>
          <time>${n.time}</time>
        </div>
        ${n.read
          ? '<span class="chip chip--neutral">Dibaca</span>'
          : `<button class="btn btn--sm" type="button" data-action="mark-notif" data-notif-id="${n.id}">Tandai dibaca</button>`}
      </div>`).join('')
    : empty('Belum ada notifikasi', 'Pemberitahuan kandang akan muncul di sini.', 'bell');

  return `<div class="stack">
    <section class="card rise" style="--i:0">
      ${head('Pemberitahuan kandang', `${unread} belum dibaca dari ${state.notifications.length} notifikasi.`,
        unread ? '<button class="btn btn--sm" type="button" data-action="mark-all-notif">Tandai semua dibaca</button>' : '')}
      <div class="notif-list">${rows}</div>
    </section>
    <div class="note rise" style="--i:1">${icon('info')}<span>Notifikasi ini adalah data yang sama dengan yang tampil di halaman Notifikasi panel pengguna.</span></div>
  </div>`;
}

/* ---------- aturan ---------- */
const num = (s: string, f: string, label: string, val: unknown, unit: string, hint = '') => `<label class="field"><span class="label">${label}</span>
  <input type="number" min="0" step="1" value="${val}" data-action="rule-number" data-section="${s}" data-field="${f}" aria-label="${label}">
  <span class="hint">${unit}${hint ? ` · ${hint}` : ''}</span></label>`;

const timeF = (s: string, f: string, label: string, val: unknown) => `<label class="field"><span class="label">${label}</span>
  <input type="time" value="${val}" data-action="rule-text" data-section="${s}" data-field="${f}" aria-label="${label}"></label>`;

function ruleCard(id: string, title: string, detail: string, enabled: boolean, fields: string, idx = 0): string {
  return `<article class="card rule-card rise${enabled ? '' : ' is-off'}" style="--i:${idx}">
    <div class="rule-head"><div><h3>${title}</h3><p>${detail}</p></div>
      <button class="switch" type="button" data-action="toggle-rule" data-section="${id}" aria-pressed="${enabled}"><i></i>${enabled ? 'Aktif' : 'Nonaktif'}</button>
    </div>
    <div class="rule-fields"${enabled ? '' : ' inert'} aria-hidden="${!enabled}">${fields}</div>
  </article>`;
}

function renderRules() {
  const r = state.rules;
  return `<div class="stack">
    <div class="note rise" style="--i:0">${icon('info')}<span>Nilai di halaman ini adalah konfigurasi yang nantinya dibaca panel pengguna. Masih simulasi — mengubah nilai tidak mengirim perintah ke perangkat.</span></div>
    <div class="rule-grid">
      ${ruleCard('temperature', 'Ambang suhu', 'Penanda suhu di luar batas di panel pengguna.', r.temperature.enabled,
        num('temperature', 'min', 'Minimum', r.temperature.min, '°C') + num('temperature', 'max', 'Maksimum', r.temperature.max, '°C'), 1)}
      ${ruleCard('humidity', 'Ambang kelembapan', 'Batas kelembapan udara kandang.', r.humidity.enabled,
        num('humidity', 'min', 'Minimum', r.humidity.min, '%') + num('humidity', 'max', 'Maksimum', r.humidity.max, '%'), 2)}
      ${ruleCard('feed', 'Notifikasi pakan', 'Peringatan saat tempat pakan kosong.', r.feed.enabled,
        `<label class="field field-full"><span class="label">Perilaku</span>
          <select class="select" data-action="rule-text" data-section="feed" data-field="notifyWhenEmpty">
            <option value="true"${r.feed.notifyWhenEmpty ? ' selected' : ''}>Kirim notifikasi saat kosong</option>
            <option value="false"${!r.feed.notifyWhenEmpty ? ' selected' : ''}>Hanya catat di riwayat</option>
          </select><span class="hint">Panel pengguna menampilkan alert pakan habis.</span></label>`, 3)}
      ${ruleCard('waterValve', 'Otomasi valve air', 'Buka valve bila kelembapan turun di bawah batas.', r.waterValve.enabled,
        num('waterValve', 'openBelow', 'Buka di bawah', r.waterValve.openBelow, '% kelembapan'), 4)}
      ${ruleCard('lighting', 'Jadwal lampu', 'Waktu nyala dan padam lampu kandang.', r.lighting.enabled,
        timeF('lighting', 'onTime', 'Nyala', r.lighting.onTime) + timeF('lighting', 'offTime', 'Padam', r.lighting.offTime) +
        `<p class="rule-locked">${icon('info')}Mode cahaya dikunci merah + warm white, sama seperti panel pengguna.</p>`, 5)}
      ${ruleCard('music', 'Jadwal musik klasik', 'Pemutaran musik pada rentang waktu tertentu.', r.music.enabled,
        timeF('music', 'onTime', 'Mulai', r.music.onTime) + timeF('music', 'offTime', 'Selesai', r.music.offTime), 6)}
    </div>
  </div>`;
}

/* ---------- kamera ---------- */

function renderCameras() {
  const rows = state.cameras.map((c) => `<tr>
    <td><div class="cell-id"><span class="row-icon">${icon('camera')}</span>
      <span class="cell-id-copy"><span class="cell-strong">${c.name}</span><span class="cell-sub">${c.streamUrl}</span></span></div></td>
    <td>${coopName(c.coopId)}</td>
    <td><span class="chip chip--neutral">Belum terhubung</span></td>
    <td>${c.active ? '<span class="chip chip--ok">Aktif</span>' : '<span class="chip chip--neutral">Nonaktif</span>'}</td>
    <td class="is-right"><button class="btn btn--sm${c.active ? ' btn--danger' : ''}" type="button" data-action="toggle-camera" data-camera-id="${c.id}">${c.active ? 'Nonaktifkan' : 'Aktifkan'}</button></td>
  </tr>`).join('');

  return `<div class="stack">
    <div class="note rise" style="--i:0">${icon('info')}<span>Panel pengguna menampilkan foto pratinjau statis berlabel "kamera belum terhubung". Stream langsung belum aktif di kedua panel.</span></div>
    <section class="card card--flush rise" style="--i:1">
      <div class="card-pad">${head('Kamera terdaftar', 'Sumber stream yang terdaftar untuk tiap kandang.')}</div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Kamera</th><th>Kandang</th><th>Koneksi</th><th>Status</th><th class="is-right">Aksi</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
    <section class="card rise" style="--i:2">
      ${head('Belum tersedia', 'Cakupan prototipe front-end.')}
      ${empty('Stream video belum aktif', 'Panel pengguna masih memakai foto pratinjau. Preview stream langsung belum diimplementasikan di kedua panel.', 'camera')}
    </section>
  </div>`;
}

/* ---------- log ---------- */

function renderLogs() {
  const tl = state.auditLog.map((e) => `<div class="tl-row">
    <span class="tl-node"></span>
    <div class="tl-copy"><strong>${e.action}</strong><small>${e.target} · ${e.actor}</small></div>
    <time>${e.time}</time>
  </div>`).join('');
  return `<div class="stack">
    <section class="card rise" style="--i:0">
      ${head('Log aktivitas admin', `${state.auditLog.length} catatan, semua ditandai simulasi.`)}
      <div class="timeline">${tl}</div>
    </section>
  </div>`;
}

/* ---------- pengaturan ---------- */

function renderSettings() {
  const s = summarize(state);
  const t = getTimeTheme(new Date(), 'auto');
  const auto = state.themePreference === 'auto';
  const effective = resolveTheme(state);
  return `<div class="stack">
    <div class="duo-eq rise" style="--i:0">
      <section class="card">
        ${head('Profil admin', 'Akun yang dipakai di sesi ini.')}
        <div class="form-grid">
          <label class="field field-full"><span class="label">Nama</span><input type="text" value="${state.currentUser.name}" readonly></label>
          <label class="field field-full"><span class="label">Peran</span><input type="text" value="Admin" readonly></label>
        </div>
      </section>
      <section class="card">
        ${head('Status sistem', 'Mode data dan koneksi perangkat.')}
        <div class="form-grid">
          <label class="field field-full"><span class="label">Mode data</span><input type="text" value="Simulasi — tanpa backend" readonly></label>
          <label class="field field-full"><span class="label">Perangkat online</span><input type="text" value="${s.online} dari ${s.totalDevices}" readonly></label>
        </div>
        <div class="modal-actions modal-actions--start">
          <button class="btn btn--danger" type="button" data-action="reset-admin">Atur ulang data simulasi</button>
        </div>
      </section>
    </div>
    <section class="card rise" style="--i:1">
      ${head('Tampilan', 'Ikuti siklus hari seperti panel pengguna (siang, sore, malam), atau pilih manual.')}
      <div class="segmented" role="group" aria-label="Preferensi tema">
        <button type="button" class="${auto ? 'is-on' : ''}" data-action="theme-auto" aria-pressed="${auto}">Otomatis</button>
        <button type="button" class="${!auto ? 'is-on' : ''}" data-action="theme-manual" aria-pressed="${!auto}">Manual</button>
      </div>
      <div class="row" style="margin-top:14px">
        <span class="row-icon">${icon(effective === 'night' ? 'moon' : 'sun')}</span>
        <span class="row-copy">
          <strong>Tema ${THEME_LABEL[effective] || effective}${auto ? ' (otomatis)' : ''}</strong>
          <small>${auto ? `Sekarang ${t.periodLabel} — tema mengikuti jam perangkat.` : 'Tema manual, tidak mengikuti jam.'}</small>
        </span>
        ${auto ? '' : `<button class="switch" type="button" data-action="toggle-theme" aria-pressed="${effective === 'night'}"><i></i>${THEME_LABEL[effective] || effective}</button>`}
      </div>
    </section>
  </div>`;
}

/* ---------- shell ---------- */

const VIEWS: Record<string, () => string> = {
  dashboard: renderDashboard, riwayat: renderRiwayat, users: renderUsers, coops: renderCoops, control: renderControl,
  notifications: renderNotifications, rules: renderRules, cameras: renderCameras,
  logs: renderLogs, settings: renderSettings,
};

function railItem(item: NavItem, active: string): string {
  const on = item.id === active;
  return `<a class="rail-item${on ? ' is-active' : ''}" href="#/${item.id}" data-page="${item.id}"${on ? ' aria-current="page"' : ''} title="${item.label}">
    ${icon(item.icon)}<span class="rail-label">${item.label}</span></a>`;
}

function renderApp() {
  const effectiveTheme = resolveTheme(state);
  document.documentElement.dataset.theme = effectiveTheme;

  const id = cur();
  const page = NAV.find((p) => p.id === id) || NAV[0];
  const dark = effectiveTheme === 'night';

  app.innerHTML = `<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>

  <div class="shell">
    <aside class="rail" id="nav" aria-label="Navigasi admin">
      <a class="rail-logo" href="#/dashboard" data-page="dashboard" aria-label="Kandang admin, ke dashboard">
        <span class="rail-mark">${icon('coop')}</span>
        <span class="rail-word"><b>Kandang</b><span>Panel admin</span></span>
      </a>
      <nav class="rail-nav">
        ${NAV.slice(0, 4).map((i) => railItem(i, id)).join('')}
        <span class="rail-sep" aria-hidden="true"></span>
        ${NAV.slice(4).map((i) => railItem(i, id)).join('')}
      </nav>
      <div class="rail-foot">
        <button class="rail-item" type="button" data-action="toggle-theme" title="Ganti tema">
          ${icon(dark ? 'sun' : 'moon')}<span class="rail-label">Tema ${THEME_LABEL[effectiveTheme] || effectiveTheme}</span></button>
        <button class="rail-item" type="button" data-action="exit" title="Keluar">
          ${icon('logout')}<span class="rail-label">Keluar</span></button>
        <div class="rail-user">
          <span class="avatar">${initials(state.currentUser.name)}</span>
          <span class="rail-user-copy"><strong>${state.currentUser.name}</strong><small>Administrator</small></span>
        </div>
      </div>
    </aside>

    <div class="scrim" data-close-menu aria-hidden="true"></div>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <div class="crumb"><span>Panel admin</span>${icon('arrow')}<b>${page.label}</b></div>
        </div>
        <div class="topbar-right">
          <span class="pill-sim"><i></i>Simulasi</span>
          ${timeReadout()}
          <a class="icon-btn bell-btn" href="#/notifications" data-page="notifications" aria-label="Notifikasi, ${unreadNotificationCount(state)} belum dibaca" title="Notifikasi">
            ${icon('bell')}${unreadNotificationCount(state) ? `<span class="bell-count">${unreadNotificationCount(state)}</span>` : ''}
          </a>
          <button class="icon-btn" type="button" data-action="toggle-theme" aria-label="Ganti tema" title="Ganti tema">${icon(dark ? 'sun' : 'moon')}</button>
        </div>
      </header>

      <main class="canvas" id="main" tabindex="-1">
        ${id === 'dashboard' || id === 'riwayat' ? '' : `<div class="page-head rise" style="--i:0">
          <div><h1 id="page-title" tabindex="-1">${page.title}</h1><p>${page.lede}</p></div>
        </div>`}
        ${VIEWS[id]()}
      </main>
    </div>

    ${state.ui.modal ? renderUserModal() : ''}

    <nav class="bottombar" aria-label="Navigasi utama">
      ${BOTTOM_IDS.map((pid) => {
        const item = NAV.find((n) => n.id === pid)!;
        const on = pid === id;
        return `<a class="bb-item${on ? ' is-active' : ''}" href="#/${pid}" data-page="${pid}"${on ? ' aria-current="page"' : ''}>
          ${icon(item.icon)}<span>${item.label}</span></a>`;
      }).join('')}
      <button class="bb-item${BOTTOM_MORE.includes(id) ? ' is-active' : ''}" type="button" data-more-toggle
        aria-expanded="${app.classList.contains('more-open')}" aria-controls="more-sheet">
        ${icon('menu')}<span>Lainnya</span></button>
    </nav>

    <div class="more-sheet${app.classList.contains('more-open') ? ' is-open' : ''}" id="more-sheet" role="dialog" aria-label="Menu lainnya" aria-modal="true">
      <div class="more-panel">
        <div class="more-head">
          <strong>Menu lainnya</strong>
          <button class="icon-btn" type="button" data-more-close aria-label="Tutup menu">${icon('x')}</button>
        </div>
        <div class="more-list">
          ${BOTTOM_MORE.map((pid) => {
            const item = NAV.find((n) => n.id === pid)!;
            const on = pid === id;
            return `<a class="more-item${on ? ' is-active' : ''}" href="#/${pid}" data-page="${pid}"${on ? ' aria-current="page"' : ''}>
              ${icon(item.icon)}<span>${item.label}</span>${on ? icon('check') : ''}</a>`;
          }).join('')}
        </div>
        <div class="more-foot">
          <button class="btn btn--ghost" type="button" data-action="toggle-theme">${icon(dark ? 'sun' : 'moon')}Tema ${THEME_LABEL[effectiveTheme] || effectiveTheme}</button>
          <button class="btn btn--ghost" type="button" data-action="exit">${icon('logout')}Keluar</button>
        </div>
      </div>
    </div>

    <div class="toast" id="toast" role="status" aria-live="polite"></div>
  </div>`;
}

/* ---------- interaksi ---------- */

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function toast(msg: string): void {
  const el = document.querySelector<HTMLElement>('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
  if (liveAnnouncer) liveAnnouncer.textContent = msg;
}

function paint() {
  const moreOpen = app.classList.contains('more-open');
  renderApp();
  if (moreOpen) app.classList.remove('more-open');
}

function act(fn: () => AdminState, msg?: string): boolean {
  try {
    state = fn();
    formError = null;
    paint();
    if (msg) toast(msg);
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    formError = message;
    paint();
    toast(message);
    return false;
  }
}

app.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;

  if (t.closest<HTMLElement>('[data-more-toggle]')) {
    app.classList.toggle('more-open');
    app.querySelector('[data-more-toggle]')?.setAttribute('aria-expanded', String(app.classList.contains('more-open')));
    return;
  }
  if (t.closest<HTMLElement>('[data-more-close]') || t.closest<HTMLElement>('.more-sheet') && !t.closest<HTMLElement>('.more-panel')) {
    app.classList.remove('more-open');
    app.querySelector('[data-more-toggle]')?.setAttribute('aria-expanded', 'false');
    return;
  }
  if (t.closest<HTMLElement>('[data-page]')) { app.classList.remove('more-open'); return; }

  if (t.closest<HTMLElement>('[data-action="exit"]')) {
    state = exitSession(state);
    window.location.href = './index.html#/login';
    return;
  }
  if (t.closest<HTMLElement>('[data-action="toggle-theme"]')) {
    state = toggleTheme(state);
    state = { ...state, themePreference: 'manual' };
    saveThemePreference();
    paint();
    toast(`Tema ${THEME_LABEL[state.theme] || state.theme} aktif.`);
    return;
  }

  if (t.closest<HTMLElement>('[data-action="new-user"]')) {
    formError = null;
    state = openModal(state, { type: 'user', mode: 'add', userId: null });
    paint();
    app.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    return;
  }
  const edit = t.closest<HTMLElement>('[data-action="edit-user"]');
  if (edit) {
    formError = null;
    state = openModal(state, { type: 'user', mode: 'edit', userId: edit.dataset.userId });
    paint();
    app.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    return;
  }
  if (t.closest<HTMLElement>('[data-action="close-modal"]') && (t.classList.contains('modal-backdrop') || t.closest<HTMLElement>('.modal-actions') || t.closest<HTMLElement>('.modal-head'))) {
    formError = null;
    state = closeModal(state);
    paint();
    return;
  }

  const tu = t.closest<HTMLElement>('[data-action="toggle-user"]');
  if (tu) {
    const u = state.users.find((x) => x.id === (tu.dataset.userId ?? ''));
    act(() => toggleUserActive(state, tu.dataset.userId ?? ''), u?.active ? 'Pengguna dinonaktifkan.' : 'Pengguna diaktifkan.');
    return;
  }

  const rf = t.closest<HTMLElement>('[data-action="user-role"]');
  if (rf) { act(() => setUserRoleFilter(state, rf.dataset.role ?? '')); return; }

  const pd = t.closest<HTMLElement>('[data-action="pick-date"]');
  if (pd) {
    act(() => selectHistoryDate(state, pd.dataset.date ?? ''));
    if (cur() !== 'riwayat') window.location.hash = '#/riwayat';
    return;
  }
  if (t.closest<HTMLElement>('[data-action="cal-prev"]')) { act(() => shiftHistoryMonth(state, -1)); return; }
  if (t.closest<HTMLElement>('[data-action="cal-next"]')) { act(() => shiftHistoryMonth(state, 1)); return; }

  const aa = t.closest<HTMLElement>('[data-action="ack-alert"]');
  if (aa) { act(() => acknowledgeAlert(state, aa.dataset.alertId ?? ''), 'Alert ditandai dibaca.'); return; }

  const td = t.closest<HTMLElement>('[data-action="toggle-device"]');
  if (td) { act(() => toggleDeviceState(state, td.dataset.deviceId ?? ''), 'Status perangkat diperbarui.'); return; }

  const tc = t.closest<HTMLElement>('[data-action="toggle-camera"]');
  if (tc) { act(() => toggleCamera(state, tc.dataset.cameraId ?? ''), 'Status kamera diperbarui.'); return; }

  const tr = t.closest<HTMLElement>('[data-action="toggle-rule"]');
  if (tr) { act(() => toggleRule(state, tr.dataset.section ?? ''), 'Status aturan diperbarui.'); return; }

  const ta = t.closest<HTMLElement>('[data-action="toggle-actuator"]');
  if (ta) {
    const key = ta.dataset.key ?? '';
    const wasOn = state.actuators[key as keyof typeof state.actuators]?.on;
    act(() => toggleActuator(state, key), wasOn ? 'Perangkat dimatikan.' : 'Perangkat dinyalakan.');
    return;
  }

  if (t.closest<HTMLElement>('[data-action="all-off"]')) {
    act(() => allActuatorsOff(state), 'Semua aktuator dimatikan.');
    return;
  }

  const mn = t.closest<HTMLElement>('[data-action="mark-notif"]');
  if (mn) { act(() => markNotificationRead(state, mn.dataset.notifId ?? ''), 'Notifikasi ditandai dibaca.'); return; }

  if (t.closest<HTMLElement>('[data-action="mark-all-notif"]')) {
    act(() => markAllNotificationsRead(state), 'Semua notifikasi ditandai dibaca.');
    return;
  }

  if (t.closest<HTMLElement>('[data-action="theme-auto"]')) {
    act(() => setThemePreference(state, 'auto'), 'Tema mengikuti siklus siang/sore/malam.');
    saveThemePreference();
    return;
  }
  if (t.closest<HTMLElement>('[data-action="theme-manual"]')) {
    act(() => setThemePreference(state, 'manual'), 'Tema manual aktif.');
    saveThemePreference();
    return;
  }

  if (t.closest<HTMLElement>('[data-action="reset-admin"]')) {
    state = resetAdminDemo(state);
    paint();
    toast('Data simulasi dikembalikan.');
  }
});

app.addEventListener('input', (e) => {
  const s = (e.target as HTMLElement).closest<HTMLInputElement>('[data-action="user-search"]');
  if (!s) return;
  const pos = s.selectionStart;
  state = setUserSearch(state, s.value);
  paint();
  const next = app.querySelector<HTMLInputElement>('[data-action="user-search"]');
  next?.focus();
  if (next && pos !== null) next.setSelectionRange(pos, pos);
});

app.addEventListener('change', (e) => {
  const f = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-action="coop-filter"]');
  if (f) { act(() => setCoopFilter(state, f.value)); return; }

  const n = (e.target as HTMLElement).closest<HTMLInputElement>('[data-action="rule-number"]');
  if (n) { act(() => setRuleValue(state, n.dataset.section ?? '', n.dataset.field ?? '', n.value), 'Aturan disimpan.'); return; }

  const x = (e.target as HTMLElement).closest<HTMLInputElement>('[data-action="rule-text"]');
  if (x) {
    let v: string | boolean = x.value;
    if (x.dataset.field === 'notifyWhenEmpty') v = v === 'true';
    act(() => setRuleValue(state, x.dataset.section ?? '', x.dataset.field ?? '', v), 'Aturan disimpan.');
  }
});

app.addEventListener('submit', (e) => {
  const volForm = (e.target as HTMLElement).closest<HTMLFormElement>('[data-action="submit-volume"]');
  if (volForm) {
    e.preventDefault();
    const value = new FormData(volForm).get('volume');
    act(() => setMusicVolume(state, value), 'Volume musik disimpan.');
    return;
  }

  const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-action="submit-user"]');
  if (!form) return;
  e.preventDefault();
  const d = new FormData(form);
  const input = { name: d.get('name'), email: d.get('email'), role: String(d.get('role') ?? ''), coopId: d.get('coopId') as string | null };
  const uid = form.dataset.userId;
  const ok = uid
    ? act(() => updateUser(state, uid, input), 'Pengguna diperbarui.')
    : act(() => addUser(state, input), 'Pengguna ditambahkan.');
  if (!ok) app.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
});

app.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (state.ui.modal) {
    formError = null;
    state = closeModal(state);
    paint();
    return;
  }
  if (app.classList.contains('more-open')) {
    app.classList.remove('more-open');
    app.querySelector('[data-more-toggle]')?.setAttribute('aria-expanded', 'false');
    app.querySelector<HTMLElement>('[data-more-toggle]')?.focus();
  }
});

// Panel admin dibuka langsung tanpa gerbang pilih peran.
// Pintu masuk demo ada di halaman login pengguna (index.html).
state = enterAsAdmin(state);

// Preferensi tema tersimpan lokal, sama seperti panel pengguna.
{
  const saved = loadThemePreference();
  if (saved.preference) state = { ...state, themePreference: saved.preference };
  if (saved.theme) state = { ...state, theme: saved.theme };
}

// Jam lokal diperbarui berkala seperti panel pengguna.
window.setInterval(tickClock, 15000);

let skipFocus = !window.location.hash;
window.addEventListener('hashchange', () => {
  app.classList.remove('more-open');
  window.scrollTo(0, 0);
  renderApp();
  if (skipFocus) { skipFocus = false; return; }
  app.querySelector<HTMLElement>('#page-title')?.focus({ preventScroll: true });
});

renderApp();

/* ---------- hover grafik: pindahkan crosshair + tooltip ---------- */

/**
 * Menyorot satu titik data pada grafik garis.
 *
 * Crosshair dan titik fokus digambar di dalam SVG memakai koordinat viewBox,
 * sedangkan tooltip HTML diposisikan dalam piksel. Karena SVG memakai
 * `viewBox` dengan skala responsif, koordinat harus dikonversi lewat
 * `getBoundingClientRect` — kalau memakai angka viewBox langsung, tooltip
 * akan meleset di layar sempit.
 */
function highlightPoint(wrap: HTMLElement, hit: HTMLElement | null | undefined): void {
  const svg = wrap.querySelector<SVGSVGElement>('svg');
  const tip = wrap.querySelector<HTMLElement>('.ch-tip');
  if (!svg || !tip || !hit) return;

  const vbW = svg.viewBox.baseVal.width || 640;
  const box = svg.getBoundingClientRect();
  const cx = Number(hit.dataset.chX);
  const cy = Number(hit.dataset.chY);
  const scale = box.width / vbW;

  const cursor = svg.querySelector('.ch-cursor');
  const focus = svg.querySelector('.ch-focus');
  if (cursor) { cursor.setAttribute('x1', String(cx)); cursor.setAttribute('x2', String(cx)); }
  if (focus) { focus.setAttribute('cx', String(cx)); focus.setAttribute('cy', String(cy)); }

  const tipTime = tip.querySelector('.ch-tip-time');
  const tipValue = tip.querySelector('.ch-tip-value');
  if (tipTime) tipTime.textContent = hit.dataset.chLabel ?? '';
  if (tipValue) tipValue.textContent = hit.dataset.chValue ?? '';

  // Grafik batang: sorot batang yang cocok, redupkan sisanya. Batang berada
  // sebelum .ch-hit di DOM sehingga tidak bisa ditarget lewat CSS sibling.
  const bars = svg.querySelectorAll('.ch-bar');
  if (bars.length) {
    const idx = Number(hit.dataset.chIndex);
    bars.forEach((bar, i) => {
      bar.classList.toggle('is-active', i === idx);
      bar.classList.toggle('is-dim', i !== idx);
    });
  }

  // Batasi posisi agar tooltip tidak keluar kartu di titik paling tepi.
  const tipW = tip.offsetWidth;
  const rawX = cx * scale;
  const clampedX = Math.min(Math.max(rawX, tipW / 2 + 2), box.width - tipW / 2 - 2);
  tip.style.left = `${clampedX}px`;
  tip.style.top = `${cy * scale}px`;

  wrap.classList.add('is-hover');
}

function clearHighlight(wrap: HTMLElement): void {
  wrap.classList.remove('is-hover');
  wrap.querySelectorAll('.ch-bar.is-active, .ch-bar.is-dim').forEach((bar) => {
    bar.classList.remove('is-active', 'is-dim');
  });
}

// `pointerover` mencakup mouse dan sentuhan, jadi satu handler cukup.
app.addEventListener('pointerover', (e) => {
  const hit = (e.target as HTMLElement).closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (!hit) return;
  const wrap = hit.closest<HTMLElement>('.chart-wrap');
  if (wrap) highlightPoint(wrap, hit);
});

app.addEventListener('pointerout', (e) => {
  const hit = (e.target as HTMLElement).closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (!hit) return;
  // Abaikan perpindahan antar titik di grafik yang sama.
  const to = (e.relatedTarget as HTMLElement | null)?.closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (to && to.parentElement === hit.parentElement) return;
  const wrap = hit.closest<HTMLElement>('.chart-wrap');
  if (wrap) clearHighlight(wrap);
});

// Navigasi keyboard: Tab masuk ke grafik, panah kiri/kanan berpindah titik.
app.addEventListener('focusin', (e) => {
  const hit = (e.target as HTMLElement).closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (!hit) return;
  const wrap = hit.closest<HTMLElement>('.chart-wrap');
  if (wrap) highlightPoint(wrap, hit);
});

app.addEventListener('focusout', (e) => {
  const hit = (e.target as HTMLElement).closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (!hit) return;
  const wrap = hit.closest<HTMLElement>('.chart-wrap');
  if (wrap) clearHighlight(wrap);
});

app.addEventListener('keydown', (e) => {
  const hit = (e.target as HTMLElement).closest?.('.ch-hit') as HTMLElement | null | undefined;
  if (!hit) return;
  const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!delta) return;
  e.preventDefault();
  const all = [...hit.parentElement!.querySelectorAll<HTMLElement>('.ch-hit')];
  const next = all[all.indexOf(hit) + delta];
  if (next) next.focus();
});
