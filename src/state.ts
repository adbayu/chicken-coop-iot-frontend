/** Pemetaan murni data backend -> tampilan panel pengguna. Tidak ada data bawaan. */
import type { Dashboard, TelemetryPoint } from './api.ts';
import type { PageId } from './ui-types.ts';
export type { PageId } from './ui-types.ts';

export type ControlKey = 'waterPump' | 'lighting' | 'music';
export const ACTUATOR_OF = { waterPump: 'water_pump', lighting: 'lighting', music: 'music' } as const;

const PAGES = new Set<string>(['login', 'signup', 'home', 'monitor', 'controls', 'camera', 'notifications', 'profile']);

export function normalizePage(page: string | null | undefined): PageId {
  return page && PAGES.has(page) ? (page as PageId) : 'home';
}

export function parseVolume(value: unknown): number {
  const volume = String(value ?? '').trim() === '' ? NaN : Number(value);
  if (!Number.isInteger(volume) || volume < 0 || volume > 100) throw new Error('Volume harus angka bulat 0 sampai 100.');
  return volume;
}

const reading = (value: number | null | undefined) => (value == null ? '—' : value.toFixed(1));

/** Status aktuator = laporan terakhir perangkat; belum pernah lapor berarti belum diketahui. */
const status = (report: { on: boolean; reportedAt: string | null } | undefined) =>
  (!report?.reportedAt ? 'Belum ada data' : report.on ? 'Menyala' : 'Mati');

export function getDashboardModel(displayName: string, dashboard: Dashboard | null) {
  const actuators = dashboard?.actuators;
  const lastSeen = dashboard?.connection.lastSeenAt;
  return {
    displayName: displayName || 'Pengguna',
    coopName: dashboard?.coop.name ?? '',
    connectionLabel: dashboard?.connection.online ? 'Perangkat online' : lastSeen ? 'Perangkat offline' : 'Perangkat belum terhubung',
    online: Boolean(dashboard?.connection.online),
    flockCount: dashboard ? String(dashboard.coop.flockCount) : '—',
    temperatureC: reading(dashboard?.telemetry?.temperatureC),
    humidityPercent: reading(dashboard?.telemetry?.humidityPercent),
    pumpLabel: status(actuators?.waterPump),
    lightingLabel: status(actuators?.lighting),
    musicLabel: status(actuators?.music),
    musicVolume: actuators?.music.volume ?? null,
  };
}

/** Ringkas telemetri menjadi paling banyak `max` titik (selalu menyertakan yang terbaru). */
export function toChartSeries(points: TelemetryPoint[], key: 'temperatureC' | 'humidityPercent', max = 30) {
  const valid = points.filter((p) => p[key] != null);
  const step = Math.max(1, Math.ceil(valid.length / max));
  const picked = valid.filter((_, i) => (valid.length - 1 - i) % step === 0);
  return {
    values: picked.map((p) => p[key] as number),
    labels: picked.map((p) => new Date(p.recordedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })),
  };
}
