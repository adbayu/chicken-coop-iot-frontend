import { renderHomeDashboard } from './home-dashboard.ts';
import { renderMonitorDashboard } from './monitor-dashboard.ts';
import { getTimeTheme, normalizeThemePreference } from './time-theme.ts';
import { attachScrollReveal } from './scroll-reveal.ts';
import { hydrateLottie, lottieSlot } from './lottie.ts';
import { attachFeatureEntryCards, shouldPlayFeatureEntry } from './feature-entry.ts';
import { api, ApiError, MUSIC_TRACKS, type CoopSummary, type Dashboard, type TelemetryPoint, type User } from './api.ts';
import { ACTUATOR_OF, getDashboardModel, normalizePage, parseVolume, toChartSeries, type ControlKey } from './state.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const liveAnnouncer = document.querySelector<HTMLElement>('#live-announcer');

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** Kolom form bernama; null bila tidak ada. */
const field = (form: HTMLFormElement, name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
let scrollRevealCleanup = () => {};
let lastRenderedPageId: string | null = null;

let user: User | null = null;
let coops: CoopSummary[] = [];
let coopId = '';
let dashboard: Dashboard | null = null;
let history: TelemetryPoint[] = [];
let loadError = '';
/** Perintah yang masih menunggu perangkat, per tombol. */
const pending = new Set<ControlKey>();
const THEME_PREFERENCE_STORAGE_KEY = 'smart-poultry-theme-preference-v1';
let themePreference = readSavedThemePreference();

interface PageDef { id: string; label: string; mobileLabel: string; icon: string; title: string; subtitle: string }

const pages: PageDef[] = [
  { id: 'home', label: 'Beranda', mobileLabel: 'Home', icon: 'home', title: 'Ringkasan kandang', subtitle: 'Kondisi ayam dan perangkat.' },
  { id: 'monitor', label: 'Monitoring', mobileLabel: 'Pantau', icon: 'activity', title: 'Monitoring', subtitle: 'Udara dan status perangkat.' },
  { id: 'controls', label: 'Kontrol', mobileLabel: 'Kontrol', icon: 'sliders', title: 'Kontrol kandang', subtitle: 'Pompa air, lampu, dan musik.' },
  { id: 'camera', label: 'Kamera', mobileLabel: 'Kamera', icon: 'camera', title: 'Kamera kandang', subtitle: 'Area kandang.' },
  { id: 'notifications', label: 'Notifikasi', mobileLabel: 'Notif.', icon: 'bell', title: 'Notifikasi', subtitle: 'Pemberitahuan kandang.' },
  { id: 'profile', label: 'Profil', mobileLabel: 'Profil', icon: 'user', title: 'Profil pengguna', subtitle: 'Informasi akun pengguna.' },
];

const iconPaths: Record<string, string> = {
  home: '<path d="m3 10 9-7 9 7"/><path d="M5 9.5V21h14V9.5M9 21v-6h6v6"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  camera: '<path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  water: '<path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  feed: '<path d="M4 10h16l-1.5 9h-13L4 10Z"/><path d="M7 7c1-2 3-2 4 0M13 7c1-2 3-2 4 0M8 14h.01M12 14h.01M16 14h.01"/>',
  light: '<path d="M9 18h6M10 21h4M8.5 14.5A7 7 0 1 1 15.5 14.5c-.9.7-1.3 1.4-1.5 2.5h-4c-.2-1.1-.6-1.8-1.5-2.5Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  moon: '<path d="M20.7 14.3A8 8 0 0 1 9.7 3.3 8 8 0 1 0 20.7 14.3Z"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.9"/>',
  mail: '<rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.4"/><path d="m3.6 7 8.4 6.2L20.4 7"/>',
  phone: '<path d="M6.4 3.4h3.2l1.6 4-2.2 1.6a12 12 0 0 0 6 6l1.6-2.2 4 1.6v3.2a2 2 0 0 1-2.2 2A17.4 17.4 0 0 1 4.4 5.6a2 2 0 0 1 2-2.2Z"/>',
};

function icon(name: string, className = ''): string {
  const paths = iconPaths[name] || iconPaths.info;
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function escapeHTML(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => (({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }) as Record<string, string>)[char]!);
}

function getBrowserStorage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return window[name];
  } catch {
    return null;
  }
}

function readSavedThemePreference() {
  try {
    return normalizeThemePreference(getBrowserStorage('localStorage')?.getItem(THEME_PREFERENCE_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

function saveThemePreference() {
  try {
    getBrowserStorage('localStorage')?.setItem(THEME_PREFERENCE_STORAGE_KEY, themePreference);
  } catch {
    return false;
  }
  return true;
}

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

function renderTimeThemeControls(date = new Date()) {
  const theme = getTimeTheme(date, themePreference);
  const zone = localTimeZoneLabel(date);
  const clock = [theme.clock, zone].filter(Boolean).join(' ');
  const modeLabel = themePreference === 'auto' ? 'Otomatis' : 'Manual';
  const readoutClass = `time-theme-readout${themePreference === 'auto' ? '' : ' is-manual'}`;
  const readoutLabel = themePreference === 'auto'
    ? `Siklus otomatis, ${theme.periodLabel}, ${clock}`
    : `Kembali ke tema otomatis, sekarang ${theme.periodLabel} ${clock}`;
  const readout = themePreference === 'auto'
    ? `<div class="${readoutClass}" data-period="${theme.period}" data-mode="auto" aria-label="${readoutLabel}">`
    : `<button class="${readoutClass}" data-period="${theme.period}" data-mode="${themePreference}" type="button" data-action="set-auto-theme" aria-label="${readoutLabel}" title="Kembali ke otomatis">`;
  const closeReadout = themePreference === 'auto' ? '</div>' : '</button>';
  return `<div class="time-theme-controls">${readout}<time class="live-clock" id="live-clock" datetime="${date.toISOString()}">${theme.clock}</time>${zone ? `<span class="time-zone-label" id="time-zone-label">${escapeHTML(zone)}</span>` : ''}<span class="time-period-label" id="time-period-label">${theme.periodLabel}</span><span class="time-mode-label" id="time-mode-label">${modeLabel}</span>${closeReadout}<button class="theme-mode-toggle${theme.colorMode === 'dark' ? ' is-active' : ''}" type="button" data-action="toggle-dark-mode" aria-pressed="${theme.colorMode === 'dark'}" aria-label="${theme.colorMode === 'dark' ? 'Matikan mode gelap' : 'Nyalakan mode gelap'}" title="${theme.colorMode === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}"><span class="theme-mode-icon">${icon(theme.colorMode === 'dark' ? 'sun' : 'moon')}</span><span class="theme-mode-label theme-mode-label-full">Dark Mode</span><span class="theme-mode-label theme-mode-label-short">${theme.colorMode === 'dark' ? 'Gelap' : 'Terang'}</span></button></div>`;
}

function applyTimeTheme(date = new Date()) {
  const theme = getTimeTheme(date, themePreference);
  const root = document.documentElement;
  root.dataset.timePeriod = theme.period;
  root.dataset.colorMode = theme.colorMode;
  root.dataset.themePreference = themePreference;
  root.style.colorScheme = theme.colorMode;
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) themeColor.content = theme.colorMode === 'dark' ? '#0A1A11' : theme.period === 'sore' ? '#FFE9B8' : '#FFF4D8'; // = --ds-canvas per tema (tokens.css)

  const clockLabel = [theme.clock, localTimeZoneLabel(date)].filter(Boolean).join(' ');
  const clock = document.querySelector<HTMLTimeElement>('#live-clock');
  if (clock) {
    clock.textContent = theme.clock;
    clock.dateTime = date.toISOString();
  }
  const zoneLabel = document.querySelector('#time-zone-label');
  if (zoneLabel) zoneLabel.textContent = localTimeZoneLabel(date);
  const periodLabel = document.querySelector('#time-period-label');
  if (periodLabel) periodLabel.textContent = theme.periodLabel;
  const modeLabel = document.querySelector('#time-mode-label');
  if (modeLabel) modeLabel.textContent = themePreference === 'auto' ? 'Otomatis' : 'Manual';
  const readout = document.querySelector<HTMLElement>('.time-theme-readout');
  if (readout) {
    readout.dataset.period = theme.period;
    readout.dataset.mode = themePreference;
    readout.setAttribute('aria-label', themePreference === 'auto'
      ? `Siklus otomatis, ${theme.periodLabel}, ${clockLabel}`
      : `Kembali ke siklus otomatis, ${theme.periodLabel}, ${clockLabel}`);
  }
  const toggle = document.querySelector<HTMLElement>('.theme-mode-toggle');
  if (toggle) {
    const isDark = theme.colorMode === 'dark';
    toggle.setAttribute('aria-pressed', String(isDark));
    toggle.setAttribute('aria-label', isDark ? 'Matikan mode gelap' : 'Nyalakan mode gelap');
    toggle.title = isDark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap';
    toggle.classList.toggle('is-active', isDark);
    const toggleIcon = toggle.querySelector('.theme-mode-icon');
    if (toggleIcon) toggleIcon.innerHTML = icon(isDark ? 'sun' : 'moon');
    const toggleModeLabel = toggle.querySelector('.theme-mode-label-short');
    if (toggleModeLabel) toggleModeLabel.textContent = isDark ? 'Gelap' : 'Terang';
  }
  return theme;
}

function currentPage() {
  return normalizePage(window.location.hash.replace(/^#\/?/, ''));
}

function sectionHeading(title: string, detail?: string, action = ''): string {
  return `<div class="section-heading"><div><h2>${title}</h2><p>${detail}</p></div>${action}</div>`;
}

function statePill(label: string, tone = 'neutral'): string {
  return `<span class="state-pill tone-${tone}"><span class="state-dot" aria-hidden="true"></span>${label}</span>`;
}

function trendChart(title: string, values: number[], labels: string[], unit: string, color: string): string {
  const width = 560;
  const height = 148;
  const padding = 16;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum || 1;
  const coordinates = values.map((value, index) => {
    const x = padding + (index * (width - padding * 2)) / Math.max(values.length - 1, 1);
    const y = height - padding - ((value - minimum) / range) * (height - padding * 2);
    return [x, y];
  });
  const points = coordinates.map(([x, y]) => `${x},${y}`).join(' ');
  return `<article class="trend-card"><div class="trend-card-head"><div><h3>${title}</h3><p>30 menit terakhir</p></div><span class="trend-unit">${unit}</span></div>
    <svg class="trend-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik ${title}">
      <line x1="${padding}" y1="40" x2="${width - padding}" y2="40" class="chart-gridline"/><line x1="${padding}" y1="78" x2="${width - padding}" y2="78" class="chart-gridline"/><line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" class="chart-gridline"/>
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${coordinates.map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="4" fill="var(--surface)" stroke="${color}" stroke-width="2"><title>${labels[index]}: ${values[index]} ${unit}</title></circle>`).join('')}
    </svg>
    <div class="trend-axis"><span>${labels[0]}</span><span>${labels[labels.length - 1]}</span></div>
  </article>`;
}

function navLink(page: PageDef, activePage: string, mobile = false): string {
  const active = page.id === activePage;
  const label = mobile ? page.mobileLabel : page.label;
  return `<a class="nav-link${active ? ' is-active' : ''}" href="#/${page.id}" data-page="${page.id}"${active ? ' aria-current="page"' : ''}>${icon(page.icon)}<span>${label}</span></a>`;
}

const model = () => getDashboardModel(user?.name ?? '', dashboard);

function renderNoCoop(): string {
  return `<div class="page-stack"><section class="surface-card"><div class="empty-state"><span class="empty-icon">${icon('info')}</span><h3>${loadError ? 'Data belum dapat dimuat' : 'Belum ada kandang'}</h3><p>${escapeHTML(loadError || 'Minta admin menautkan akun ini ke sebuah kandang.')}</p></div></section></div>`;
}

function renderHome() {
  if (!dashboard) return renderNoCoop();
  return renderHomeDashboard(model(), { escapeHTML, icon, sectionHeading, statePill });
}

function renderMonitor() {
  if (!dashboard) return renderNoCoop();
  return renderMonitorDashboard({
    ...model(),
    temperature: toChartSeries(history, 'temperatureC'),
    humidity: toChartSeries(history, 'humidityPercent'),
  }, { escapeHTML, icon, sectionHeading, statePill, trendChart });
}

function controlButton(key: ControlKey, label: string, tone: string, on: boolean): string {
  const busy = pending.has(key);
  return `<button class="action-button ${tone}${on ? ' is-active' : ''}" type="button" data-action="toggle-control" data-key="${key}" aria-label="${label}" aria-pressed="${on}"${busy ? ' disabled aria-busy="true"' : ''}><span>${label}</span><span class="button-state">${busy ? 'Menunggu perangkat…' : on ? 'Matikan' : 'Nyalakan'}</span></button>`;
}

function renderControls() {
  if (!dashboard) return renderNoCoop();
  const view = model();
  const { waterPump, lighting, music } = dashboard.actuators;
  return `<div class="page-stack"><figure class="controls-scene-strip"><img src="./src/assets/stitch/coop-controls.jpg" alt="Ilustrasi kandang ayam dengan tenggeran dan tempat pakan"><figcaption>${escapeHTML(view.coopName)} · ${view.connectionLabel}</figcaption></figure><div class="control-grid">
    <article class="surface-card control-card"><div class="control-card-head"><span class="control-icon water-icon">${lottieSlot('droplet', { active: waterPump.on, fallback: icon('water') })}</span><span class="control-kicker">Air minum</span></div><h2>Pompa air</h2><p class="control-description">Nyalakan atau matikan pompa air.</p>
      <div class="control-state-line"><span>Status pompa</span><strong>${view.pumpLabel}</strong></div>
      ${controlButton('waterPump', 'Pompa air', 'action-water', waterPump.on)}
    </article>
    <article class="surface-card control-card"><div class="control-card-head"><span class="control-icon light-icon">${lottieSlot('bulb', { active: lighting.on, fallback: icon('light') })}</span><span class="control-kicker">Pencahayaan</span></div><h2>Lampu kandang</h2><p class="control-description">Nyalakan atau matikan lampu kandang.</p>
      <div class="control-state-line"><span>Status lampu</span><strong>${view.lightingLabel}</strong></div>
      ${controlButton('lighting', 'Lampu kandang', 'action-neutral', lighting.on)}
    </article>
    <article class="surface-card control-card music-control-card"><div class="control-card-head"><span class="control-icon music-icon">${lottieSlot('music', { active: music.on, fallback: icon('music') })}</span><span class="control-kicker">Audio</span></div><h2>Musik kandang</h2><p class="control-description">Atur pemutar dan volume musik.</p>
      <div class="control-state-line"><span>Status musik</span><strong>${view.musicLabel}</strong></div>
      ${controlButton('music', 'Musik kandang', 'action-neutral', music.on)}
      <div class="volume-form"><label for="music-track">Lagu</label><div class="volume-row"><select id="music-track"${pending.has('music') ? ' disabled' : ''}>${MUSIC_TRACKS.map((name, i) => `<option value="${i + 1}"${(music.track ?? 1) === i + 1 ? ' selected' : ''}>${name}</option>`).join('')}</select></div></div>
      <form class="volume-form" id="volume-form"><label for="music-volume">Volume (%)</label><div class="volume-row"><input id="music-volume" name="volume" type="number" inputmode="numeric" min="0" max="100" step="1" value="${music.volume ?? 50}" required><button class="small-action" type="submit">Kirim volume</button></div></form>
    </article>
  </div></div>`;
}

function renderCamera() {
  return `<div class="page-stack"><section class="surface-card camera-view-card">${sectionHeading('Kamera kandang', 'Area kandang.')}
    <div class="empty-state"><span class="empty-icon">${icon('camera')}</span><h3>Kamera belum tersedia</h3><p>Belum ada kamera yang terhubung ke sistem.</p></div>
  </section></div>`;
}

function renderNotifications() {
  return `<div class="page-stack"><section class="surface-card notifications-card">${sectionHeading('Pemberitahuan kandang', 'Peringatan dari kandang.')}
    <div class="empty-state"><span class="empty-icon">${icon('bell')}</span><h3>Belum tersedia</h3><p>Pemberitahuan otomatis belum diaktifkan di server.</p></div>
  </section></div>`;
}

function renderProfile() {
  const name = escapeHTML(user?.name);
  const email = escapeHTML(user?.email);
  const phone = escapeHTML(user?.phone);
  const initial = escapeHTML((user?.name || 'P').slice(0, 1).toUpperCase());
  return `<div class="page-stack"><section class="profile-summary surface-card"><span class="profile-avatar" aria-hidden="true">${initial}</span><div><p class="eyebrow">Akun pengguna</p><h2>${name}</h2><p>${email}</p></div><span class="role-pill">${user?.role === 'admin' ? 'Admin' : 'Pengguna'}</span></section>
    <section class="surface-card profile-form-card">${sectionHeading('Informasi profil', 'Perbarui data akun pengguna.')}
      <form id="profile-form" class="profile-form"><div class="form-field"><label for="profile-name">Nama</label><input id="profile-name" name="name" type="text" maxlength="80" value="${name}" required></div><div class="form-field"><label for="profile-email">Email</label><input id="profile-email" name="email" type="email" value="${email}" readonly></div><div class="form-field"><label for="profile-phone">Nomor telepon</label><input id="profile-phone" name="phone" type="tel" maxlength="30" value="${phone}"></div><p id="profile-message" class="form-message" role="status" aria-live="polite"></p><div class="form-actions"><button class="primary-button" type="submit">Simpan profil</button><button class="secondary-button" type="button" data-action="logout">Keluar akun</button></div></form>
    </section></div>`;
}

const renderers = {
  home: renderHome,
  monitor: renderMonitor,
  controls: renderControls,
  camera: renderCamera,
  notifications: renderNotifications,
  profile: renderProfile,
};

/* ---------- panggung auth (login & daftar) ---------- */

function authBrandPanel({ eyebrow, headline, lede, facts }: { eyebrow: string; headline: string; lede: string; facts: [string, string][] }): string {
  return `<section class="auth-brand">
    <div class="auth-brand-top">
      <a class="auth-brand-link" href="./landing.html" aria-label="Smart Poultry, ke beranda">
        <span class="auth-brand-mark"><img src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="40" height="40" aria-hidden="true"></span>
        <span class="auth-brand-word"><b>Smart Poultry</b><small>Monitoring kandang</small></span>
      </a>
      <div class="auth-brand-tools">
        ${renderTimeThemeControls()}
      </div>
    </div>

    <div class="auth-brand-copy">
      <p class="auth-eyebrow">${eyebrow}</p>
      <h1>${headline}</h1>
      <p class="auth-lede">${lede}</p>
      <ul class="auth-facts">
        ${facts.map(([value, label]) => `<li><b>${value}</b><span>${label}</span></li>`).join('')}
      </ul>
    </div>
  </section>`;
}

function renderLogin() {
  return `<main class="auth-screen">
    ${authBrandPanel({
      eyebrow: 'Monitoring kandang',
      headline: 'Pantau kandang ayam dari satu layar.',
      lede: 'Suhu, kelembapan, pompa air, lampu, dan musik kandang — terbaca dalam sekali lihat.',
      facts: [['SHT30', 'sensor udara'], ['ESP32', 'perangkat kandang'], ['24/7', 'pemantauan']],
    })}

    <section class="auth-panel">
      <div class="auth-card">
        <p class="auth-back"><a href="./landing.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11.5 5.5 5 12l6.5 6.5"/></svg><span>Kembali ke beranda</span></a></p>
        <header class="auth-card-head">
          <span class="auth-mark">${icon('user')}</span>
          <p class="auth-kicker">Akun pengguna</p>
          <h2>Masuk</h2>
          <p class="auth-intro">Masukkan email dan kata sandi akun pengguna.</p>
        </header>

        <form id="login-form" novalidate>
          <div class="auth-field">
            <label for="login-email">Email</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('user')}</span>
              <input id="login-email" name="email" type="email" autocomplete="username" required placeholder="nama@email.com">
            </div>
          </div>
          <div class="auth-field">
            <label for="login-password">Kata sandi</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('lock')}</span>
              <input id="login-password" name="password" type="password" autocomplete="current-password" minlength="8" required placeholder="Masukkan kata sandi">
              <button class="auth-reveal" type="button" data-action="toggle-password" data-target="login-password" aria-label="Tampilkan kata sandi" aria-pressed="false">${icon('eye')}</button>
            </div>
          </div>
          <p id="login-message" class="form-message" role="status" aria-live="polite"></p>
          <button class="auth-submit" type="submit">
            Masuk ke kandang
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/></svg>
          </button>
        </form>

        <p class="auth-switch">Belum punya akun? <a href="#/signup" data-page="signup">Buat akun</a></p>
        <p class="auth-switch">Pengelola kandang? <a href="./admin.html">Masuk panel admin</a></p>
      </div>
    </section>
  </main><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

function renderSignup() {
  return `<main class="auth-screen">
    ${authBrandPanel({
      eyebrow: 'Akun pengguna',
      headline: 'Buat akun kandang.',
      lede: 'Daftarkan profil pengguna untuk membuka halaman pemantauan dan kontrol kandang.',
      facts: [['Gratis', 'tanpa kartu'], ['Server', 'data tersimpan'], ['Aman', 'kata sandi di-hash']],
    })}

    <section class="auth-panel">
      <div class="auth-card">
        <p class="auth-back"><a href="./landing.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11.5 5.5 5 12l6.5 6.5"/></svg><span>Kembali ke beranda</span></a></p>
        <header class="auth-card-head">
          <span class="auth-mark">${icon('user')}</span>
          <p class="auth-kicker">Pendaftaran pengguna</p>
          <h2>Buat akun</h2>
          <p class="auth-intro">Lengkapi informasi akun pengguna.</p>
        </header>

        <form id="signup-form" novalidate>
          <div class="auth-field">
            <label for="signup-name">Nama</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('user')}</span>
              <input id="signup-name" name="name" type="text" maxlength="80" autocomplete="name" required placeholder="Nama pengguna">
            </div>
          </div>
          <div class="auth-field">
            <label for="signup-email">Email</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('mail')}</span>
              <input id="signup-email" name="email" type="email" autocomplete="email" required placeholder="nama@email.com">
            </div>
          </div>
          <div class="auth-field">
            <label for="signup-phone">Nomor telepon <em>opsional</em></label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('phone')}</span>
              <input id="signup-phone" name="phone" type="tel" maxlength="30" autocomplete="tel" placeholder="08xx xxxx xxxx">
            </div>
          </div>
          <div class="auth-field">
            <label for="signup-password">Kata sandi</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('lock')}</span>
              <input id="signup-password" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="Minimal 8 karakter">
              <button class="auth-reveal" type="button" data-action="toggle-password" data-target="signup-password" aria-label="Tampilkan kata sandi" aria-pressed="false">${icon('eye')}</button>
            </div>
          </div>
          <div class="auth-field">
            <label for="signup-confirm">Ulangi kata sandi</label>
            <div class="auth-input-wrap">
              <span class="auth-input-icon" aria-hidden="true">${icon('lock')}</span>
              <input id="signup-confirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required placeholder="Ulangi kata sandi">
            </div>
          </div>
          <p id="signup-message" class="form-message" role="status" aria-live="polite"></p>
          <button class="auth-submit" type="submit">
            Buat akun pengguna
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/></svg>
          </button>
        </form>

        <p class="auth-switch">Sudah punya akun? <a href="#/login" data-page="login">Masuk</a></p>
      </div>
    </section>
  </main><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

function renderNotificationBell() {
  return `<a class="notification-shortcut" href="#/notifications" data-page="notifications" aria-label="Notifikasi">${icon('bell')}<span class="notification-shortcut-label">Notifikasi</span></a>`;
}

function renderCoopPicker(): string {
  if (coops.length < 2) return '';
  return `<select id="coop-picker" aria-label="Pilih kandang">${coops.map((c) => `<option value="${escapeHTML(c.id)}"${c.id === coopId ? ' selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}</select>`;
}

function renderNavigation(activePage: string, mobile = false): string {
  return pages.map((page) => {
    const active = page.id === activePage;
    const label = mobile ? page.mobileLabel : page.label;
    return `<a class="nav-link${active ? ' is-active' : ''}" href="#/${page.id}" data-page="${page.id}"${active ? ' aria-current="page"' : ''}>${icon(page.icon)}<span>${label}</span></a>`;
  }).join('');
}

function renderSidebarFoot() {
  const dark = getTimeTheme(new Date(), themePreference).colorMode === 'dark';
  const displayName = user?.name || 'Pengguna';
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return `<div class="sidebar-foot">
    <button class="nav-link sidebar-action" type="button" data-action="toggle-dark-mode" title="Ganti tema">${icon(dark ? 'sun' : 'moon')}<span>Tema ${dark ? 'Gelap' : 'Terang'}</span></button>
    <button class="nav-link sidebar-action" type="button" data-action="logout" title="Keluar">${icon('logout')}<span>Keluar</span></button>
    <div class="sidebar-user"><span class="sidebar-avatar" aria-hidden="true">${escapeHTML(initials)}</span><span class="sidebar-user-copy"><strong>${escapeHTML(displayName)}</strong><small>Pengguna</small></span></div>
  </div>`;
}

function renderApp() {
  scrollRevealCleanup();
  scrollRevealCleanup = () => {};
  applyTimeTheme();
  let pageId = currentPage();
  const publicRoute = pageId === 'login' || pageId === 'signup';
  if (!user && !publicRoute) {
    window.location.hash = '#/login';
    return;
  }
  if (user && publicRoute) {
    window.location.hash = '#/home';
    return;
  }
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const playFeatureEntry = shouldPlayFeatureEntry(lastRenderedPageId, pageId);
  lastRenderedPageId = pageId;
  if (pageId === 'login') {
    app.innerHTML = renderLogin();
    return;
  }
  if (pageId === 'signup') {
    app.innerHTML = renderSignup();
    return;
  }
  const page = pages.find((item) => item.id === pageId) || pages[0];
  app.innerHTML = `<div class="app-shell"><aside class="sidebar" aria-label="Navigasi pengguna"><a class="brand" href="#/home" data-page="home"><span class="brand-name">Smart Poultry</span><span class="brand-caption">Monitoring ayam</span></a><div class="sidebar-label">Menu pengguna</div><nav class="nav-list">${renderNavigation(pageId)}</nav>${renderSidebarFoot()}</aside>
    <div class="main-area"><header class="topbar"><div class="page-context"><p>Monitoring kandang</p><h1 id="page-title" tabindex="-1">${page.title}</h1><span>${page.subtitle}</span></div><div class="topbar-meta">${renderCoopPicker()}${pageId === 'home' ? '' : `<div class="connection-state"><span class="status-mark" aria-hidden="true"></span><span>${model().connectionLabel}</span></div>`}${renderTimeThemeControls()}${renderNotificationBell()}<a class="profile-shortcut" href="#/profile" data-page="profile" aria-label="Buka profil">${icon('user')}</a></div></header><main class="page-content" id="main-content" tabindex="-1">${renderers[pageId]()}</main></div>
    <nav class="bottom-nav" aria-label="Navigasi utama">${renderNavigation(pageId, true)}</nav><div class="toast" id="toast" role="status" aria-live="polite"></div></div>`;
  hydrateLottie(app);
  const mainContent = document.querySelector<HTMLElement>('#main-content');
  if (playFeatureEntry) attachFeatureEntryCards(mainContent, prefersReducedMotion ? 80 : 100);
  scrollRevealCleanup = attachScrollReveal(mainContent, {
    prefersReducedMotion,
    IntersectionObserver: window.IntersectionObserver,
  });
  applyTimeTheme();
}

let toastTimer: number | undefined;

function showToast(message: string): void {
  const toast = document.querySelector<HTMLElement>('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2400);
  if (liveAnnouncer) liveAnnouncer.textContent = message;
}

function showFormMessage(id: string, message: string): void {
  const element = document.querySelector(`#${id}`);
  if (element) element.textContent = message;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function endSession(): void {
  user = null; coops = []; coopId = ''; dashboard = null; history = []; loadError = '';
  pending.clear();
}

/** 401 = sesi habis: kembali ke halaman masuk. Selain itu kembalikan pesan untuk ditampilkan. */
function handleError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401 && user) {
    endSession();
    window.location.hash = '#/login';
  }
  return errorMessage(error);
}

let refreshing = false;

async function loadCoop(): Promise<void> {
  if (!coopId) return;
  const wanted = coopId;
  const [next, telemetry] = await Promise.all([api.dashboard(wanted), api.telemetry(wanted, new Date(Date.now() - 30 * 60_000))]);
  if (wanted !== coopId || !user) return;
  dashboard = next;
  history = telemetry.points;
  loadError = '';
}

async function loadSession(): Promise<void> {
  const session = await api.me();
  user = session.user;
  coops = session.coops;
  if (!coops.some((c) => c.id === coopId)) coopId = coops[0]?.id ?? '';
  try {
    await loadCoop();
  } catch (error) {
    loadError = handleError(error);
  }
}

/** Render ulang hanya bila tidak sedang mengetik, supaya isian tidak hilang. */
function renderIfIdle(): void {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement) return;
  const focusKey = active instanceof HTMLElement ? active.dataset.key : undefined;
  renderApp();
  if (focusKey) app.querySelector<HTMLElement>(`[data-key="${focusKey}"]`)?.focus({ preventScroll: true });
}

async function refresh(): Promise<void> {
  if (refreshing || !user || !coopId || document.hidden) return;
  refreshing = true;
  const before = JSON.stringify([dashboard, history.at(-1), loadError]);
  try {
    await loadCoop();
  } catch (error) {
    loadError = handleError(error);
    if (dashboard) dashboard = { ...dashboard, connection: { ...dashboard.connection, online: false } };
  } finally {
    refreshing = false;
  }
  if (before !== JSON.stringify([dashboard, history.at(-1), loadError])) renderIfIdle();
}

/** Kirim perintah lalu tunggu konfirmasi perangkat (server mengedaluwarsakan setelah 60 detik). */
async function runCommand(key: ControlKey, body: { on: boolean; volume?: number; track?: number }): Promise<void> {
  if (!coopId || pending.has(key)) return;
  const target = coopId;
  pending.add(key);
  renderApp();
  let message: string;
  try {
    let { command } = await api.sendCommand(target, ACTUATOR_OF[key], body);
    for (let attempt = 0; attempt < 35 && user && (command.status === 'pending' || command.status === 'sent'); attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      ({ command } = await api.command(command.id));
    }
    message = command.status === 'done' ? 'Perangkat menjalankan perintah.'
      : command.status === 'failed' ? `Perangkat gagal: ${command.error ?? 'tanpa keterangan'}`
        : 'Perangkat tidak merespons. Periksa daya dan Wi-Fi.';
    await loadCoop();
  } catch (error) {
    message = handleError(error);
  }
  pending.delete(key);
  renderIfIdle();
  showToast(message);
}

async function withBusyForm(form: HTMLFormElement, messageId: string, task: () => Promise<void>): Promise<void> {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (button?.disabled) return;
  if (button) button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  showFormMessage(messageId, 'Memproses…');
  try {
    await task();
  } catch (error) {
    showFormMessage(messageId, handleError(error));
  } finally {
    form.removeAttribute('aria-busy');
    if (button?.isConnected) button.disabled = false;
  }
}

async function enterApp(): Promise<void> {
  await loadSession();
  window.location.hash = '#/home';
}

async function submitLogin(form: HTMLFormElement) {
  const email = String(field(form, 'email')?.value ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) {
    showFormMessage('login-message', 'Masukkan alamat email yang benar.');
    field(form, 'email')?.focus();
    return;
  }
  if (!form.reportValidity()) return;
  const password = field(form, 'password')?.value ?? '';
  await withBusyForm(form, 'login-message', async () => {
    await api.login(email, password);
    await enterApp();
  });
}

async function submitSignup(form: HTMLFormElement) {
  const value = (name: string) => String(field(form, name)?.value ?? '');
  const invalid = (message: string, name: string) => {
    showFormMessage('signup-message', message);
    field(form, name)?.focus();
  };
  if (!value('name').trim()) return invalid('Masukkan nama pengguna.', 'name');
  if (!EMAIL.test(value('email').trim())) return invalid('Masukkan email yang benar.', 'email');
  if (value('password').length < 8) return invalid('Kata sandi minimal 8 karakter.', 'password');
  if (value('password') !== value('confirmPassword')) return invalid('Kata sandi belum sama.', 'confirmPassword');
  await withBusyForm(form, 'signup-message', async () => {
    await api.register({ name: value('name').trim(), email: value('email').trim().toLowerCase(), phone: value('phone').trim(), password: value('password') });
    await enterApp();
  });
}

async function submitProfile(form: HTMLFormElement) {
  if (!form.reportValidity()) return;
  await withBusyForm(form, 'profile-message', async () => {
    const result = await api.updateMe({ name: field(form, 'name')!.value.trim(), phone: field(form, 'phone')!.value.trim() });
    user = result.user;
    renderApp();
    showToast('Profil disimpan.');
  });
}

app.addEventListener('submit', async (event) => {
  if ((event.target as HTMLElement).id === 'login-form') {
    event.preventDefault();
    await submitLogin(event.target as HTMLFormElement);
  } else if ((event.target as HTMLElement).id === 'signup-form') {
    event.preventDefault();
    await submitSignup(event.target as HTMLFormElement);
  } else if ((event.target as HTMLElement).id === 'profile-form') {
    event.preventDefault();
    await submitProfile(event.target as HTMLFormElement);
  } else if ((event.target as HTMLElement).id === 'volume-form') {
    event.preventDefault();
    const input = field(event.target as HTMLFormElement, 'volume')!;
    if (!input.reportValidity()) return;
    try {
      const volume = parseVolume(input.value);
      input.blur();
      await runCommand('music', { on: dashboard?.actuators.music.on ?? false, volume });
    } catch (error) {
      showToast(errorMessage(error));
    }
  }
});

app.addEventListener('click', async (event) => {
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-page]')) return;
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="set-auto-theme"]')) {
    themePreference = 'auto';
    saveThemePreference();
    renderApp();
    showToast('Tema otomatis mengikuti waktu perangkat.');
    return;
  }
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-dark-mode"]')) {
    const currentMode = getTimeTheme(new Date(), themePreference).colorMode;
    themePreference = currentMode === 'dark' ? 'light' : 'dark';
    saveThemePreference();
    renderApp();
    showToast(themePreference === 'dark' ? 'Mode gelap diaktifkan.' : 'Mode terang manual diaktifkan.');
    return;
  }
  const revealBtn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-password"]');
  if (revealBtn) {
    const input = document.querySelector<HTMLInputElement>(`#${revealBtn.dataset.target}`);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    revealBtn.setAttribute('aria-pressed', String(show));
    revealBtn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    revealBtn.classList.toggle('is-on', show);
    return;
  }
  const toggle = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-control"]');
  if (toggle && dashboard) {
    const key = toggle.dataset.key as ControlKey;
    await runCommand(key, { on: !dashboard.actuators[key].on });
    return;
  }
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="logout"]')) {
    try {
      await api.logout();
    } catch (error) {
      showToast(errorMessage(error)); // sesi server masih hidup: jangan pura-pura sudah keluar
      return;
    }
    endSession();
    window.location.hash = '#/login';
  }
});

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  renderApp();
  app.querySelector<HTMLElement>('#page-title')?.focus({ preventScroll: true });
});

app.addEventListener('change', async (event) => {
  const picker = event.target as HTMLSelectElement;
  if (picker.id === 'music-track' && dashboard) {
    picker.blur();
    await runCommand('music', { on: dashboard.actuators.music.on, track: Number(picker.value) });
    return;
  }
  if (picker.id !== 'coop-picker') return;
  coopId = picker.value;
  dashboard = null;
  history = [];
  try {
    await loadCoop();
  } catch (error) {
    loadError = handleError(error);
  }
  picker.blur();
  renderApp();
});

if (!window.location.hash) window.location.hash = '#/login';
applyTimeTheme();
// Pulihkan sesi dari cookie sebelum render pertama, agar halaman masuk tidak berkedip.
let bootError = '';
try {
  await loadSession();
  if (['login', 'signup'].includes(currentPage())) window.location.hash = '#/home';
} catch (error) {
  if (!(error instanceof ApiError && error.status === 401)) bootError = errorMessage(error);
}
renderApp();
if (bootError) showToast(bootError);
window.setInterval(() => void refresh(), 10_000);
window.setInterval(() => applyTimeTheme(), 15_000);
window.addEventListener('focus', () => applyTimeTheme());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) applyTimeTheme();
});
