const ADMIN_PAGES = new Set<string>(['dashboard', 'riwayat', 'users', 'coops', 'control', 'notifications', 'rules', 'cameras', 'logs', 'settings']);
const ROLES = new Set<string>(['admin', 'pengguna']);
const DEVICE_STATES = new Set<string>(['online', 'offline', 'warning']);

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  coopId: string | null;
  active: boolean;
  lastActive: string;
  simulated: boolean;
}

const SEED_USERS: AdminUser[] = [
  { id: 'u-1', name: 'Dalfa Pratama', email: 'dalfa@kandang.id', role: 'admin', coopId: null, active: true, lastActive: 'Baru saja', simulated: true },
  { id: 'u-2', name: 'Rani Kusuma', email: 'rani@kandang.id', role: 'pengguna', coopId: 'coop-1', active: true, lastActive: '5 menit lalu', simulated: true },
  { id: 'u-3', name: 'Bagas Nugroho', email: 'bagas@kandang.id', role: 'pengguna', coopId: 'coop-2', active: true, lastActive: '1 jam lalu', simulated: true },
  { id: 'u-4', name: 'Sari Wulandari', email: 'sari@kandang.id', role: 'pengguna', coopId: 'coop-1', active: false, lastActive: '3 hari lalu', simulated: true },
];

const SEED_COOPS = [
  { id: 'coop-1', name: 'Kandang Utama', location: 'Blitar, Jawa Timur', flockCount: 12, status: 'aktif', simulated: true },
  { id: 'coop-2', name: 'Kandang Pembesaran', location: 'Blitar, Jawa Timur', flockCount: 24, status: 'aktif', simulated: true },
  { id: 'coop-3', name: 'Kandang Cadangan', location: 'Malang, Jawa Timur', flockCount: 0, status: 'nonaktif', simulated: true },
];

const SEED_DEVICES = [
  { id: 'dev-1', name: 'Node ESP Kandang Utama', type: 'esp', coopId: 'coop-1', status: 'online', firmware: 'v1.2.0', lastHeartbeat: '12 detik lalu', simulated: true },
  { id: 'dev-2', name: 'Sensor Suhu DHT22', type: 'sensor', coopId: 'coop-1', status: 'online', firmware: 'v1.2.0', lastHeartbeat: '12 detik lalu', simulated: true },
  { id: 'dev-3', name: 'Sensor Pakan Ultrasonik', type: 'sensor', coopId: 'coop-1', status: 'warning', firmware: 'v1.1.4', lastHeartbeat: '6 menit lalu', simulated: true },
  { id: 'dev-4', name: 'Kamera Atas', type: 'camera', coopId: 'coop-1', status: 'offline', firmware: 'v0.9.2', lastHeartbeat: '2 jam lalu', simulated: true },
  { id: 'dev-5', name: 'Node ESP Pembesaran', type: 'esp', coopId: 'coop-2', status: 'online', firmware: 'v1.2.0', lastHeartbeat: '30 detik lalu', simulated: true },
  { id: 'dev-6', name: 'Valve Air Otomatis', type: 'actuator', coopId: 'coop-2', status: 'online', firmware: 'v1.2.0', lastHeartbeat: '30 detik lalu', simulated: true },
];

const SEED_TELEMETRY = {
  temperatureC: 28.4,
  humidityPercent: 67,
  feedAvailable: true,
  feedLevelPercent: 62,
  chartLabels: ['08:00', '08:06', '08:12', '08:18', '08:24', '08:30'],
  temperature: [27.6, 27.9, 28.1, 28.0, 28.3, 28.4],
  humidity: [71, 70, 69, 68, 67, 67],
};

const SEED_CAMERAS = [
  { id: 'cam-1', name: 'Kamera Atas', coopId: 'coop-1', streamUrl: 'rtsp://192.168.1.20/stream1', active: true, connected: false, simulated: true },
  { id: 'cam-2', name: 'Kamera Telur', coopId: 'coop-1', streamUrl: 'rtsp://192.168.1.21/stream1', active: false, connected: false, simulated: true },
];

const SEED_ALERTS = [
  { id: 'al-1', level: 'kritis', title: 'Kamera kandang terputus', detail: 'Kamera Atas tidak mengirim data selama 2 jam.', coopId: 'coop-1', time: '10:12', acknowledged: false, simulated: true },
  { id: 'al-2', level: 'peringatan', title: 'Suhu mendekati batas atas', detail: 'Suhu 31.6 °C, ambang maksimum 32 °C.', coopId: 'coop-1', time: '09:58', acknowledged: false, simulated: true },
  { id: 'al-3', level: 'info', title: 'Firmware usang', detail: 'Node ESP Kandang Utama masih v1.1.4, tersedia v1.2.0.', coopId: 'coop-1', time: '09:40', acknowledged: false, simulated: true },
];

const SEED_NOTIFICATIONS = [
  { id: 'notice-1', title: 'Tempat pakan', message: 'Pakan tersedia.', time: '08:13', read: false, kind: 'feed', simulated: true },
  { id: 'notice-2', title: 'Kondisi kandang', message: 'Suhu 28.4 °C, kelembapan 67%.', time: '08:20', read: false, kind: 'sensor', simulated: true },
  { id: 'notice-3', title: 'Lampu kandang', message: 'Lampu dalam keadaan mati.', time: '07:55', read: true, kind: 'control', simulated: true },
];

const SEED_AUDIT = [
  { id: 'au-1', actor: 'Dalfa Pratama', action: 'Mengubah ambang suhu', target: 'Kandang Utama', time: '10:05', simulated: true },
  { id: 'au-2', actor: 'Dalfa Pratama', action: 'Menonaktifkan pengguna', target: 'Sari Wulandari', time: '09:31', simulated: true },
  { id: 'au-3', actor: 'Dalfa Pratama', action: 'Menambah perangkat', target: 'Valve Air Otomatis', time: '08:47', simulated: true },
  { id: 'au-4', actor: 'Sistem', action: 'Mencatat alert kritis', target: 'Kamera YOLO Atas', time: '08:12', simulated: true },
];


/* ---------- riwayat sensor ---------- */

/* Deret deterministik: nilai harian stabil untuk tanggal yang sama. */
function seededSeries(dayIndex: number, base: number, spread: number, points = 24): number[] {
  const out: number[] = [];
  for (let i = 0; i < points; i += 1) {
    const wave = Math.sin((dayIndex * 1.7 + i * 0.55)) * spread;
    const drift = Math.cos((dayIndex * 0.9 + i * 0.28)) * spread * 0.45;
    out.push(Number((base + wave + drift).toFixed(1)));
  }
  return out;
}

const HISTORY_DAYS = 35;

export function buildSensorHistory(reference = new Date()) {
  const days = [];
  for (let offset = HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(reference);
    date.setDate(date.getDate() - offset);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const idx = offset;

    // sebagian hari sengaja dibuat menyimpang agar kalender punya variasi nyata
    // Sebagian hari sengaja dibuat menyimpang agar kalender punya variasi
    // nyata. Modulus dipilih yang tidak membagi 7 supaya anomali tidak selalu
    // jatuh di hari yang sama tiap minggu (dulu "panas" selalu hari Jumat).
    const hot = idx % 5 === 2 || idx % 17 === 11;
    const humid = idx % 9 === 4;
    const lowFeed = idx % 13 === 8;

    const temperature = seededSeries(idx, hot ? 30.6 : 28.2, hot ? 2.4 : 2.0);
    const humidity = seededSeries(idx, humid ? 74 : 67, humid ? 5.5 : 6).map((v) => Math.round(v));
    // pakan menipis hanya di paruh akhir hari, bukan sepanjang hari
    const feed = seededSeries(idx, 62, 16).map((v, i) => {
      const base = Math.max(4, Math.min(100, Math.round(v)));
      if (!lowFeed) return base;
      return i > 14 ? Math.max(8, Math.round(base * 0.42)) : base;
    });

    const avg = (arr: number[]) => Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1));
    const tAvg = avg(temperature);
    const hAvg = avg(humidity);
    const fAvg = avg(feed);

    const readings = temperature.map((t, i) => ({
      time: `${String(i).padStart(2, '0')}:00`,
      temperatureC: t,
      humidityPercent: humidity[i],
      feedLevelPercent: feed[i],
      flags: [] as string[],
    }));

    // pembacaan per jam yang menyimpang dari ambang
    const flags = readings.map((r) => {
      const bad: string[] = [];
      if (r.temperatureC > 30) bad.push('suhu tinggi');
      if (r.temperatureC < 26) bad.push('suhu rendah');
      if (r.humidityPercent > 72) bad.push('lembap tinggi');
      if (r.humidityPercent < 60) bad.push('lembap rendah');
      if (r.feedLevelPercent < 35) bad.push('pakan menipis');
      return bad;
    });
    readings.forEach((r, i) => { r.flags = flags[i]; });
    const okCount = flags.filter((f) => f.length === 0).length;



    const events = [];
    if (tAvg > 30) events.push({ level: 'peringatan', text: `Suhu rata-rata ${tAvg} °C di atas ambang nyaman` });
    if (tAvg < 26) events.push({ level: 'info', text: `Suhu rata-rata ${tAvg} °C cenderung dingin` });
    if (hAvg > 72) events.push({ level: 'peringatan', text: `Kelembapan rata-rata ${hAvg}% di atas ambang nyaman (72%)` });
    if (hAvg < 60) events.push({ level: 'info', text: `Kelembapan rata-rata ${hAvg}% di bawah rentang ideal (60%)` });
    if (fAvg < 35) events.push({ level: 'kritis', text: `Level pakan rata-rata ${fAvg}% — perlu pengisian` });
    if (!events.length) events.push({ level: 'info', text: 'Semua pembacaan dalam batas normal' });

    days.push({
      key,
      dayIndex: idx,
      dateLabel: date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
      weekday: date.toLocaleDateString('id-ID', { weekday: 'long' }),
      temperature,
      humidity,
      feed,
      readings,
      tAvg,
      hAvg,
      fAvg,
      tMin: Math.min(...temperature),
      tMax: Math.max(...temperature),
      hMin: Math.min(...humidity),
      hMax: Math.max(...humidity),
      events,
      healthy: tAvg <= 30 && tAvg >= 26 && hAvg <= 72 && hAvg >= 60 && fAvg >= 35,
      okCount,
      badCount: readings.length - okCount,
    });
  }
  return days;
}

export function selectHistoryDate(state: AdminState, key: string) {
  const exists = state.sensorHistory.some((d) => d.key === key);
  if (!exists) return state;
  return { ...state, ui: { ...state.ui, historyDate: key } };
}

export function getSelectedHistory(state: AdminState) {
  return state.sensorHistory.find((d) => d.key === state.ui.historyDate) ?? state.sensorHistory[state.sensorHistory.length - 1];
}

/**
 * Ringkasan 7 hari terakhir untuk grafik batang di dashboard.
 *
 * Mengambil hari terakhir yang tersedia lalu mundur 7 hari, sehingga grafik
 * selalu punya data walau `sensorHistory` diperpendek. Label memakai nama hari
 * singkat karena sumbu-x grafik batang sempit.
 */
export function buildWeeklyTrend(state: AdminState, days = 7) {
  const slice = state.sensorHistory.slice(-days);
  return slice.map((day) => ({
    key: day.key,
    label: day.weekday.slice(0, 3),
    dateLabel: day.dateLabel,
    tAvg: day.tAvg,
    hAvg: day.hAvg,
    fAvg: day.fAvg,
    okCount: day.okCount,
    badCount: day.badCount,
    healthy: day.healthy,
  }));
}

export function historyMonthGrid(state: AdminState, year: number, month: number) {
  const first = new Date(year, month, 1);
  // minggu dimulai Senin agar sama dengan tampilan kalender
  const startPad = (first.getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  const byKey = new Map(state.sensorHistory.map((d) => [d.key, d]));

  const cells = [];
  for (let i = 0; i < startPad; i += 1) cells.push({ empty: true, id: `pad-${i}` });
  for (let day = 1; day <= total; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const record = byKey.get(key) ?? null;
    cells.push({ day, key, record, empty: false, selected: state.ui.historyDate === key });
  }
  // lengkapi baris terakhir agar grid selalu kelipatan 7
  while (cells.length % 7 !== 0) cells.push({ empty: true, id: `tail-${cells.length}` });
  return cells;
}

export function shiftHistoryMonth(state: AdminState, delta: number) {
  const [y, m] = state.ui.historyMonth.split('-').map(Number);
  const next = new Date(y, m - 1 + delta, 1);
  const key = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
  return { ...state, ui: { ...state.ui, historyMonth: key } };
}

export function setHistoryMonth(state: AdminState, key: string) {
  return { ...state, ui: { ...state.ui, historyMonth: key } };
}

export type AdminState = ReturnType<typeof createAdminState>;
/** Modal terbuka: { type, ...data } atau null. */
export type AdminModal = { type: string; [key: string]: unknown } | null;

export function createAdminState() {
  return {
    mode: 'simulation',
    session: null as string | null,
    currentUser: { id: 'u-1', name: 'Dalfa Pratama', role: 'admin' },
    users: SEED_USERS.map((item) => ({ ...item })),
    coops: SEED_COOPS.map((item) => ({ ...item })),
    devices: SEED_DEVICES.map((item) => ({ ...item })),
    cameras: SEED_CAMERAS.map((item) => ({ ...item })),
    telemetry: { ...SEED_TELEMETRY },
    alerts: SEED_ALERTS.map((item) => ({ ...item })),
    auditLog: SEED_AUDIT.map((item) => ({ ...item })),
    rules: {
      temperature: { min: 24, max: 32, unit: '°C', enabled: true },
      humidity: { min: 55, max: 75, unit: '%', enabled: true },
      feed: { enabled: true, notifyWhenEmpty: true },
      waterValve: { enabled: false, openBelow: 60 },
      lighting: { enabled: true, onTime: '17:00', offTime: '22:00' },
      music: { enabled: false, onTime: '06:00', offTime: '09:00' },
    },
    ui: {
      userSearch: '',
      userRole: 'all',
      coopFilter: 'all',
      modal: null as AdminModal,
      historyDate: buildSensorHistory()[buildSensorHistory().length - 1].key,
      historyMonth: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })(),
    },
    actuators: {
      waterValve: { on: false, flowLpm: 0 },
      lighting: { on: false, mode: 'red-and-warm-white' },
      music: { on: false, track: 'Klasik', volume: 45 },
    },
    notifications: SEED_NOTIFICATIONS.map((item) => ({ ...item })),
    sensorHistory: buildSensorHistory(),
    theme: 'aurora',
    themePreference: 'manual',
    nextUserId: 5,
    nextAuditId: 5,
  };
}

export function normalizeAdminPage(page: string | null | undefined): string {
  return page && ADMIN_PAGES.has(page) ? page : 'dashboard';
}

function logAudit(state: AdminState, action: string, target: string): AdminState {
  const entry = {
    id: `au-${state.nextAuditId}`,
    actor: state.currentUser.name,
    action,
    target,
    time: 'Baru saja',
    simulated: true,
  };
  return { ...state, nextAuditId: state.nextAuditId + 1, auditLog: [entry, ...state.auditLog] };
}

export function enterAsAdmin(state: AdminState) {
  return { ...state, session: 'admin' };
}

export function exitSession(state: AdminState) {
  return { ...state, session: null, ui: { ...state.ui, modal: null } };
}

export function openModal(state: AdminState, modal: AdminModal) {
  return { ...state, ui: { ...state.ui, modal } };
}

export function closeModal(state: AdminState) {
  return { ...state, ui: { ...state.ui, modal: null } };
}

export function setUserSearch(state: AdminState, value: unknown) {
  return { ...state, ui: { ...state.ui, userSearch: String(value ?? '') } };
}

export function setUserRoleFilter(state: AdminState, role: string) {
  if (role !== 'all' && !ROLES.has(role)) throw new Error(`Unknown role filter: ${role}`);
  return { ...state, ui: { ...state.ui, userRole: role } };
}

export function filterUsers(state: AdminState) {
  const query = state.ui.userSearch.trim().toLowerCase();
  return state.users.filter((user) => {
    const matchesRole = state.ui.userRole === 'all' || user.role === state.ui.userRole;
    if (!matchesRole) return false;
    if (!query) return true;
    return user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query);
  });
}

function assertEmail(value: unknown): string {
  const email = String(value ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Format email tidak valid');
  return email;
}

interface UserFields { name?: unknown; email?: unknown; role?: string; coopId?: string | null }
type UserInput = UserFields | null | undefined;

export function addUser(state: AdminState, input: UserInput) {
  const data: UserFields = input ?? {};
  const name = String(data.name ?? '').trim();
  if (name.length < 2) throw new Error('Nama pengguna minimal 2 karakter');
  const email = assertEmail(data.email);
  if (state.users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('Email sudah dipakai pengguna lain');
  }
  const role = data.role ?? '';
  if (!ROLES.has(role)) throw new Error(`Role tidak dikenal: ${data.role}`);
  const user = {
    id: `u-${state.nextUserId}`,
    name,
    email,
    role,
    coopId: role === 'admin' ? null : (data.coopId || null),
    active: true,
    lastActive: 'Belum pernah masuk',
    simulated: true,
  };
  const next = {
    ...state,
    nextUserId: state.nextUserId + 1,
    users: [...state.users, user],
    ui: { ...state.ui, modal: null },
  };
  return logAudit(next, 'Menambah pengguna', name);
}

export function updateUser(state: AdminState, userId: string, input: UserInput) {
  const data: UserFields = input ?? {};
  const existing = state.users.find((user) => user.id === userId);
  if (!existing) throw new Error(`Pengguna tidak ditemukan: ${userId}`);
  const name = String(data.name ?? '').trim();
  if (name.length < 2) throw new Error('Nama pengguna minimal 2 karakter');
  const email = assertEmail(data.email);
  if (state.users.some((user) => user.id !== userId && user.email.toLowerCase() === email.toLowerCase())) {
    throw new Error('Email sudah dipakai pengguna lain');
  }
  const role = data.role ?? '';
  if (!ROLES.has(role)) throw new Error(`Role tidak dikenal: ${data.role}`);
  const next = {
    ...state,
    users: state.users.map((user) => (user.id === userId
      ? { ...user, name, email, role, coopId: role === 'admin' ? null : (data.coopId || null) }
      : user)),
    ui: { ...state.ui, modal: null },
  };
  return logAudit(next, 'Mengubah pengguna', name);
}

export function toggleUserActive(state: AdminState, userId: string) {
  const existing = state.users.find((user) => user.id === userId);
  if (!existing) throw new Error(`Pengguna tidak ditemukan: ${userId}`);
  if (existing.id === state.currentUser.id) throw new Error('Tidak bisa menonaktifkan akun yang sedang dipakai');
  const next = {
    ...state,
    users: state.users.map((user) => (user.id === userId ? { ...user, active: !user.active } : user)),
  };
  return logAudit(next, existing.active ? 'Menonaktifkan pengguna' : 'Mengaktifkan pengguna', existing.name);
}

type Rules = AdminState['rules'];
type RuleKey = keyof Rules;

export function setRuleValue(state: AdminState, section: string, field: string, value: unknown) {
  const current = state.rules[section as RuleKey] as Record<string, unknown> | undefined;
  if (!current) throw new Error(`Aturan tidak dikenal: ${section}`);
  if (!(field in current)) throw new Error(`Kolom aturan tidak dikenal: ${section}.${field}`);
  if (field === 'min' || field === 'max' || field === 'openBelow') {
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`Nilai ${field} harus berupa angka`);
    if (number < 0) throw new Error(`Nilai ${field} tidak boleh negatif`);
    value = number;
  }
  const nextRules = { ...state.rules, [section]: { ...current, [field]: value } } as Rules;
  if (section === 'temperature' || section === 'humidity') {
    if (nextRules[section].min >= nextRules[section].max) {
      throw new Error('Batas minimum harus lebih kecil dari maksimum');
    }
  }
  const next = { ...state, rules: nextRules };
  return logAudit(next, `Mengubah aturan ${section}`, `${field}: ${value}`);
}

export function toggleRule(state: AdminState, section: string) {
  const current = state.rules[section as RuleKey] as { enabled?: boolean } | undefined;
  if (!current) throw new Error(`Aturan tidak dikenal: ${section}`);
  if (!('enabled' in current)) throw new Error(`Aturan ${section} tidak bisa diaktifkan`);
  const next = {
    ...state,
    rules: { ...state.rules, [section]: { ...current, enabled: !current.enabled } } as Rules,
  };
  return logAudit(next, current.enabled ? 'Menonaktifkan aturan' : 'Mengaktifkan aturan', section);
}

export function setCoopFilter(state: AdminState, coopId: string) {
  if (coopId !== 'all' && !state.coops.some((coop) => coop.id === coopId)) {
    throw new Error(`Kandang tidak dikenal: ${coopId}`);
  }
  return { ...state, ui: { ...state.ui, coopFilter: coopId } };
}

export function acknowledgeAlert(state: AdminState, alertId: string) {
  const alert = state.alerts.find((item) => item.id === alertId);
  if (!alert) throw new Error(`Alert tidak dikenal: ${alertId}`);
  const next = {
    ...state,
    alerts: state.alerts.map((item) => (item.id === alertId ? { ...item, acknowledged: true } : item)),
  };
  return logAudit(next, 'Menandai alert dibaca', alert.title);
}

export function toggleCamera(state: AdminState, cameraId: string) {
  const camera = state.cameras.find((item) => item.id === cameraId);
  if (!camera) throw new Error(`Kamera tidak dikenal: ${cameraId}`);
  const next = {
    ...state,
    cameras: state.cameras.map((item) => (item.id === cameraId ? { ...item, active: !item.active } : item)),
  };
  return logAudit(next, camera.active ? 'Menonaktifkan kamera' : 'Mengaktifkan kamera', camera.name);
}

export function toggleDeviceState(state: AdminState, deviceId: string) {
  const device = state.devices.find((item) => item.id === deviceId);
  if (!device) throw new Error(`Perangkat tidak dikenal: ${deviceId}`);
  if (!DEVICE_STATES.has(device.status)) throw new Error(`Status perangkat tidak dikenal: ${device.status}`);
  const nextStatus = device.status === 'offline' ? 'online' : 'offline';
  const next = {
    ...state,
    devices: state.devices.map((item) => (item.id === deviceId ? { ...item, status: nextStatus } : item)),
  };
  return logAudit(next, nextStatus === 'online' ? 'Menyambungkan perangkat' : 'Memutus perangkat', device.name);
}

export function summarize(state: AdminState) {
  const online = state.devices.filter((device) => device.status === 'online').length;
  const warning = state.devices.filter((device) => device.status === 'warning').length;
  const offline = state.devices.filter((device) => device.status === 'offline').length;
  return {
    totalCoops: state.coops.length,
    activeCoops: state.coops.filter((coop) => coop.status === 'aktif').length,
    totalUsers: state.users.length,
    activeUsers: state.users.filter((user) => user.active).length,
    totalDevices: state.devices.length,
    online,
    warning,
    offline,
    openAlerts: state.alerts.filter((alert) => !alert.acknowledged).length,
    flockTotal: state.coops.reduce((total, coop) => total + coop.flockCount, 0),
  };
}

export function toggleTheme(state: AdminState) {
  return { ...state, theme: state.theme === 'night' ? 'aurora' : 'night' };
}

/* ---------- lingkungan kandang (cermin panel pengguna) ---------- */

export function getEnvironmentModel(state: AdminState) {
  const t = state.telemetry;
  const rule = state.rules;
  const tempState = !rule.temperature.enabled
    ? 'off'
    : t.temperatureC > rule.temperature.max
      ? 'high'
      : t.temperatureC < rule.temperature.min
        ? 'low'
        : 'ok';
  const humState = !rule.humidity.enabled
    ? 'off'
    : t.humidityPercent > rule.humidity.max
      ? 'high'
      : t.humidityPercent < rule.humidity.min
        ? 'low'
        : 'ok';
  return {
    temperatureC: t.temperatureC,
    humidityPercent: t.humidityPercent,
    feedAvailable: t.feedAvailable,
    feedLevelPercent: t.feedLevelPercent,
    feedLabel: t.feedAvailable ? 'Tersedia' : 'Habis',
    temperatureState: tempState,
    humidityState: humState,
    temperatureRange: `${rule.temperature.min}–${rule.temperature.max} °C`,
    humidityRange: `${rule.humidity.min}–${rule.humidity.max}%`,
    chartLabels: t.chartLabels,
    temperatureSeries: t.temperature,
    humiditySeries: t.humidity,
  };
}

/* ---------- kontrol aktuator ---------- */

const ACTUATORS = new Set<string>(['waterValve', 'lighting', 'music']);
const ACTUATOR_LABEL: Record<string, string> = { waterValve: 'Valve air', lighting: 'Lampu kandang', music: 'Musik klasik' };

export function toggleActuator(state: AdminState, key: string) {
  if (!ACTUATORS.has(key)) throw new Error(`Aktuator tidak dikenal: ${key}`);
  const current = state.actuators[key as keyof AdminState['actuators']];
  const on = !current.on;
  const nextActuator: Record<string, unknown> = { ...current, on };
  if (key === 'waterValve') nextActuator.flowLpm = on ? 0.7 : 0;
  const next = { ...state, actuators: { ...state.actuators, [key]: nextActuator } as AdminState['actuators'] };
  const detail = key === 'waterValve'
    ? `Valve air minum ${on ? 'dibuka' : 'ditutup'}.`
    : `${ACTUATOR_LABEL[key]} ${on ? 'dinyalakan' : 'dimatikan'}.`;
  return logAudit(next, on ? 'Menyalakan aktuator' : 'Mematikan aktuator', detail);
}

export function setMusicVolume(state: AdminState, value: unknown) {
  const volume = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (!Number.isFinite(volume) || !Number.isInteger(volume)) throw new Error('Volume harus berupa angka bulat');
  if (volume < 0 || volume > 100) throw new Error('Volume harus antara 0 dan 100');
  const next = {
    ...state,
    actuators: { ...state.actuators, music: { ...state.actuators.music, volume } },
  };
  return logAudit(next, 'Mengubah volume musik', `${volume}%`);
}

export function allActuatorsOff(state: AdminState) {
  const next = {
    ...state,
    actuators: {
      waterValve: { ...state.actuators.waterValve, on: false, flowLpm: 0 },
      lighting: { ...state.actuators.lighting, on: false },
      music: { ...state.actuators.music, on: false },
    },
  };
  return logAudit(next, 'Mematikan semua aktuator', 'Valve, lampu, dan musik');
}

export function countActiveActuators(state: AdminState) {
  return Object.values(state.actuators).filter((a) => a.on).length;
}

/* ---------- notifikasi (mencerminkan panel pengguna) ---------- */

export function unreadNotificationCount(state: AdminState) {
  return state.notifications.reduce((n, item) => n + Number(!item.read), 0);
}

export function markNotificationRead(state: AdminState, id: string) {
  const exists = state.notifications.some((item) => item.id === id);
  if (!exists) throw new Error(`Notifikasi tidak dikenal: ${id}`);
  const next = {
    ...state,
    notifications: state.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
  };
  return logAudit(next, 'Menandai notifikasi dibaca', id);
}

export function markAllNotificationsRead(state: AdminState) {
  const next = {
    ...state,
    notifications: state.notifications.map((item) => ({ ...item, read: true })),
  };
  return logAudit(next, 'Menandai semua notifikasi dibaca', `${state.notifications.length} notifikasi`);
}

/* ---------- tema otomatis (siklus siang/sore/malam seperti pengguna) ---------- */

export function getTimeTheme(date = new Date(), preference = 'auto') {
  const hour = date.getHours();
  const period = hour >= 6 && hour < 17 ? 'siang' : hour >= 17 && hour < 20 ? 'sore' : 'malam';
  const pref = preference === 'light' || preference === 'dark' ? preference : 'auto';
  const colorMode = pref === 'auto' ? (period === 'malam' ? 'dark' : 'light') : pref;
  return {
    period,
    periodLabel: { siang: 'Siang', sore: 'Sore', malam: 'Malam' }[period],
    colorMode,
  };
}

export function resolveTheme(state: AdminState, date = new Date()) {
  if (state.themePreference === 'manual') return state.theme;
  const { period } = getTimeTheme(date, 'auto');
  if (period === 'malam') return 'night';
  if (period === 'sore') return 'sore';
  return 'aurora';
}

export function setThemePreference(state: AdminState, preference: string) {
  if (!['auto', 'manual'].includes(preference)) throw new Error(`Preferensi tema tidak dikenal: ${preference}`);
  return { ...state, themePreference: preference };
}

export { ACTUATORS };

export function resetAdminDemo(state: AdminState) {
  const fresh = createAdminState();
  return { ...fresh, session: state.session, currentUser: state.currentUser, theme: state.theme };
}

export { ADMIN_PAGES, ROLES, DEVICE_STATES };
