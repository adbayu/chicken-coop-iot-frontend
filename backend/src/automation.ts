/**
 * Aturan kandang: peringatan suhu/kelembapan/offline dan jadwal lampu.
 * Peringatan dievaluasi setiap telemetri masuk; offline dan jadwal lampu oleh tick berkala (startAutomation).
 */
import { audit, iso, type Db, type Queryable } from './db.js';
import { COMMAND_TTL_MS } from './routes/device.js';

export interface LightWindow { on: string; off: string }
export interface Rules {
  tempMin: number | null; tempMax: number | null; humMin: number | null; humMax: number | null;
  offlineMin: number | null; lightSchedule: LightWindow[];
}
interface RulesRow {
  temp_min: number | null; temp_max: number | null; hum_min: number | null; hum_max: number | null;
  offline_min: number | null; light_schedule: string; light_last: string | null; updated_at: number; updated_by_name?: string | null;
}
export type AlertKind = 'temp_high' | 'temp_low' | 'hum_high' | 'hum_low' | 'offline';
export interface AlertRow {
  id: number; coop_id: string; kind: AlertKind; value: number | null; threshold: number | null;
  started_at: number; resolved_at: number | null; coop_name?: string;
}

/** Bawaan bila admin belum menyimpan aturan: suhu panas dan perangkat offline sudah dipantau. */
export const DEFAULT_RULES: Rules = { tempMin: null, tempMax: 32, humMin: null, humMax: null, offlineMin: 5, lightSchedule: [] };

// Selisih yang harus dilewati sebelum peringatan dinyatakan selesai, supaya tidak berkedip di sekitar ambang.
const HYSTERESIS = { temp: 0.5, hum: 2 };

export const TIME_ZONE = process.env.APP_TZ ?? 'Asia/Jakarta';

export function rulesView(row: RulesRow | undefined): Rules & { updatedAt: string | null; updatedBy: string | null } {
  if (!row) return { ...DEFAULT_RULES, updatedAt: null, updatedBy: null };
  return {
    tempMin: row.temp_min, tempMax: row.temp_max, humMin: row.hum_min, humMax: row.hum_max, offlineMin: row.offline_min,
    lightSchedule: JSON.parse(row.light_schedule) as LightWindow[], updatedAt: iso(row.updated_at), updatedBy: row.updated_by_name ?? null,
  };
}

export async function loadRules(db: Queryable, coopId: string): Promise<Rules> {
  return rulesView(await db.prepare('SELECT * FROM coop_rules WHERE coop_id = ?').get<RulesRow>(coopId));
}

export const alertView = (row: AlertRow) => ({
  id: row.id, coopId: row.coop_id, coopName: row.coop_name ?? null, kind: row.kind, value: row.value, threshold: row.threshold,
  startedAt: iso(row.started_at), resolvedAt: iso(row.resolved_at),
});

async function setAlert(db: Queryable, coopId: string, kind: AlertKind, active: boolean, clear: boolean, value: number | null, threshold: number | null, now: number) {
  const open = await db.prepare('SELECT id FROM alerts WHERE coop_id = ? AND kind = ? AND resolved_at IS NULL LIMIT 1').get<{ id: number }>(coopId, kind);
  if (active && !open) {
    await db.prepare('INSERT INTO alerts (coop_id, kind, value, threshold, started_at) VALUES (?, ?, ?, ?, ?)').run(coopId, kind, value, threshold, now);
  } else if (open && active) {
    // simpan nilai terburuk terakhir supaya tampilan menunjukkan kondisi sekarang
    await db.prepare('UPDATE alerts SET value = ? WHERE id = ?').run(value, open.id);
  } else if (open && clear) {
    await db.prepare('UPDATE alerts SET resolved_at = ?, value = ? WHERE id = ?').run(now, value, open.id);
  }
}

/** Dipanggil di dalam transaksi telemetri. Perangkat yang lapor berarti tidak offline lagi. */
export async function evaluateTelemetry(db: Queryable, coopId: string, temp: number | null, hum: number | null, now = Date.now()): Promise<void> {
  const r = await loadRules(db, coopId);
  await setAlert(db, coopId, 'offline', false, true, null, null, now);
  if (temp != null) {
    await setAlert(db, coopId, 'temp_high', r.tempMax != null && temp > r.tempMax, r.tempMax == null || temp <= r.tempMax - HYSTERESIS.temp, temp, r.tempMax, now);
    await setAlert(db, coopId, 'temp_low', r.tempMin != null && temp < r.tempMin, r.tempMin == null || temp >= r.tempMin + HYSTERESIS.temp, temp, r.tempMin, now);
  }
  if (hum != null) {
    await setAlert(db, coopId, 'hum_high', r.humMax != null && hum > r.humMax, r.humMax == null || hum <= r.humMax - HYSTERESIS.hum, hum, r.humMax, now);
    await setAlert(db, coopId, 'hum_low', r.humMin != null && hum < r.humMin, r.humMin == null || hum >= r.humMin + HYSTERESIS.hum, hum, r.humMin, now);
  }
}

/** Ambang yang dihapus admin langsung menutup peringatannya. */
export async function closeDisabledAlerts(db: Queryable, coopId: string, r: Rules, now = Date.now()): Promise<void> {
  const off: AlertKind[] = [];
  if (r.tempMax == null) off.push('temp_high');
  if (r.tempMin == null) off.push('temp_low');
  if (r.humMax == null) off.push('hum_high');
  if (r.humMin == null) off.push('hum_low');
  if (r.offlineMin == null) off.push('offline');
  if (off.length) await db.prepare('UPDATE alerts SET resolved_at = ? WHERE coop_id = ? AND resolved_at IS NULL AND kind IN (?)').run(now, coopId, off);
}

/** Jam dan tanggal lokal kandang, mis. { date: '2026-12-05', time: '05:00' }. */
export function localClock(now: number, timeZone = TIME_ZONE) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Status lampu yang dijadwalkan tepat pada menit ini, atau null bila menit ini bukan batas jadwal. */
export function scheduledLight(schedule: LightWindow[], time: string): boolean | null {
  if (schedule.some((w) => w.off === time)) return false;
  if (schedule.some((w) => w.on === time)) return true;
  return null;
}

/** Satu putaran: buka peringatan offline dan jalankan jadwal lampu yang jatuh pada menit ini. */
export async function automationTick(db: Db, now = Date.now(), timeZone = TIME_ZONE): Promise<void> {
  const coops = await db.prepare(`SELECT c.id, r.offline_min, r.light_schedule, r.light_last, r.coop_id AS has_rules,
      (SELECT MAX(last_seen_at) FROM devices d WHERE d.coop_id = c.id) AS last_seen
    FROM coops c LEFT JOIN coop_rules r ON r.coop_id = c.id WHERE c.status = 'aktif'`)
    .all<{ id: string; offline_min: number | null; light_schedule: string | null; light_last: string | null; has_rules: string | null; last_seen: number | null }>();
  const { date, time } = localClock(now, timeZone);
  for (const c of coops) {
    const offlineMin = c.has_rules ? c.offline_min : DEFAULT_RULES.offlineMin;
    // kandang yang perangkatnya belum pernah lapor tidak dianggap offline
    if (offlineMin != null && c.last_seen != null && now - c.last_seen > offlineMin * 60_000) {
      await setAlert(db, c.id, 'offline', true, false, Math.round((now - c.last_seen) / 60_000), offlineMin, now);
    }
    const schedule = c.light_schedule ? JSON.parse(c.light_schedule) as LightWindow[] : [];
    const want = scheduledLight(schedule, time);
    const stamp = `${date} ${time}`;
    if (want === null || c.light_last === stamp) continue;
    // tandai dulu: dua proses / dua tick dalam menit yang sama tidak mengirim perintah ganda
    const claimed = await db.prepare('UPDATE coop_rules SET light_last = ? WHERE coop_id = ? AND (light_last IS NULL OR light_last <> ?)').run(stamp, c.id, stamp);
    if (!claimed.changes) continue;
    await db.prepare(`UPDATE commands SET status = 'expired', error = 'timeout' WHERE coop_id = ? AND status IN ('pending', 'sent') AND created_at < ?`)
      .run(c.id, now - COMMAND_TTL_MS);
    const inserted = await db.prepare('INSERT INTO commands (coop_id, actuator, payload, requested_by, created_at) VALUES (?, ?, ?, NULL, ?)')
      .run(c.id, 'lighting', JSON.stringify({ on: want }), now);
    await audit(db, null, 'actuator_command', 'coop', c.id, { actuator: 'lighting', on: want, schedule: time, commandId: Number(inserted.lastInsertRowid) });
  }
}

/** Jalankan tick setiap 20 detik (setiap menit kena minimal sekali). Mengembalikan fungsi untuk berhenti. */
export function startAutomation(db: Db, log: (error: unknown) => void): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    automationTick(db).catch(log).finally(() => { running = false; });
  }, 20_000);
  return () => clearInterval(timer);
}
