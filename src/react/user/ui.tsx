import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getTimeTheme, type ThemePreference } from '../../time-theme.ts';
import { setLottieActive } from '../../lottie.ts';

const PATHS: Record<string, ReactNode> = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9.5V21h14V9.5M9 21v-6h6v6" /></>,
  activity: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  sliders: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="8" cy="18" r="2" /></>,
  camera: <><path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v11H3V8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.5" /></>,
  egg: <><path d="M12 3c3.6 0 6.5 5.2 6.5 9.6A6.5 6.5 0 0 1 5.5 12.6C5.5 8.2 8.4 3 12 3Z" /><path d="M9 14.5c.4 1.4 1.6 2.4 3 2.5" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><path d="M4 7.5V18a2 2 0 0 0 2 2h14V8H6.5A2.5 2.5 0 0 1 4 5.5" /><path d="M16.5 14h.01" /></>,
  leaf: <><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19c3-4 6-7 10-9" /></>,
  feather: <><path d="M20 4c-7 0-13 5-13 12v4" /><path d="M20 4c0 8-5 12-11 12M7 16h6" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  download: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
  edit: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></>,
  chat: <><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19.1L4 20Z" /><path d="M9 10.5h6M9 13.5h4" /></>,
  send: <><path d="M21 3 3 10.5l7 2.5 2.5 7L21 3Z" /><path d="m10 13 4-4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />,
  wifi: <><path d="M2.8 9a14 14 0 0 1 18.4 0M5.8 12.4a9.6 9.6 0 0 1 12.4 0M8.9 15.8a5 5 0 0 1 6.2 0" /><path d="M12 19.2h.01" /></>,
  thermometer: <><path d="M10 13.6V5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0Z" /><path d="M12 11v5" /></>,
  droplet: <path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  water: <><path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z" /><path d="M9 15a3 3 0 0 0 3 3" /></>,
  light: <path d="M9 18h6M10 21h4M8.5 14.5A7 7 0 1 1 15.5 14.5c-.9.7-1.3 1.4-1.5 2.5h-4c-.2-1.1-.6-1.8-1.5-2.5Z" />,
  music: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  alert: <><path d="M10.3 4.2 2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" /><path d="M12 9.5v4.5M12 17.2h.01" /></>,
  chart: <><path d="M4 20h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  moon: <path d="M20.7 14.3A8 8 0 0 1 9.7 3.3 8 8 0 1 0 20.7 14.3Z" />,
  lock: <><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  eye: <><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.9" /></>,
  mail: <><rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.4" /><path d="m3.6 7 8.4 6.2L20.4 7" /></>,
  phone: <path d="M6.4 3.4h3.2l1.6 4-2.2 1.6a12 12 0 0 0 6 6l1.6-2.2 4 1.6v3.2a2 2 0 0 1-2.2 2A17.4 17.4 0 0 1 4.4 5.6a2 2 0 0 1 2-2.2Z" />,
};

export function Icon({ name }: { name: string }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name] ?? PATHS.info}</svg>;
}

export function SectionHeading({ title, detail }: { title: string; detail: string }) {
  return <div className="section-heading"><div><h2>{title}</h2><p>{detail}</p></div></div>;
}

export function StatePill({ label, active }: { label: string; active: boolean }) {
  return <span className={`state-pill tone-${active ? 'active' : 'neutral'}`}><span className="state-dot" aria-hidden="true" />{label}</span>;
}

export function Empty({ icon, title, detail }: { icon: string; title: string; detail: string }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name={icon} /></span><h3>{title}</h3><p>{detail}</p></div>;
}

/** Wadah animasi untuk hydrateLottie(); ikon tetap tampil sampai animasinya siap. */
export function Lottie({ name, active, fallback }: { name: string; active: boolean; fallback: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => setLottieActive(ref.current, active), [active]);
  return <span ref={ref} className="lottie" data-lottie={name} data-lottie-mode="state" data-lottie-active={active} aria-hidden="true"><span className="lottie-fallback"><Icon name={fallback} /></span></span>;
}

/* ---------- tema mengikuti waktu ---------- */

const THEME_KEY = 'smart-poultry-theme-preference-v1';
const INDONESIA_ZONES: Record<string, string> = { 'Asia/Jakarta': 'WIB', 'Asia/Pontianak': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };

function zoneLabel(date: Date): string {
  try {
    return INDONESIA_ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone]
      ?? new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

function savedPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return value === 'dark' || value === 'light' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function useTimeTheme(notify: (text: string) => void) {
  const [preference, setPreference] = useState<ThemePreference>(savedPreference);
  const [now, setNow] = useState(() => new Date());
  const theme = getTimeTheme(now, preference);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 15_000);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.timePeriod = theme.period;
    root.dataset.colorMode = theme.colorMode;
    root.dataset.themePreference = preference;
    root.style.colorScheme = theme.colorMode;
    // = --ds-canvas per tema (tokens.css)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colorMode === 'dark' ? '#0A1A11' : theme.period === 'sore' ? '#FFE9B8' : '#FFF4D8');
  }, [theme.period, theme.colorMode, preference]);

  const choose = (next: ThemePreference, message: string) => {
    setPreference(next);
    setNow(new Date());
    try { window.localStorage.setItem(THEME_KEY, next); } catch { /* berlaku selama halaman terbuka */ }
    notify(message);
  };

  return {
    preference, now, theme, zone: zoneLabel(now),
    setAuto: () => choose('auto', 'Tema otomatis mengikuti waktu perangkat.'),
    toggleDark: () => (theme.colorMode === 'dark' ? choose('light', 'Mode terang manual diaktifkan.') : choose('dark', 'Mode gelap diaktifkan.')),
  };
}

export type TimeTheme = ReturnType<typeof useTimeTheme>;

export function TimeThemeControls({ time }: { time: TimeTheme }) {
  const { preference, now, theme, zone, setAuto, toggleDark } = time;
  const auto = preference === 'auto';
  const dark = theme.colorMode === 'dark';
  const clock = [theme.clock, zone].filter(Boolean).join(' ');
  const readout = <>
    <time className="live-clock" id="live-clock" dateTime={now.toISOString()}>{theme.clock}</time>
    {zone && <span className="time-zone-label">{zone}</span>}
    <span className="time-period-label">{theme.periodLabel}</span>
    <span className="time-mode-label">{auto ? 'Otomatis' : 'Manual'}</span>
  </>;
  return <div className="time-theme-controls">
    {auto
      ? <div className="time-theme-readout" data-period={theme.period} data-mode="auto" aria-label={`Siklus otomatis, ${theme.periodLabel}, ${clock}`}>{readout}</div>
      : <button className="time-theme-readout is-manual" data-period={theme.period} data-mode={preference} type="button" onClick={setAuto} aria-label={`Kembali ke tema otomatis, sekarang ${theme.periodLabel} ${clock}`} title="Kembali ke otomatis">{readout}</button>}
    <button className={`theme-mode-toggle${dark ? ' is-active' : ''}`} type="button" onClick={toggleDark} aria-pressed={dark} aria-label={dark ? 'Matikan mode gelap' : 'Nyalakan mode gelap'} title={dark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}>
      <span className="theme-mode-icon"><Icon name={dark ? 'sun' : 'moon'} /></span>
      <span className="theme-mode-label theme-mode-label-full">Dark Mode</span>
      <span className="theme-mode-label theme-mode-label-short">{dark ? 'Gelap' : 'Terang'}</span>
    </button>
  </div>;
}
