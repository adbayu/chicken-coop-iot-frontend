/** Klien tunggal backend /api/v1 (cookie sesi, satu origin). Kontraknya ada di backend/README.md. */
import type { FinanceEntry, FinanceKind } from './finance.ts';

export type Role = 'admin' | 'pengguna';
export type Actuator = 'water_pump' | 'lighting' | 'music';

/** Urutan sama dengan /mp3/0001.mp3 .. 0004.mp3 di microSD perangkat. */
export const MUSIC_TRACKS = [
  'Relaxing Music Farm Animals',
  'Calming Piano Music',
  'Music for Chickens (1 jam)',
  'Calming Music to Relax Your Hen',
];

export interface User {
  id: string; name: string; email: string; phone: string; role: Role; active: boolean;
  coopIds: string[]; createdAt: string; lastActiveAt: string | null;
}
export interface CoopSummary { id: string; name: string; location: string; flockCount: number }
export interface Coop extends CoopSummary { status: 'aktif' | 'nonaktif'; createdAt: string }
export interface Device {
  id: string; coopId: string; name: string; type: 'esp' | 'sensor' | 'actuator' | 'camera'; firmware: string | null;
  rssi: number | null; hasApiKey: boolean; status: 'online' | 'offline'; lastSeenAt: string | null; createdAt: string;
}
export interface TelemetryPoint { recordedAt: string; temperatureC: number | null; humidityPercent: number | null }
/** busy = ada perintah (dari siapa pun) yang belum selesai untuk alat ini. */
export interface ActuatorReport { on: boolean; reportedAt: string | null; busy: boolean }
export interface EggLog {
  date: string; eggCount: number; flockCount: number; note: string; version: number;
  /** pakan yang diberikan hari itu dan berat telur, kg; opsional */
  feedKg: number | null; eggKg: number | null; updatedAt: string; updatedBy: string | null;
}
export type FlockKind = 'mati' | 'afkir' | 'tambah';
export interface FlockEvent {
  id: number; date: string; kind: FlockKind; count: number; flockAfter: number; note: string; createdAt: string; createdBy: string | null;
}
/** totals = seluruh catatan kandang (bukan hanya rentang from..to), untuk HPP. */
export interface FinanceList { from: string; to: string; entries: FinanceEntry[]; totals: { biaya: number; jual: number; ekorJual: number; bibit: number } }
export interface FinanceInput {
  date: string; kind: FinanceKind; category: string; qty?: number; amount: number; note?: string;
  /** jual saja: kurangi populasi; expected = jumlah ayam yang terakhir dilihat pengguna */
  reduceFlock?: boolean; expected?: number;
}
export interface LightWindow { on: string; off: string }
export interface Rules {
  tempMin: number | null; tempMax: number | null; humMin: number | null; humMax: number | null;
  offlineMin: number | null; lightSchedule: LightWindow[];
}
export type AlertKind = 'temp_high' | 'temp_low' | 'hum_high' | 'hum_low' | 'offline';
export interface Alert {
  id: number; coopId: string; coopName: string | null; kind: AlertKind; value: number | null; threshold: number | null;
  startedAt: string; resolvedAt: string | null;
}
export type LogCategory = 'alat' | 'telur' | 'populasi' | 'pengguna' | 'kandang' | 'perangkat' | 'lainnya';
export interface DeviceLog {
  id: number; deviceId: string; deviceName: string; coopId: string; receivedAt: string; kind: 'boot' | 'berkala';
  firmware: string | null; resetReason: string | null; uptimeS: number | null; previousLog: string | null; log: string;
}
export interface AdminLogItem {
  id: string; at: string; category: LogCategory; action: string; actor: { id: string | null; name: string | null };
  coop: { id: string; name: string | null } | null; target: string | null; detail: Record<string, unknown>;
}
export interface LogQuery { from?: number; to?: number; coopId?: string; actorId?: string; category?: string; before?: number; limit?: number }
export interface Dashboard {
  coop: CoopSummary;
  connection: { online: boolean; lastSeenAt: string | null };
  telemetry: TelemetryPoint | null;
  actuators: {
    waterPump: ActuatorReport; lighting: ActuatorReport;
    music: ActuatorReport & { volume: number | null; track: number | null };
  };
}
export type ActivityItem = { id: string; at: string; actor: { id: string | null; name: string | null } } & (
  | { kind: 'command'; actuator: Actuator; payload: { on: boolean; volume?: number; track?: number }; status: Command['status']; error: string | null; doneAt: string | null }
  | { kind: 'egg'; action: 'egg_log_saved' | 'egg_log_deleted'; detail: { date: string; eggCount?: number } }
  | { kind: 'flock'; action: 'update_flock'; detail: { from: number; to: number } }
  | { kind: 'flock'; action: 'flock_event'; detail: { from: number; to: number; kind: FlockKind; count: number; date: string } }
);
export interface Command {
  id: number; coopId: string; actuator: Actuator; status: 'pending' | 'sent' | 'done' | 'failed' | 'expired';
  createdAt: string; sentAt: string | null; doneAt: string | null; error: string | null;
}
export interface AuditEntry {
  id: number; actorId: string | null; actorName: string; action: string; targetType: string;
  targetId: string | null; detail: Record<string, unknown>; createdAt: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(0, 'network', 'Tidak dapat menghubungi server. Periksa koneksi.');
  }
  const data = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
  if (!response.ok || data === null) {
    throw new ApiError(response.status, data?.error?.code ?? 'error', data?.error?.message ?? 'Server tidak merespons dengan benar.');
  }
  return data as T;
}

const id = encodeURIComponent;

export const api = {
  register: (body: { name: string; email: string; phone?: string; password: string }) => call<{ user: User }>('POST', '/auth/register', body),
  login: (email: string, password: string) => call<{ user: User }>('POST', '/auth/login', { email, password }),
  logout: () => call<{ ok: true }>('POST', '/auth/logout'),
  me: () => call<{ user: User; coops: CoopSummary[] }>('GET', '/auth/me'),
  updateMe: (body: { name?: string; phone?: string }) => call<{ user: User }>('PATCH', '/auth/me', body),
  changePassword: (currentPassword: string, newPassword: string) => call<{ ok: true }>('POST', '/auth/me/password', { currentPassword, newPassword }),

  dashboard: (coopId: string) => call<Dashboard>('GET', `/coops/${id(coopId)}/dashboard`),
  telemetry: (coopId: string, from: Date, limit = 5000, to?: Date, bucketSeconds?: number) => call<{ points: TelemetryPoint[] }>('GET',
    `/coops/${id(coopId)}/telemetry?from=${id(from.toISOString())}&limit=${limit}${to ? `&to=${id(to.toISOString())}` : ''}${bucketSeconds ? `&bucket=${bucketSeconds}` : ''}`),
  sendCommand: (coopId: string, actuator: Actuator, body: { on: boolean; volume?: number; track?: number }) =>
    call<{ command: Command }>('POST', `/coops/${id(coopId)}/actuators/${actuator}`, body),
  command: (commandId: number) => call<{ command: Command }>('GET', `/commands/${commandId}`),
  activity: (coopId: string, limit = 50) => call<{ items: ActivityItem[] }>('GET', `/coops/${id(coopId)}/activity?limit=${limit}`),
  eggs: (coopId: string, from: string, to: string) => call<{ logs: EggLog[] }>('GET', `/coops/${id(coopId)}/eggs?from=${from}&to=${to}`),
  saveEggs: (coopId: string, date: string, body: { eggCount: number; note: string; feedKg?: number | null; eggKg?: number | null; version: number | null }) =>
    call<{ log: EggLog }>('PUT', `/coops/${id(coopId)}/eggs/${date}`, body),
  deleteEggs: (coopId: string, date: string, version: number) => call<{ ok: true }>('DELETE', `/coops/${id(coopId)}/eggs/${date}?version=${version}`),
  setFlock: (coopId: string, flockCount: number, expected: number) => call<{ flockCount: number }>('PATCH', `/coops/${id(coopId)}/flock`, { flockCount, expected }),
  flockEvents: (coopId: string, from: string, to: string) => call<{ events: FlockEvent[] }>('GET', `/coops/${id(coopId)}/flock-events?from=${from}&to=${to}`),
  addFlockEvent: (coopId: string, body: { date: string; kind: FlockKind; count: number; note?: string; expected: number }) =>
    call<{ event: FlockEvent }>('POST', `/coops/${id(coopId)}/flock-events`, body),
  finance: (coopId: string, from: string, to: string) => call<FinanceList>('GET', `/coops/${id(coopId)}/finance?from=${from}&to=${to}`),
  addFinance: (coopId: string, body: FinanceInput) => call<{ entry: FinanceEntry; flockCount: number }>('POST', `/coops/${id(coopId)}/finance`, body),
  deleteFinance: (coopId: string, entryId: number) => call<{ ok: true }>('DELETE', `/coops/${id(coopId)}/finance/${entryId}`),
  rules: (coopId: string) => call<{ rules: Rules & { updatedAt: string | null; updatedBy: string | null }; timeZone: string }>('GET', `/coops/${id(coopId)}/rules`),
  saveRules: (coopId: string, rules: Rules) => call<{ rules: Rules }>('PUT', `/coops/${id(coopId)}/rules`, rules),
  alerts: (coopId: string, status: 'open' | 'all' = 'all', limit = 50) => call<{ alerts: Alert[] }>('GET', `/coops/${id(coopId)}/alerts?status=${status}&limit=${limit}`),

  admin: {
    users: () => call<{ users: User[] }>('GET', '/admin/users'),
    createUser: (body: { name: string; email: string; phone?: string; password: string; role: Role }) => call<{ user: User }>('POST', '/admin/users', body),
    updateUser: (userId: string, body: Partial<{ name: string; phone: string; role: Role; active: boolean; password: string }>) => call<{ user: User }>('PATCH', `/admin/users/${id(userId)}`, body),
    coops: () => call<{ coops: Coop[] }>('GET', '/admin/coops'),
    createCoop: (body: { name: string; location?: string; flockCount?: number }) => call<{ coop: Coop }>('POST', '/admin/coops', body),
    updateCoop: (coopId: string, body: Partial<{ name: string; location: string; flockCount: number; status: 'aktif' | 'nonaktif' }>) => call<{ coop: Coop }>('PATCH', `/admin/coops/${id(coopId)}`, body),
    setMembers: (coopId: string, userIds: string[]) => call<{ coopId: string; userIds: string[] }>('PUT', `/admin/coops/${id(coopId)}/members`, { userIds }),
    devices: () => call<{ devices: Device[] }>('GET', '/admin/devices'),
    createDevice: (body: { coopId: string; name: string; type?: Device['type'] }) => call<{ device: Device; apiKey: string | null }>('POST', '/admin/devices', body),
    updateDevice: (deviceId: string, body: Partial<{ name: string; coopId: string; revokeKey: boolean }>) => call<{ device: Device }>('PATCH', `/admin/devices/${id(deviceId)}`, body),
    rotateKey: (deviceId: string) => call<{ apiKey: string }>('POST', `/admin/devices/${id(deviceId)}/rotate-key`),
    auditLog: (limit = 100) => call<{ entries: AuditEntry[] }>('GET', `/admin/audit-log?limit=${limit}`),
    logs: (query: LogQuery = {}) => call<{ items: AdminLogItem[]; nextBefore: number | null }>('GET', `/admin/logs?${new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString()}`),
    deviceLogs: (query: { deviceId?: string; before?: number; limit?: number } = {}) => call<{ items: DeviceLog[]; nextBefore: number | null }>('GET', `/admin/device-logs?${new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString()}`),
    alerts: (status: 'open' | 'all' = 'all', limit = 100) => call<{ alerts: Alert[] }>('GET', `/admin/alerts?status=${status}&limit=${limit}`),
    eggs: (from: string, to: string, coopId?: string) => call<{ logs: (EggLog & { coopId: string })[]; flockEvents: (FlockEvent & { coopId: string })[] }>('GET',
      `/admin/eggs?from=${from}&to=${to}${coopId ? `&coopId=${id(coopId)}` : ''}`),
    setUserCoops: (userId: string, coopIds: string[]) => call<{ user: User }>('PUT', `/admin/users/${id(userId)}/coops`, { coopIds }),
    deleteDevice: (deviceId: string) => call<{ ok: true }>('DELETE', `/admin/devices/${id(deviceId)}`),
  },
};
