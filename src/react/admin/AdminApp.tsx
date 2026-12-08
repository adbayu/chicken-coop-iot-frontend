import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, useLocation } from 'react-router-dom';
import { api, ApiError, type Actuator, type Alert, type Command, type Coop, type Dashboard, type Device, type EggLog, type User } from '../../api.ts';
import { localDate } from '../../egg-report.ts';
import { normalizeAdminPage, parseFlockCount, resolveTheme, type AdminPage, type ThemeChoice } from '../../admin/state.ts';
import { Gate } from './Gate.tsx';
import { ModalView, type Modal } from './Modal.tsx';
import { Icon, ErrorBox } from './ui.tsx';
import { Control, Coops, DashboardPage, Settings, THEMES, Unavailable, Users } from './views.tsx';
import { AlertsPage, DeviceLogsPage, HistoryPage, LogsPage, ProductionPage, RulesPage } from './ops.tsx';
import { FEATURES } from '../../features.ts';
import '../../admin/styles.css';

interface NavItem { id: AdminPage; label: string; icon: string; title: string; lede: string }
const ALL_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid', title: 'Dashboard', lede: 'Ringkasan kandang, perangkat, dan pengguna.' },
  { id: 'riwayat', label: 'Riwayat', icon: 'calendar', title: 'Riwayat sensor', lede: 'Suhu dan kelembapan per rentang waktu, bisa diekspor.' },
  { id: 'users', label: 'Pengguna', icon: 'users', title: 'Pengguna', lede: 'Kelola akun pengguna dan admin.' },
  { id: 'coops', label: 'Kandang', icon: 'coop', title: 'Kandang & perangkat', lede: 'Data kandang, anggota, dan perangkat ESP32.' },
  { id: 'control', label: 'Kontrol', icon: 'sliders', title: 'Kontrol perangkat', lede: 'Pompa air, lampu, dan musik. Status mengikuti laporan perangkat.' },
  { id: 'eggs', label: 'Produksi', icon: 'egg', title: 'Produksi & populasi', lede: 'Telur, pakan, dan mutasi ayam semua kandang.' },
  { id: 'notifications', label: 'Notifikasi', icon: 'bell', title: 'Notifikasi', lede: 'Peringatan suhu, kelembapan, dan perangkat offline.' },
  { id: 'rules', label: 'Aturan', icon: 'sliders', title: 'Aturan & otomasi', lede: 'Batas peringatan dan jadwal lampu per kandang.' },
  { id: 'cameras', label: 'Kamera', icon: 'camera', title: 'Kamera kandang', lede: 'Sumber kamera.' },
  { id: 'logs', label: 'Log', icon: 'logs', title: 'Log aktivitas', lede: 'Cari per tanggal, kandang, pengguna, atau jenis; ekspor ke CSV/PDF.' },
  { id: 'device-logs', label: 'Log perangkat', icon: 'logs', title: 'Log perangkat', lede: 'Catatan dari ESP32: kenapa restart, WiFi putus, gagal kirim data.' },
  { id: 'settings', label: 'Pengaturan', icon: 'gear', title: 'Pengaturan', lede: 'Akun admin dan tampilan.' },
];
const NAV = ALL_NAV.filter((n) => n.id !== 'cameras' || FEATURES.camera);
const BOTTOM_IDS: AdminPage[] = ['dashboard', 'users', 'coops', 'control'];
const THEME_KEY = 'smart-poultry-admin-theme-v2';
const pathOf = (id: AdminPage) => (id === 'dashboard' ? '/admin' : `/admin/${id}`);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface AdminData {
  users: User[]; coops: Coop[]; devices: Device[]; dashboards: Map<string, Dashboard>;
  /** peringatan yang sedang berlangsung, semua kandang */
  alerts: Alert[];
  eggsToday: (EggLog & { coopId: string })[];
}
const NO_DATA: AdminData = { users: [], coops: [], devices: [], dashboards: new Map(), alerts: [], eggsToday: [] };

function savedTheme(): ThemeChoice {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return THEMES.find(([id]) => id === saved)?.[0] ?? 'auto';
  } catch {
    return 'auto';
  }
}

function App() {
  const { pathname } = useLocation();
  const slug = pathname.split('/')[2] || 'dashboard';
  const pageId = normalizeAdminPage(slug);

  const [booting, setBooting] = useState(true);
  const [me, setMe] = useState<User | null>(null);
  const [data, setData] = useState<AdminData>(NO_DATA);
  const [selected, setSelected] = useState('');
  const [loadError, setLoadError] = useState('');
  const [bootError, setBootError] = useState('');
  const [modal, setModal] = useState<Modal | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [theme, setTheme] = useState<ThemeChoice>(savedTheme);
  const [toast, setToast] = useState({ text: '', visible: false });
  const [, setTick] = useState(0);

  const coopId = data.coops.some((c) => c.id === selected) ? selected : data.coops[0]?.id ?? '';
  const session = useRef(false);
  const inFlight = useRef(new Set<string>());
  const toastTimer = useRef<number | undefined>(undefined);
  const current = useRef({ pageId, coopId });
  current.current = { pageId, coopId };
  session.current = me?.role === 'admin';

  const notify = useCallback((text: string) => {
    setToast({ text, visible: true });
    const announcer = document.getElementById('live-announcer');
    if (announcer) announcer.textContent = text;
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast({ text, visible: false }), 2800);
  }, []);

  const endSession = useCallback(() => {
    session.current = false;
    inFlight.current.clear();
    setMe(null); setData(NO_DATA); setModal(null); setSelected(''); setLoadError(''); setMoreOpen(false); setPending(new Set());
  }, []);

  const handleError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && session.current) endSession();
    return message(error);
  }, [endSession]);

  const reload = useCallback(async () => {
    try {
      const today = localDate();
      const [u, c, d, a, e] = await Promise.all([api.admin.users(), api.admin.coops(), api.admin.devices(), api.admin.alerts('open'), api.admin.eggs(today, today)]);
      const list = await Promise.all(c.coops.map((x) => api.dashboard(x.id)));
      setData({ users: u.users, coops: c.coops, devices: d.devices, dashboards: new Map(list.map((x) => [x.coop.id, x])), alerts: a.alerts, eggsToday: e.logs });
      setLoadError('');
    } catch (error) {
      setLoadError(handleError(error));
    }
  }, [handleError]);

  useEffect(() => {
    api.me()
      .then(({ user }) => setMe(user))
      .catch((error: unknown) => { if (!(error instanceof ApiError && error.status === 401)) setBootError(message(error)); })
      .finally(() => setBooting(false));
  }, []);

  const isAdmin = me?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    void reload();
  }, [isAdmin, reload]);

  // muat ulang berkala; ditunda selama admin mengisi sesuatu atau dialog terbuka
  useEffect(() => {
    if (!isAdmin || modal) return;
    let busy = false;
    const timer = window.setInterval(async () => {
      const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement;
      if (busy || document.hidden || typing) return;
      busy = true;
      await reload();
      busy = false;
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, modal, reload]);

  useEffect(() => {
    const apply = () => { document.documentElement.dataset.theme = resolveTheme(theme); };
    apply();
    const timer = window.setInterval(() => { apply(); setTick((n) => n + 1); }, 60_000);
    return () => window.clearInterval(timer);
  }, [theme]);

  const chooseTheme = (next: ThemeChoice) => {
    setTheme(next);
    try { window.localStorage.setItem(THEME_KEY, next); } catch { /* berlaku selama halaman terbuka */ }
  };

  const previousPage = useRef(pageId);
  useEffect(() => {
    if (previousPage.current === pageId) return;
    previousPage.current = pageId;
    setModal(null); setMoreOpen(false);
    document.getElementById('page-title')?.focus({ preventScroll: true });
  }, [pageId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setModal(null); setMoreOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // styles.css memakai #app.more-open
  useEffect(() => { document.getElementById('app')?.classList.toggle('more-open', moreOpen); }, [moreOpen]);

  /** Jalankan aksi tulis sekali (anti klik ganda), muat ulang, lalu beri tahu hasilnya. */
  const act = async (key: string, task: () => Promise<string>) => {
    if (inFlight.current.has(key)) return;
    inFlight.current.add(key);
    setPending(new Set(inFlight.current));
    let text: string;
    try {
      text = await task();
      await reload();
    } catch (error) {
      text = handleError(error);
      // mis. 409 karena pengguna lain lebih dulu mengubah data: tampilkan keadaan terbaru
      void reload();
    }
    inFlight.current.delete(key);
    setPending(new Set(inFlight.current));
    notify(text);
  };

  const runCommand = (actuator: Actuator, body: { on: boolean; volume?: number; track?: number }) => {
    const target = coopId;
    void act(`cmd:${target}:${actuator}`, async () => {
      let command: Command = (await api.sendCommand(target, actuator, body)).command;
      for (let i = 0; i < 70 && session.current && (command.status === 'pending' || command.status === 'sent'); i += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        command = (await api.command(command.id)).command;
      }
      if (command.status === 'done') return 'Perangkat menjalankan perintah.';
      if (command.status === 'failed') return `Perangkat gagal: ${command.error ?? 'tanpa keterangan'}`;
      return 'Perangkat tidak merespons. Periksa daya dan Wi-Fi.';
    });
  };

  /** Simpan isi dialog; melempar bila gagal supaya dialog menampilkan pesannya. */
  const save = async (open: Modal, form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? '').trim();
    let next: Modal | null = null;
    try {
      if (open.type === 'user') {
        const base = { name: text('name'), phone: text('phone'), role: text('role') as User['role'] };
        const password = String(form.get('password') ?? '');
        let userId = open.id;
        if (userId) {
          // role hanya dikirim bila berubah: server mencabut sesi setiap kali role dikirim
          const changed = data.users.find((u) => u.id === userId)?.role !== base.role;
          await api.admin.updateUser(userId, { name: base.name, phone: base.phone, ...(changed && { role: base.role }), ...(password && { password }) });
        } else {
          userId = (await api.admin.createUser({ ...base, email: text('email'), password })).user.id;
        }
        // admin otomatis melihat semua kandang; kandang hanya diatur untuk peran pengguna
        if (base.role === 'pengguna') {
          const coopIds = form.getAll('coopIds').map(String);
          const before = data.users.find((u) => u.id === userId)?.coopIds ?? [];
          if (coopIds.length !== before.length || coopIds.some((x) => !before.includes(x))) await api.admin.setUserCoops(userId, coopIds);
        }
      } else if (open.type === 'coop') {
        const body = { name: text('name'), location: text('location'), flockCount: parseFlockCount(text('flockCount')) };
        if (open.id) await api.admin.updateCoop(open.id, { ...body, status: text('status') as Coop['status'] });
        else await api.admin.createCoop(body);
      } else if (open.type === 'members') {
        await api.admin.setMembers(open.id, form.getAll('userIds').map(String));
      } else if (open.type === 'device') {
        const body = { name: text('name'), coopId: text('coopId') };
        if (open.id) {
          await api.admin.updateDevice(open.id, body);
        } else {
          const { apiKey } = await api.admin.createDevice({ ...body, type: 'esp' });
          if (apiKey) next = { type: 'key', key: apiKey };
        }
      }
    } catch (error) {
      throw new Error(handleError(error));
    }
    setModal(next);
    await reload();
    notify('Tersimpan.');
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch (error) {
      notify(message(error));
      return;
    }
    endSession();
  };

  if (slug !== pageId) return <Navigate to="/admin" replace />;

  const toastBox = <div className={`toast${toast.visible ? ' is-visible' : ''}`} id="toast" role="status" aria-live="polite">{toast.text}</div>;
  if (!me || me.role !== 'admin') {
    return <><Gate booting={booting} me={me} bootError={bootError} onSignedIn={(user) => { setBootError(''); setMe(user); }} onExit={logout} />{toastBox}</>;
  }

  const page = NAV.find((p) => p.id === pageId)!;
  const openAlerts = data.alerts.length;
  const navLink = (item: NavItem, cls: string, labelClass?: string) => <Link key={item.id} className={`${cls}${item.id === pageId ? ' is-active' : ''}`} to={pathOf(item.id)} aria-current={item.id === pageId ? 'page' : undefined} title={item.label} onClick={() => setMoreOpen(false)}><Icon name={item.icon} /><span className={labelClass}>{item.label}</span>
    {item.id === 'notifications' && openAlerts > 0 && <span className="nav-badge" aria-label={`${openAlerts} peringatan aktif`}>{openAlerts}</span>}</Link>;
  const common = { data, coopId, pickCoop: setSelected, pending };
  const pageProps = { data, notify, handleError };

  const view = () => {
    switch (pageId) {
      case 'dashboard': return <DashboardPage data={data} />;
      case 'riwayat': return <HistoryPage {...pageProps} coopId={coopId} pickCoop={setSelected} />;
      case 'eggs': return <ProductionPage {...pageProps} />;
      case 'users': return <Users data={data} meId={me.id} pending={pending} open={setModal} toggle={(user) => {
        if (user.active && !window.confirm(`Nonaktifkan ${user.name}?`)) return;
        void act(`toggle-user:${user.id}`, async () => { await api.admin.updateUser(user.id, { active: !user.active }); return 'Status pengguna diperbarui.'; });
      }} />;
      case 'coops': return <Coops data={data} pending={pending} open={setModal}
        rotate={(id) => {
          if (!window.confirm('Buat kunci baru? Kunci lama langsung tidak berlaku dan ESP32 harus di-flash ulang.')) return;
          void act(`rotate-key:${id}`, async () => { setModal({ type: 'key', key: (await api.admin.rotateKey(id)).apiKey }); return 'Kunci baru dibuat.'; });
        }}
        remove={(id) => {
          const d = data.devices.find((x) => x.id === id);
          if (!window.confirm(`Hapus perangkat ${d?.name ?? ''}? Riwayat sensor dari perangkat ini ikut terhapus dan tidak bisa dikembalikan.`)) return;
          void act(`delete-device:${id}`, async () => { await api.admin.deleteDevice(id); return 'Perangkat dihapus.'; });
        }}
        revoke={(id) => {
          if (!window.confirm('Cabut kunci? Perangkat tidak bisa mengirim data sampai diberi kunci baru.')) return;
          void act(`revoke-key:${id}`, async () => { await api.admin.updateDevice(id, { revokeKey: true }); return 'Kunci dicabut.'; });
        }} />;
      case 'control': return <Control key={coopId} {...common} run={runCommand} />;
      case 'logs': return <LogsPage {...pageProps} />;
      case 'device-logs': return <DeviceLogsPage {...pageProps} />;
      case 'settings': return <Settings me={me} theme={theme} setTheme={chooseTheme} notify={notify} handleError={handleError} />;
      case 'notifications': return <AlertsPage {...pageProps} />;
      case 'rules': return <RulesPage {...pageProps} coopId={coopId} pickCoop={setSelected} />;
      case 'cameras': return <Unavailable icon="camera" detail="Belum ada kamera yang terhubung ke sistem." />;
    }
  };

  const exit = (cls: string, label: string, labelClass?: string) => <button className={cls} type="button" onClick={logout}><Icon name="logout" /><span className={labelClass}>{label}</span></button>;

  return <>
    <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
    <div className="shell">
      <aside className="rail" id="nav" aria-label="Navigasi admin">
        <Link className="rail-logo" to="/admin" aria-label="Smart Poultry admin, ke dashboard"><span className="rail-mark"><img src="/src/assets/logo-smart-poultry-mark-256.png" alt="" width="28" height="28" /></span><span className="rail-word"><b>Smart Poultry</b><span>Panel admin</span></span></Link>
        <nav className="rail-nav">{NAV.slice(0, 4).map((n) => navLink(n, 'rail-item', 'rail-label'))}<span className="rail-sep" aria-hidden="true" />{NAV.slice(4).map((n) => navLink(n, 'rail-item', 'rail-label'))}</nav>
        <div className="rail-foot">{exit('rail-item', 'Keluar', 'rail-label')}<div className="rail-user"><span className="avatar">{me.name.slice(0, 2).toUpperCase()}</span><span className="rail-user-copy"><strong>{me.name}</strong><small>Administrator</small></span></div></div>
      </aside>
      <div className="main">
        <header className="topbar"><div className="topbar-left"><div className="crumb"><span>Panel admin</span><Icon name="arrow" /><b>{page.label}</b></div></div>
          <div className="topbar-right"><button className="icon-btn" type="button" onClick={() => chooseTheme(resolveTheme(theme) === 'night' ? 'aurora' : 'night')} aria-label="Ganti tema" title="Ganti tema"><Icon name="sun" /></button></div></header>
        <main className="canvas" id="main" tabIndex={-1}>
          <div className="page-head"><div><h1 id="page-title" tabIndex={-1}>{page.title}</h1><p>{page.lede}</p></div></div>
          <ErrorBox text={loadError} />
          {view()}
        </main>
      </div>
      {modal && <ModalView modal={modal} data={data} coopId={coopId} close={() => setModal(null)} save={save} notify={notify} />}
      <nav className="bottombar" aria-label="Navigasi utama">{BOTTOM_IDS.map((id) => navLink(NAV.find((n) => n.id === id)!, 'bb-item'))}
        <button className={`bb-item${BOTTOM_IDS.includes(pageId) ? '' : ' is-active'}`} type="button" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen} aria-controls="more-sheet"><Icon name="menu" /><span>Lainnya</span></button></nav>
      <div className={`more-sheet${moreOpen ? ' is-open' : ''}`} id="more-sheet" role="dialog" aria-label="Menu lainnya" aria-modal={moreOpen || undefined} inert={!moreOpen}><div className="more-panel">
        <div className="more-head"><strong>Menu lainnya</strong><button className="icon-btn" type="button" onClick={() => setMoreOpen(false)} aria-label="Tutup menu"><Icon name="x" /></button></div>
        <div className="more-list">{NAV.filter((n) => !BOTTOM_IDS.includes(n.id)).map((n) => navLink(n, 'more-item'))}</div>
        <div className="more-foot">{exit('btn btn--ghost', 'Keluar')}</div></div></div>
      {toastBox}
    </div>
  </>;
}

export default function AdminApp() {
  return <BrowserRouter><App /></BrowserRouter>;
}
