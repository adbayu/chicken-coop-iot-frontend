import {
  createInitialState,
  getHomeDashboardModel,
  loginUser,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  normalizePage,
  setMusicVolume,
  toggleControl,
  unreadCount,
  updateProfile,
} from './state.ts';
import { getDemoLoginStatus, isValidDemoEmail } from './auth-demo.ts';
import { createAccountSession, navigateToAppRoute, resetDemoAccountSession, startDemoPreview, validateSignupInput } from './auth-flow.ts';
import { loadDemoAccounts, saveDemoAccounts } from './account-storage.ts';
import { renderHomeDashboard } from './home-dashboard.ts';
import { renderMonitorDashboard } from './monitor-dashboard.ts';
import { getTimeTheme, normalizeThemePreference } from './time-theme.ts';
import { attachScrollReveal } from './scroll-reveal.ts';
import { hydrateLottie, lottieSlot } from './lottie.ts';
import { attachFeatureEntryCards, shouldPlayFeatureEntry } from './feature-entry.ts';

const app = document.querySelector<HTMLElement>('#app')!;
const liveAnnouncer = document.querySelector<HTMLElement>('#live-announcer');

const errorMessage = (error: unknown): string => (error instanceof Error ? errorMessage(error) : String(error));
/** Kolom form bernama; null bila tidak ada. */
const field = (form: HTMLFormElement, name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
let scrollRevealCleanup = () => {};
let lastRenderedPageId: string | null = null;
const ACCOUNT_STORAGE_KEY = 'kandang-user-accounts-v1';
const persistentAccountStorage = getBrowserStorage('localStorage');
const legacyAccountStorage = getBrowserStorage('sessionStorage');
let state = createInitialState();
let accounts = loadDemoAccounts(persistentAccountStorage, {
  legacyStorage: legacyAccountStorage,
  legacyKey: ACCOUNT_STORAGE_KEY,
});
const THEME_PREFERENCE_STORAGE_KEY = 'smart-poultry-theme-preference-v1';
let themePreference = readSavedThemePreference();

interface PageDef { id: string; label: string; mobileLabel: string; icon: string; title: string; subtitle: string }

const pages: PageDef[] = [
  { id: 'home', label: 'Beranda', mobileLabel: 'Home', icon: 'home', title: 'Ringkasan kandang', subtitle: 'Kondisi ayam dan perangkat.' },
  { id: 'monitor', label: 'Monitoring', mobileLabel: 'Pantau', icon: 'activity', title: 'Monitoring', subtitle: 'Udara, pakan, air, dan lampu.' },
  { id: 'controls', label: 'Kontrol', mobileLabel: 'Kontrol', icon: 'sliders', title: 'Kontrol kandang', subtitle: 'Valve air, lampu, dan musik.' },
  { id: 'camera', label: 'Kamera', mobileLabel: 'Kamera', icon: 'camera', title: 'Kamera kandang', subtitle: 'Pratinjau area kandang.' },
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

function saveBrowserAccounts() {
  if (!saveDemoAccounts(accounts, persistentAccountStorage)) {
    showToast('Akun hanya tersedia selama halaman ini terbuka.');
  }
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

function renderHome() {
  return renderHomeDashboard(getHomeDashboardModel(state), {
    escapeHTML,
    icon,
    sectionHeading,
    statePill,
  });
}

function renderMonitor() {
  return renderMonitorDashboard({
    ...getHomeDashboardModel(state),
    temperatureSeries: state.chartSeries.temperature,
    humiditySeries: state.chartSeries.humidity,
    chartLabels: state.chartSeries.labels,
  }, {
    icon,
    sectionHeading,
    statePill,
    trendChart,
  });
}

function renderControls() {
  return `<div class="page-stack"><figure class="controls-scene-strip"><img src="./src/assets/stitch/coop-controls.jpg" alt="Pratinjau kandang ayam dengan tenggeran dan tempat pakan"><figcaption>Area tenggeran dan pakan</figcaption></figure><div class="control-grid">
    <article class="surface-card control-card"><div class="control-card-head"><span class="control-icon water-icon">${lottieSlot('droplet', { active: state.controls.waterValve, fallback: icon('water') })}</span><span class="control-kicker">Air minum</span></div><h2>Valve air</h2><p class="control-description">Buka atau tutup aliran air minum.</p>
      <div class="control-state-line"><span>Status valve</span><strong>${state.controls.waterValve ? 'Terbuka' : 'Tertutup'}</strong></div>
      <button class="action-button action-water${state.controls.waterValve ? ' is-active' : ''}" type="button" data-action="toggle-control" data-key="waterValve" aria-label="Valve air minum" aria-pressed="${state.controls.waterValve}"><span>Valve air minum</span><span class="button-state">${state.controls.waterValve ? 'Terbuka' : 'Tertutup'}</span></button>
    </article>
    <article class="surface-card control-card"><div class="control-card-head"><span class="control-icon light-icon">${lottieSlot('bulb', { active: state.controls.lighting, fallback: icon('light') })}</span><span class="control-kicker">Pencahayaan</span></div><h2>Lampu kandang</h2><p class="control-description">Mode cahaya tetap: merah + warm white.</p>
      <div class="control-state-line"><span>Mode cahaya</span><strong>Merah + warm white</strong></div>
      <button class="action-button action-neutral${state.controls.lighting ? ' is-active' : ''}" type="button" data-action="toggle-control" data-key="lighting" aria-label="Lampu kandang" aria-pressed="${state.controls.lighting}"><span>Lampu kandang</span><span class="button-state">${state.controls.lighting ? 'Menyala' : 'Mati'}</span></button>
    </article>
    <article class="surface-card control-card music-control-card"><div class="control-card-head"><span class="control-icon music-icon">${lottieSlot('music', { active: state.controls.music, fallback: icon('music') })}</span><span class="control-kicker">Audio</span></div><h2>Musik klasik</h2><p class="control-description">Atur pemutar dan volume musik.</p>
      <div class="control-state-line"><span>Status musik</span><strong>${state.controls.music ? 'Menyala' : 'Mati'}</strong></div>
      <button class="action-button action-neutral${state.controls.music ? ' is-active' : ''}" type="button" data-action="toggle-control" data-key="music" aria-label="Musik klasik" aria-pressed="${state.controls.music}"><span>Musik klasik</span><span class="button-state">${state.controls.music ? 'Menyala' : 'Mati'}</span></button>
      <form class="volume-form" id="volume-form"><label for="music-volume">Volume (%)</label><div class="volume-row"><input id="music-volume" name="volume" type="number" inputmode="numeric" min="0" max="100" step="1" value="${state.musicVolume}" required><button class="small-action" type="submit">Simpan volume</button></div></form>
    </article>
  </div></div>`;
}

function renderCamera() {
  return `<div class="page-stack"><section class="surface-card camera-view-card">${sectionHeading('Kamera kandang', 'Pratinjau area kandang.')}
    <div class="camera-viewfinder camera-viewfinder-photo"><img class="camera-view-image" src="./src/assets/stitch/coop-camera.jpg" alt="Pratinjau kandang ayam dengan area pakan dan minum"><div class="camera-photo-label"><span class="state-dot" aria-hidden="true"></span><strong>Kamera belum terhubung</strong></div></div>
  </section></div>`;
}

function renderNotifications() {
  const unread = unreadCount(state);
  return `<div class="page-stack"><section class="surface-card notifications-card">${sectionHeading('Pemberitahuan kandang', `${unread} belum dibaca.`, unread ? '<button class="small-action" type="button" data-action="mark-all-read">Tandai semua dibaca</button>' : '')}
    <div class="notification-list">${state.notifications.map((item) => `<article class="notification-item${item.read ? ' is-read' : ' is-unread'}"><span class="notification-icon">${icon(item.kind === 'feed' ? 'feed' : item.kind === 'control' ? 'light' : 'activity')}</span><div class="notification-copy"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.message)}</p><time>${escapeHTML(item.time)}</time></div>${item.read ? statePill('Dibaca') : `<button class="small-action" type="button" data-action="mark-read" data-notification-id="${escapeHTML(item.id)}">Tandai dibaca</button>`}</article>`).join('')}</div>
    ${state.notifications.length ? '' : `<div class="empty-state"><span class="empty-icon">${icon('bell')}</span><h3>Belum ada pemberitahuan</h3><p>Pemberitahuan baru akan muncul di sini.</p></div>`}
  </section></div>`;
}

function renderProfile() {
  const name = escapeHTML(state.profile.name);
  const email = escapeHTML(state.profile.email);
  const phone = escapeHTML(state.profile.phone);
  const displayName = escapeHTML(state.profile.name || 'Pengguna');
  const initial = escapeHTML((state.profile.name || 'P').slice(0, 1).toUpperCase());
  return `<div class="page-stack"><section class="profile-summary surface-card"><span class="profile-avatar" aria-hidden="true">${initial}</span><div><p class="eyebrow">Akun pengguna</p><h2>${displayName}</h2><p>${email || 'Email belum diisi'}</p></div><span class="role-pill">Pengguna</span></section>
    <section class="surface-card profile-form-card">${sectionHeading('Informasi profil', 'Perbarui data akun pengguna.')}
      <form id="profile-form" class="profile-form"><div class="form-field"><label for="profile-name">Nama</label><input id="profile-name" name="name" type="text" maxlength="80" value="${name}" required></div><div class="form-field"><label for="profile-email">Email</label><input id="profile-email" name="email" type="email" value="${email}" required></div><div class="form-field"><label for="profile-phone">Nomor telepon</label><input id="profile-phone" name="phone" type="tel" maxlength="30" value="${phone}"></div><p id="profile-message" class="form-message" role="status" aria-live="polite"></p><div class="form-actions"><button class="primary-button" type="submit">Simpan profil</button><button class="secondary-button" type="button" data-action="logout">Keluar akun</button></div></form>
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

function renderDemoCryptoNotice() {
  const cryptoAvailable = Boolean(globalThis.crypto?.subtle && globalThis.crypto?.getRandomValues);
  return cryptoAvailable
    ? ''
    : '<p class="login-footnote">Mode demo: kata sandi tidak diverifikasi pada koneksi ini. Untuk autentikasi nyata, gunakan HTTPS dan backend.</p>';
}

/* ---------- panggung auth (login & daftar) ---------- */

function authBrandPanel({ eyebrow, headline, lede, facts }: { eyebrow: string; headline: string; lede: string; facts: [string, string][] }): string {
  return `<section class="auth-brand">
    <div class="auth-brand-top">
      <a class="auth-brand-link" href="./landing.html" aria-label="Smart Poultry, ke beranda">
        <span class="auth-brand-mark"><img src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="40" height="40" aria-hidden="true"></span>
        <span class="auth-brand-word"><b>Smart Poultry</b><small>Monitoring kandang</small></span>
      </a>
      <div class="auth-brand-tools">
        <span class="demo-badge" aria-label="Mode demo">DEMO</span>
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

    <p class="auth-brand-foot">Prototipe front-end · data simulasi</p>
  </section>`;
}

function authSocialRow() {
  return `<div class="auth-alt">
    <span class="auth-alt-label">atau coba tanpa akun</span>
    <div class="auth-alt-actions">
      <button class="auth-alt-btn" type="button" data-action="demo-preview">${icon('user')}Pengguna demo</button>
      <a class="auth-alt-btn" href="./admin.html" data-admin-demo>${icon('sliders')}Admin demo</a>
    </div>
  </div>`;
}

function renderLogin() {
  return `<main class="auth-screen">
    ${authBrandPanel({
      eyebrow: 'Monitoring kandang',
      headline: 'Pantau kandang ayam dari satu layar.',
      lede: 'Suhu, kelembapan, pakan, air minum, pencahayaan, dan kamera kandang — terbaca dalam sekali lihat.',
      facts: [['12', 'ekor tercatat'], ['3', 'kandang'], ['24/7', 'pemantauan']],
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

        ${renderDemoCryptoNotice()}
        ${authSocialRow()}

        <p class="auth-switch">Belum punya akun? <a href="#/signup" data-page="signup">Buat akun</a></p>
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
      facts: [['Gratis', 'tanpa kartu'], ['Lokal', 'tersimpan di browser'], ['Aman', 'kata sandi di-hash']],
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
          <button id="reset-demo-account" class="auth-reset" type="button" data-action="reset-demo-account" hidden>Ganti akun demo dan masuk</button>
          <button class="auth-submit" type="submit">
            Buat akun pengguna
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/></svg>
          </button>
        </form>

        <p class="auth-hint">Akun demo tersimpan secara lokal di browser ini.</p>
        ${renderDemoCryptoNotice()}
        <p class="auth-switch">Sudah punya akun? <a href="#/login" data-page="login">Masuk</a></p>
      </div>
    </section>
  </main><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

function renderNotificationBell() {
  const count = unreadCount(state);
  return `<a class="notification-shortcut" href="#/notifications" data-page="notifications" aria-label="Notifikasi, ${count} belum dibaca">${icon('bell')}<span class="notification-shortcut-label">Notifikasi</span>${count ? `<span class="notification-count">${count}</span>` : ''}</a>`;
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
  const displayName = state.profile.name || 'Pengguna';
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
  if (!state.isAuthenticated && !publicRoute) {
    window.location.hash = '#/login';
    return;
  }
  if (state.isAuthenticated && publicRoute) {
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
    <div class="main-area"><header class="topbar"><div class="page-context"><p>Monitoring kandang</p><h1 id="page-title" tabindex="-1">${page.title}</h1><span>${page.subtitle}</span></div><div class="topbar-meta"><span class="demo-badge" aria-label="Mode demo">DEMO</span>${pageId === 'home' ? '' : `<div class="connection-state"><span class="status-mark" aria-hidden="true"></span><span>${escapeHTML(getHomeDashboardModel(state).connectionLabel)}</span></div>`}${renderTimeThemeControls()}${renderNotificationBell()}<a class="profile-shortcut" href="#/profile" data-page="profile" aria-label="Buka profil">${icon('user')}</a></div></header><main class="page-content" id="main-content" tabindex="-1">${renderers[pageId]()}</main></div>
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

async function submitLogin(form: HTMLFormElement) {
  const emailInput = field(form, 'email');
  const emailValue = String(emailInput?.value ?? '').trim();
  if (!emailValue) {
    showFormMessage('login-message', 'Masukkan alamat email.');
    emailInput?.focus();
    return;
  }
  if (!isValidDemoEmail(emailValue)) {
    showFormMessage('login-message', 'Format email tidak valid. Tanda @ harus berada di antara nama dan domain.');
    emailInput?.focus();
    return;
  }
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const email = emailValue.toLowerCase();
  const password = String(data.get('password') ?? '');
  try {
    const result = await getDemoLoginStatus(accounts, email, password);
    if (result.status === 'not-found') {
      showFormMessage('login-message', `Akun belum terdaftar pada alamat ini (${window.location.origin}). Gunakan alamat/port saat mendaftar, atau daftarkan akun di sini.`);
      return;
    }
    if (result.status === 'wrong-password') {
      showFormMessage('login-message', 'Email ditemukan, tetapi kata sandinya tidak cocok. Untuk akun demo, buka Buat akun dan pilih Ganti akun demo dan masuk.');
      return;
    }
    const account = result.account!;
    state = updateProfile(loginUser(state, email), account.profile);
    navigateToAppRoute(window.location, renderApp, '#/home');
    if (account.credential.mode === 'demo-unverified') {
      showToast('Akun demo aktif; kata sandi tidak diverifikasi pada koneksi ini.');
    }
  } catch {
    showFormMessage('login-message', 'Akun belum dapat dibuka. Periksa kembali email dan kata sandi.');
  }
}

async function submitSignup(form: HTMLFormElement) {
  const resetButton = document.querySelector<HTMLButtonElement>('#reset-demo-account');
  if (resetButton) resetButton.hidden = true;
  const data = new FormData(form);
  const profile = {
    name: data.get('name'),
    email: String(data.get('email') ?? '').trim().toLowerCase(),
    phone: data.get('phone'),
  };
  const password = String(data.get('password') ?? '');
  const confirmation = String(data.get('confirmPassword') ?? '');
  const validation = validateSignupInput(profile, password, confirmation);
  if (validation) {
    const messages: Record<string, string> = {
      'name-required': 'Masukkan nama pengguna.',
      'email-invalid': 'Format email tidak valid. Tanda @ harus berada di antara nama dan domain.',
      'password-too-short': 'Kata sandi minimal 8 karakter.',
      'password-mismatch': 'Kata sandi belum sama.',
    };
    const fields: Record<string, HTMLInputElement | null> = {
      'name-required': field(form, 'name'),
      'email-invalid': field(form, 'email'),
      'password-too-short': field(form, 'password'),
      'password-mismatch': field(form, 'confirmPassword'),
    };
    showFormMessage('signup-message', messages[validation]);
    fields[validation]?.focus();
    return;
  }
  if (!form.reportValidity()) {
    const invalidField = form.querySelector<HTMLElement>(':invalid');
    showFormMessage('signup-message', 'Periksa kembali semua kolom yang wajib diisi.');
    invalidField?.focus();
    return;
  }

  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const originalLabel = submitButton?.textContent ?? 'Buat akun pengguna';
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = 'Membuat akun…';
  }
  form.setAttribute('aria-busy', 'true');
  showFormMessage('signup-message', 'Membuat akun dan menyiapkan sesi masuk…');
  try {
    const result = await createAccountSession(state, accounts, profile, password, confirmation);
    accounts = result.accounts;
    saveBrowserAccounts();
    state = result.state;
    navigateToAppRoute(window.location, renderApp, result.route);
    if (result.accounts[result.state.profile.email]?.credential.mode === 'demo-unverified') {
      showToast('Akun demo dibuat; kata sandi tidak diverifikasi pada koneksi ini.');
    }
  } catch (error) {
    const duplicate = errorMessage(error).includes('already exists');
    if (duplicate && resetButton) resetButton.hidden = false;
    const message = duplicate
      ? 'Email sudah terdaftar dan kata sandinya tidak cocok. Gunakan akun yang ada atau reset akun demo lokal.'
      : errorMessage(error).includes('passwords do not match')
        ? 'Kata sandi belum sama.'
        : errorMessage(error).includes('8 characters')
          ? 'Kata sandi minimal 8 karakter.'
          : errorMessage(error).includes('valid email')
            ? 'Masukkan email yang benar.'
            : errorMessage(error).includes('valid name')
              ? 'Masukkan nama pengguna.'
              : 'Akun belum dapat dibuat. Periksa data yang dimasukkan.';
    showFormMessage('signup-message', message);
  } finally {
    form.removeAttribute('aria-busy');
    if (submitButton?.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = originalLabel;
    }
  }
}

async function resetDemoAccountFromSignup() {
  const form = document.querySelector<HTMLFormElement>('#signup-form');
  if (!form || !form.reportValidity()) return;
  const data = new FormData(form);
  const password = String(data.get('password') ?? '');
  const confirmation = String(data.get('confirmPassword') ?? '');
  if (!window.confirm('Ganti akun demo lokal untuk email ini dengan data dan kata sandi baru?')) return;
  try {
    const result = await resetDemoAccountSession(state, accounts, {
      name: data.get('name'),
      email: data.get('email'),
      phone: data.get('phone'),
    }, password, confirmation);
    accounts = result.accounts;
    saveBrowserAccounts();
    state = result.state;
    navigateToAppRoute(window.location, renderApp, result.route);
    if (result.accounts[result.state.profile.email]?.credential.mode === 'demo-unverified') {
      showToast('Akun demo direset; kata sandi tidak diverifikasi pada koneksi ini.');
    }
  } catch (error) {
    const message = errorMessage(error).includes('passwords do not match')
      ? 'Kata sandi belum sama.'
      : errorMessage(error).includes('8 characters')
        ? 'Kata sandi minimal 8 karakter.'
        : 'Akun demo tidak dapat direset. Periksa kembali data yang dimasukkan.';
    showFormMessage('signup-message', message);
  }
}

function submitProfile(form: HTMLFormElement) {
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  try {
    const updated = updateProfile(state, { name: data.get('name'), email: data.get('email'), phone: data.get('phone') });
    const previousEmail = state.profile.email.toLowerCase();
    const nextEmail = updated.profile.email;
    if (accounts[previousEmail]) {
      if (nextEmail !== previousEmail && accounts[nextEmail]) {
        showFormMessage('profile-message', 'Email sudah digunakan akun lain.');
        return;
      }
      const account = accounts[previousEmail];
      if (nextEmail !== previousEmail) delete accounts[previousEmail];
      accounts[nextEmail] = { ...account, profile: updated.profile };
      saveBrowserAccounts();
    }
    state = updated;
    renderApp();
    showToast('Profil disimpan.');
  } catch (error) {
    showFormMessage('profile-message', errorMessage(error));
  }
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
    submitProfile(event.target as HTMLFormElement);
  } else if ((event.target as HTMLElement).id === 'volume-form') {
    event.preventDefault();
    const input = field(event.target as HTMLFormElement, 'volume')!;
    if (!input.reportValidity()) return;
    try {
      state = setMusicVolume(state, input.value);
      renderApp();
      showToast('Volume diperbarui.');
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
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="demo-preview"]')) {
    const preview = startDemoPreview(state);
    state = preview.state;
    navigateToAppRoute(window.location, renderApp, preview.route);
    showToast('Pratinjau pengguna demo dibuka.');
    return;
  }
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="reset-demo-account"]')) {
    await resetDemoAccountFromSignup();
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
  const controlButton = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-control"]');
  if (controlButton) {
    state = toggleControl(state, controlButton.dataset.key ?? '');
    renderApp();
    showToast('Status perangkat diperbarui.');
    return;
  }
  const readButton = (event.target as HTMLElement).closest<HTMLElement>('[data-action="mark-read"]');
  if (readButton) {
    state = markNotificationRead(state, readButton.dataset.notificationId ?? '');
    renderApp();
    showToast('Notifikasi ditandai dibaca.');
    return;
  }
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="mark-all-read"]')) {
    state = markAllNotificationsRead(state);
    renderApp();
    showToast('Semua notifikasi ditandai dibaca.');
    return;
  }
  if ((event.target as HTMLElement).closest<HTMLElement>('[data-action="logout"]')) {
    state = logoutUser(state);
    window.location.hash = '#/login';
  }
});

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  renderApp();
  app.querySelector<HTMLElement>('#page-title')?.focus({ preventScroll: true });
});

if (!window.location.hash) window.location.hash = '#/login';
renderApp();
window.setInterval(() => applyTimeTheme(), 15_000);
window.addEventListener('focus', () => applyTimeTheme());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) applyTimeTheme();
});
