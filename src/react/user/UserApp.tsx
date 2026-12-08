import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type ActivityItem, type Alert, type CoopSummary, type Dashboard, type User } from '../../api.ts';
import { describeActivity } from '../../activity.ts';
import { describeAlert } from '../../alerts.ts';
import { newestNotificationAt, unreadNotifications } from '../../notify.ts';
import { clearSystemNotifications, initSystemNotify, showSystemNotification } from '../../system-notify.ts';
import { ACTUATOR_OF, getDashboardModel, normalizePage, type ControlKey } from '../../state.ts';
import { attachScrollReveal } from '../../scroll-reveal.ts';
import { attachFeatureEntryCards, shouldPlayFeatureEntry } from '../../feature-entry.ts';
import { hydrateLottie } from '../../lottie.ts';
import { Login, Signup } from './Auth.tsx';
import { Camera, Controls, Home, Monitor, Notifications, Profile, type RunCommand } from './pages.tsx';
import { Eggs } from './Eggs.tsx';
import { Finance } from './Finance.tsx';
import { Tips } from './Tips.tsx';
import { FEATURES } from '../../features.ts';
import { Empty, Icon, TimeThemeControls, useTimeTheme, type TimeTheme } from './ui.tsx';
import '../../tokens.css';
import '../../styles.css';
import '../../user-mobile.css';
import '../../user-theme.css';
import '../../lottie.css';

/** bottom: false = hanya di menu samping (desktop) dan ubin Beranda; navigasi bawah ponsel tetap 6 ikon. */
interface PageDef { id: string; to: string; label: string; mobileLabel: string; icon: string; title: string; subtitle: string; bottom?: false }

const ALL_PAGES: PageDef[] = [
  { id: 'home', to: '/app', label: 'Beranda', mobileLabel: 'Home', icon: 'home', title: 'Ringkasan kandang', subtitle: 'Kondisi ayam dan perangkat.' },
  { id: 'monitor', to: '/app/monitor', label: 'Monitoring', mobileLabel: 'Pantau', icon: 'activity', title: 'Monitoring', subtitle: 'Udara dan status perangkat.' },
  { id: 'controls', to: '/app/controls', label: 'Kontrol', mobileLabel: 'Kontrol', icon: 'sliders', title: 'Kontrol kandang', subtitle: 'Pompa air, lampu, dan musik.' },
  { id: 'eggs', to: '/app/eggs', label: 'Catatan telur', mobileLabel: 'Telur', icon: 'egg', title: 'Catatan telur', subtitle: 'Produksi telur harian dan jumlah ayam.' },
  { id: 'finance', to: '/app/finance', label: 'Untung & HPP', mobileLabel: 'Untung', icon: 'wallet', title: 'Untung & HPP', subtitle: 'Biaya, penjualan ayam, dan keuntungan.', bottom: false },
  { id: 'tips', to: '/app/tips', label: 'Tips rawat ayam', mobileLabel: 'Tips', icon: 'leaf', title: 'Tips rawat ayam', subtitle: 'Suhu yang pas dan tanda ayam kurang sehat.', bottom: false },
  { id: 'camera', to: '/app/camera', label: 'Kamera', mobileLabel: 'Kamera', icon: 'camera', title: 'Kamera kandang', subtitle: 'Area kandang.' },
  { id: 'notifications', to: '/app/notifications', label: 'Notifikasi', mobileLabel: 'Notif.', icon: 'bell', title: 'Notifikasi', subtitle: 'Pemberitahuan kandang.' },
  { id: 'profile', to: '/app/profile', label: 'Profil', mobileLabel: 'Profil', icon: 'user', title: 'Profil pengguna', subtitle: 'Informasi akun pengguna.' },
];

const HIDDEN = new Set([...(FEATURES.camera ? [] : ['camera']), ...(FEATURES.finance ? [] : ['finance']), ...(FEATURES.tips ? [] : ['tips'])]);
const PAGES = ALL_PAGES.filter((p) => !HIDDEN.has(p.id));

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface CoopData { dashboard: Dashboard | null; activity: ActivityItem[] | null; alerts: Alert[]; error: string }
const NO_DATA: CoopData = { dashboard: null, activity: null, alerts: [], error: '' };
const seenKey = (userId: string, coopId: string) => `smart-poultry-activity-seen:${userId}:${coopId}`;
/** Tab tidak sedang dilihat: kabari lewat notifikasi sistem, bukan hanya toast. */
const away = () => document.visibilityState !== 'visible';
function readSeen(key: string) { try { return window.localStorage.getItem(key); } catch { return null; } }
function writeSeen(key: string, at: string) { try { window.localStorage.setItem(key, at); } catch { /* mode privat */ } }

function useToast() {
  const [toast, setToast] = useState({ text: '', visible: false });
  const timer = useRef<number | undefined>(undefined);
  const notify = useCallback((text: string) => {
    setToast({ text, visible: true });
    const announcer = document.getElementById('live-announcer');
    if (announcer) announcer.textContent = text;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast({ text, visible: false }), 2400);
  }, []);
  return { toast, notify };
}

function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { toast, notify } = useToast();
  const time = useTimeTheme(notify);
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [coops, setCoops] = useState<CoopSummary[]>([]);
  const [coopId, setCoopId] = useState('');
  const [data, setData] = useState<CoopData>(NO_DATA);
  const [pending, setPending] = useState<ReadonlySet<ControlKey>>(new Set());
  const signedIn = useRef(false);
  const knownActivity = useRef<{ coopId: string; ids: Set<string> } | null>(null);
  const knownAlerts = useRef<{ coopId: string; ids: Set<number> } | null>(null);
  const meId = useRef('');
  meId.current = user?.id ?? '';
  const wanted = useRef('');
  const inFlight = useRef(new Set<ControlKey>());
  signedIn.current = Boolean(user);
  wanted.current = coopId;

  const endSession = useCallback(() => {
    signedIn.current = false;
    inFlight.current.clear();
    setUser(null); setCoops([]); setCoopId(''); setData(NO_DATA); setPending(new Set());
  }, []);

  /** 401 = sesi habis. Selain itu kembalikan pesan untuk ditampilkan. */
  const handleError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && signedIn.current) endSession();
    return errorMessage(error);
  }, [endSession]);

  const loadCoop = useCallback(async (id: string) => {
    try {
      const [dashboard, activity, alerts] = await Promise.all([
        api.dashboard(id), api.activity(id), api.alerts(id, 'all', 20),
      ]);
      if (wanted.current !== id) return;
      setData({ dashboard, activity: activity.items, alerts: alerts.alerts, error: '' });
      // peringatan yang baru muncul sejak muatan sebelumnya -> beri tahu sekali
      const knownA = knownAlerts.current;
      const opened = alerts.alerts.filter((a) => !a.resolvedAt && knownA?.coopId === id && !knownA.ids.has(a.id));
      if (opened.length) {
        const view = describeAlert(opened[0]);
        notify(`Peringatan: ${view.title}. ${view.text}`);
        if (away()) void showSystemNotification(view.title, view.text + (opened.length > 1 ? ` (+${opened.length - 1} peringatan lain)` : ''), `alert-${id}`);
      }
      knownAlerts.current = { coopId: id, ids: new Set(alerts.alerts.filter((a) => !a.resolvedAt).map((a) => a.id)) };
      // aktivitas baru dari pengguna lain di kandang yang sama -> beri tahu sekilas
      const known = knownActivity.current;
      if (known?.coopId === id) {
        const fresh = activity.items.filter((item) => !known.ids.has(item.id) && item.actor.id !== meId.current);
        if (fresh.length) {
          const text = describeActivity(fresh[0], meId.current).text + (fresh.length > 1 ? ` (+${fresh.length - 1} aktivitas lain)` : '');
          notify(text);
          if (away()) void showSystemNotification('Aktivitas kandang', text, `activity-${id}`);
        }
      }
      knownActivity.current = { coopId: id, ids: new Set([...(known?.coopId === id ? known.ids : []), ...activity.items.map((item) => item.id)]) };
    } catch (error) {
      const message = handleError(error);
      if (wanted.current !== id) return;
      setData((old) => ({
        ...old,
        error: message,
        dashboard: old.dashboard && { ...old.dashboard, connection: { ...old.dashboard.connection, online: false } },
      }));
    }
  }, [handleError, notify]);

  const loadSession = useCallback(async () => {
    const session = await api.me();
    setUser(session.user);
    setCoops(session.coops);
    setCoopId((current) => (session.coops.some((c) => c.id === current) ? current : session.coops[0]?.id ?? ''));
  }, []);

  useEffect(() => {
    loadSession()
      .catch((error: unknown) => { if (!(error instanceof ApiError && error.status === 401)) notify(errorMessage(error)); })
      .finally(() => setBooting(false));
  }, [loadSession, notify]);

  useEffect(() => {
    if (!user?.id || !coopId) return;
    void loadCoop(coopId);
    // 5 detik saat dilihat; di latar belakang tetap dipantau tiap 30 detik agar notifikasi sistem bisa muncul
    let busy = false;
    let tick = 0;
    const timer = window.setInterval(async () => {
      tick += 1;
      if (busy || (document.hidden && tick % 6)) return;
      busy = true;
      await loadCoop(coopId);
      busy = false;
    }, 5_000);
    const back = () => { if (!document.hidden && !busy) void loadCoop(coopId); };
    document.addEventListener('visibilitychange', back);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [user?.id, coopId, loadCoop]);

  // klik notifikasi sistem saat aplikasi sudah terbuka -> pindah ke halaman Notifikasi
  useEffect(() => {
    if (!user?.id || !('serviceWorker' in navigator)) return;
    initSystemNotify();
    const onMessage = (event: MessageEvent<{ type?: string }>) => { if (event.data?.type === 'open-notifications') navigate('/app/notifications'); };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [user?.id, navigate]);

  /** Kirim perintah lalu tunggu konfirmasi perangkat (server mengedaluwarsakan setelah 60 detik). */
  const run: RunCommand = async (key, body) => {
    const target = coopId;
    if (!target || inFlight.current.has(key)) return;
    inFlight.current.add(key);
    setPending(new Set(inFlight.current));
    let message: string;
    try {
      let { command } = await api.sendCommand(target, ACTUATOR_OF[key], body);
      for (let i = 0; i < 70 && signedIn.current && (command.status === 'pending' || command.status === 'sent'); i += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        ({ command } = await api.command(command.id));
      }
      message = command.status === 'done' ? 'Perangkat menjalankan perintah.'
        : command.status === 'failed' ? `Perangkat gagal: ${command.error ?? 'tanpa keterangan'}`
          : 'Perangkat tidak merespons. Periksa daya dan Wi-Fi.';
      await loadCoop(target);
    } catch (error) {
      message = handleError(error);
      // mis. 409: orang lain sedang mengirim perintah ke alat yang sama -> tampilkan status terbarunya
      void loadCoop(target);
    }
    inFlight.current.delete(key);
    setPending(new Set(inFlight.current));
    notify(message);
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch (error) {
      notify(errorMessage(error)); // sesi server masih hidup: jangan pura-pura sudah keluar
      return;
    }
    endSession();
  };

  const toastBox = <div className={`toast${toast.visible ? ' is-visible' : ''}`} role="status" aria-live="polite">{toast.text}</div>;
  if (booting) return toastBox;

  if (pathname === '/login' || pathname === '/signup') {
    if (user) return <Navigate to="/app" replace />;
    const Form = pathname === '/signup' ? Signup : Login;
    return <><Form key={pathname} time={time} onSignedIn={loadSession} />{toastBox}</>;
  }
  if (!user) return <Navigate to="/login" replace />;

  const slug = pathname.split('/')[2] || 'home';
  const pageId = normalizePage(slug);
  if (pageId !== slug || !PAGES.some((p) => p.id === pageId)) return <Navigate to="/app" replace />;

  return <>
    <Shell
      pageId={pageId} user={user} coops={coops} coopId={coopId} data={data} time={time} pending={pending} run={run} notify={notify} logout={logout} handleError={handleError}
      reload={() => loadCoop(coopId)}
      pickCoop={(id) => { setData(NO_DATA); setCoopId(id); }}
      saveUser={(next) => { setUser(next); notify('Profil disimpan.'); }}
    />
    {toastBox}
  </>;
}

interface ShellProps {
  pageId: string; user: User; coops: CoopSummary[]; coopId: string; data: CoopData; time: TimeTheme;
  pending: ReadonlySet<ControlKey>; run: RunCommand; notify: (text: string) => void; logout: () => void;
  pickCoop: (id: string) => void; saveUser: (user: User) => void; reload: () => Promise<void>; handleError: (error: unknown) => string;
}

function Shell({ pageId, user, coops, coopId, data, time, pending, run, notify, logout, pickCoop, saveUser, reload, handleError }: ShellProps) {
  const page = PAGES.find((p) => p.id === pageId)!;
  const model = getDashboardModel(user.name, data.dashboard);
  const main = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef<string | null>(null);
  const dark = time.theme.colorMode === 'dark';
  const ready = Boolean(data.dashboard);
  // belum dibaca = peringatan baru + aktivitas orang lain sejak halaman Notifikasi terakhir dibuka.
  // Membuka halaman itu menandai semuanya terbaca dan menutup notifikasi sistem yang masih tampil.
  const seenStorageKey = seenKey(user.id, coopId);
  const [, markRead] = useState(0);
  const newestAt = newestNotificationAt(data.alerts, data.activity ?? []);
  useEffect(() => {
    if (pageId !== 'notifications') return;
    void clearSystemNotifications();
    if (newestAt && readSeen(seenStorageKey) !== newestAt) { writeSeen(seenStorageKey, newestAt); markRead((n) => n + 1); }
  }, [pageId, newestAt, seenStorageKey]);
  const openAlerts = data.alerts.filter((a) => !a.resolvedAt);
  const unread = pageId === 'notifications' ? { count: 0, hasAlert: false } : unreadNotifications(data.alerts, data.activity ?? [], user.id, readSeen(seenStorageKey));
  const badge = unread.count > 0 && <span className={`unread-badge${unread.hasAlert ? ' is-alert' : ''}`} aria-label={`${unread.count} pemberitahuan baru`}>{unread.count > 9 ? '9+' : unread.count}</span>;
  const initials = (user.name || 'Pengguna').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (previous.current !== null && previous.current !== pageId) {
      window.scrollTo(0, 0);
      title.current?.focus({ preventScroll: true });
    }
    if (shouldPlayFeatureEntry(previous.current, pageId)) attachFeatureEntryCards(root, reduced ? 80 : 100);
    previous.current = pageId;
    const stop = attachScrollReveal(root, { prefersReducedMotion: reduced, IntersectionObserver: window.IntersectionObserver });
    void hydrateLottie(root);
    return stop;
  }, [pageId, ready]);

  const links = (mobile: boolean) => PAGES.filter((p) => !mobile || p.bottom !== false).map((p) => <Link key={p.id} className={`nav-link${p.id === pageId ? ' is-active' : ''}`} to={p.to} aria-current={p.id === pageId ? 'page' : undefined}><Icon name={p.icon} /><span>{mobile ? p.mobileLabel : p.label}</span>{p.id === 'notifications' && badge}</Link>);

  const content = () => {
    if (pageId === 'camera' && FEATURES.camera) return <Camera />;
    // isi statis: tetap bisa dibaca walau data kandang belum ada
    if (pageId === 'tips' && FEATURES.tips) return <Tips tempC={data.dashboard?.telemetry?.temperatureC ?? null} online={model.online} />;
    if (pageId === 'profile') return <Profile user={user} onSaved={saveUser} onLogout={logout} />;
    if (!data.dashboard) {
      return <div className="page-stack"><section className="surface-card">
        {coopId && !data.error
          ? <Empty icon="info" title="Memuat data" detail="Mengambil data kandang…" />
          : <Empty icon="info" title={data.error ? 'Data belum dapat dimuat' : 'Belum ada kandang'} detail={data.error || 'Minta admin menautkan akun ini ke sebuah kandang.'} />}
      </section></div>;
    }
    if (pageId === 'monitor') return <Monitor key={coopId} model={model} live={data.dashboard.telemetry} coopId={coopId} onError={handleError} />;
    if (pageId === 'notifications') return <Notifications activity={data.activity} alerts={data.alerts} meId={user.id} coopName={data.dashboard.coop.name} />;
    if (pageId === 'eggs') return <Eggs key={coopId} coopId={coopId} dashboard={data.dashboard} notify={notify} reloadDashboard={reload} />;
    if (pageId === 'finance' && FEATURES.finance) return <Finance key={coopId} coopId={coopId} dashboard={data.dashboard} notify={notify} reloadDashboard={reload} />;
    if (pageId === 'controls') return <Controls key={coopId} model={model} actuators={data.dashboard.actuators} pending={pending} run={run} notify={notify} />;
    return <Home model={model} notify={notify} alerts={openAlerts} />;
  };

  return <div className="app-shell">
    <aside className="sidebar" aria-label="Navigasi pengguna">
      <Link className="brand" to="/app"><span className="brand-name">Smart Poultry</span><span className="brand-caption">Monitoring ayam</span></Link>
      <div className="sidebar-label">Menu pengguna</div>
      <nav className="nav-list">{links(false)}</nav>
      <div className="sidebar-foot">
        <button className="nav-link sidebar-action" type="button" onClick={time.toggleDark} title="Ganti tema"><Icon name={dark ? 'sun' : 'moon'} /><span>Tema {dark ? 'Gelap' : 'Terang'}</span></button>
        <button className="nav-link sidebar-action" type="button" onClick={logout} title="Keluar"><Icon name="logout" /><span>Keluar</span></button>
        <div className="sidebar-user"><span className="sidebar-avatar" aria-hidden="true">{initials}</span><span className="sidebar-user-copy"><strong>{user.name}</strong><small>Pengguna</small></span></div>
      </div>
    </aside>
    <div className="main-area">
      <header className="topbar">
        <div className="page-context"><p>Monitoring kandang</p><h1 id="page-title" ref={title} tabIndex={-1}>{page.title}</h1><span>{page.subtitle}</span></div>
        <div className="topbar-meta">
          {coops.length > 1 && <select id="coop-picker" aria-label="Pilih kandang" value={coopId} onChange={(e) => pickCoop(e.target.value)}>{coops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          {pageId !== 'home' && <div className="connection-state"><span className="status-mark" aria-hidden="true" /><span>{model.connectionLabel}</span></div>}
          <TimeThemeControls time={time} />
          <Link className="notification-shortcut" to="/app/notifications" aria-label="Notifikasi"><Icon name="bell" /><span className="notification-shortcut-label">Notifikasi</span>{badge}</Link>
          <Link className="profile-shortcut" to="/app/profile" aria-label="Buka profil"><Icon name="user" /></Link>
        </div>
      </header>
      <main className="page-content" id="main-content" ref={main} tabIndex={-1} key={pageId}>{content()}</main>
    </div>
    <nav className="bottom-nav" aria-label="Navigasi utama">{links(true)}</nav>
  </div>;
}

export default function UserApp() {
  return <BrowserRouter><App /></BrowserRouter>;
}
