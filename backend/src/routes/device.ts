import { requireDevice } from '../auth.js';
import { fail, tx, type Queryable } from '../db.js';
import { evaluateTelemetry } from '../automation.js';
import type { FastifyInstance } from 'fastify';
import type { CommandRow } from '../types.js';

type State = { on: boolean; volume?: number; track?: number };
interface TelemetryBody {
  temperature_c?: number | null; humidity_pct?: number | null; firmware?: string; rssi?: number;
  actuators?: Record<string, State>;
}

// Perintah yang tidak diambil/di-ack dalam 60 detik dibatalkan, supaya pompa/lampu tidak menyala terlambat.
export const COMMAND_TTL_MS = 60_000;
/** log yang disimpan per perangkat; yang lebih lama dihapus (boot + tiap 10 menit ≈ 3 hari; ±500 × 3 KB ≈ 1,5 MB per ESP) */
export const DEVICE_LOG_KEEP = 500;

interface DeviceLogBody { kind: 'boot' | 'berkala'; firmware?: string; resetReason?: string; uptimeS?: number; previousLog?: string; log: string }

export async function expireStaleCommands(db: Queryable, coopId: string, now = Date.now()): Promise<void> {
  await db.prepare(`UPDATE commands SET status = 'expired', error = 'timeout'
    WHERE coop_id = ? AND status IN ('pending', 'sent') AND created_at < ?`).run(coopId, now - COMMAND_TTL_MS);
}

const onOff = (extra: object = {}) => ({
  type: 'object', required: ['on'], additionalProperties: false, properties: { on: { type: 'boolean' }, ...extra },
});

export default async function deviceRoutes(app: FastifyInstance) {
  const { db } = app;
  app.addHook('preHandler', requireDevice);

  app.post<{ Body: TelemetryBody }>('/device/telemetry', {
    schema: { body: { type: 'object', additionalProperties: false, properties: {
      temperature_c: { type: ['number', 'null'], minimum: -40, maximum: 125 },
      humidity_pct: { type: ['number', 'null'], minimum: 0, maximum: 100 },
      firmware: { type: 'string', maxLength: 32 },
      rssi: { type: 'integer', minimum: -127, maximum: 0 },
      actuators: { type: 'object', additionalProperties: false, properties: {
        water_pump: onOff(),
        lighting: onOff(),
        music: onOff({ volume: { type: 'integer', minimum: 0, maximum: 100 }, track: { type: 'integer', minimum: 1, maximum: 255 } }),
      } },
    } } },
  }, async (request) => {
    const device = request.device;
    const b = request.body;
    const now = Date.now();
    const commands = await tx(db, async (t) => {
      // shortcut: simpan setiap sampel (10 dtk ≈ 8.640 baris/hari/kandang); tambah downsampling bila DB membesar.
      if (b.temperature_c != null || b.humidity_pct != null) {
        await t.prepare(`INSERT INTO telemetry (device_id, coop_id, recorded_at, temperature_c, humidity_pct)
          VALUES (?, ?, ?, ?, ?)`).run(device.id, device.coop_id, now, b.temperature_c ?? null, b.humidity_pct ?? null);
      }
      for (const [actuator, state] of Object.entries(b.actuators ?? {})) {
        const { on, ...params } = state;
        await t.prepare(`INSERT INTO actuator_state (coop_id, actuator, is_on, params, reported_at) VALUES (?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE is_on = VALUES(is_on), params = VALUES(params), reported_at = VALUES(reported_at)`)
          .run(device.coop_id, actuator, Number(on), JSON.stringify(params), now);
      }
      await t.prepare('UPDATE devices SET last_seen_at = ?, firmware = COALESCE(?, firmware), rssi = COALESCE(?, rssi) WHERE id = ?')
        .run(now, b.firmware ?? null, b.rssi ?? null, device.id);
      await evaluateTelemetry(t, device.coop_id, b.temperature_c ?? null, b.humidity_pct ?? null, now);

      await expireStaleCommands(t, device.coop_id, now);
      const pending = await t.prepare(`SELECT id, actuator, payload FROM commands WHERE coop_id = ? AND status = 'pending' ORDER BY id FOR UPDATE`).all<CommandRow>(device.coop_id);
      // hanya tandai yang benar-benar dikirim; perintah yang masuk sesudah SELECT tetap pending
      if (pending.length) {
        await t.prepare(`UPDATE commands SET status = 'sent', sent_at = ? WHERE id IN (?)`).run(now, pending.map((c) => c.id));
      }
      return pending.map((c) => ({ id: c.id, actuator: c.actuator, ...JSON.parse(c.payload) }));
    });
    return { commands, serverTime: new Date(now).toISOString() };
  });

  // ESP mengirim jejak log-nya: sekali sesudah boot (berisi jejak sebelum restart) dan berkala.
  app.post<{ Body: DeviceLogBody }>('/device/log', {
    schema: { body: { type: 'object', required: ['kind', 'log'], additionalProperties: false, properties: {
      kind: { type: 'string', enum: ['boot', 'berkala'] },
      firmware: { type: 'string', maxLength: 32 },
      resetReason: { type: 'string', maxLength: 80 },
      uptimeS: { type: 'integer', minimum: 0 },
      previousLog: { type: 'string', maxLength: 20000 },
      log: { type: 'string', maxLength: 20000 },
    } } },
  }, async (request, reply) => {
    const device = request.device;
    const b = request.body;
    await tx(db, async (t) => {
      await t.prepare(`INSERT INTO device_logs (device_id, received_at, kind, firmware, reset_reason, uptime_s, previous_log, log)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(device.id, Date.now(), b.kind, b.firmware ?? null, b.resetReason ?? null,
        b.uptimeS ?? null, b.previousLog ?? null, b.log);
      const cut = await t.prepare('SELECT id FROM device_logs WHERE device_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?')
        .get<{ id: number }>(device.id, DEVICE_LOG_KEEP);
      if (cut) await t.prepare('DELETE FROM device_logs WHERE device_id = ? AND id <= ?').run(device.id, cut.id);
    });
    return reply.code(201).send({ ok: true });
  });

  app.post<{ Params: { id: number }; Body: { ok: boolean; error?: string } }>('/device/commands/:id/ack', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'integer', minimum: 1 } } },
      body: { type: 'object', required: ['ok'], additionalProperties: false, properties: { ok: { type: 'boolean' }, error: { type: 'string', maxLength: 200 } } },
    },
  }, async (request) => {
    const command = await db.prepare('SELECT * FROM commands WHERE id = ? AND coop_id = ?').get<CommandRow>(request.params.id, request.device.coop_id);
    if (!command) throw fail(404, 'not_found', 'Perintah tidak ditemukan');
    if (command.status !== 'sent') throw fail(409, 'invalid_state', `Perintah berstatus ${command.status}`);
    const { ok, error = null } = request.body;
    const now = Date.now();
    await tx(db, async (t) => {
      await t.prepare('UPDATE commands SET status = ?, done_at = ?, error = ? WHERE id = ?').run(ok ? 'done' : 'failed', now, ok ? null : error, command.id);
      if (!ok) return;
      // ESP sudah menjalankan perintah: tampilkan statusnya sekarang, jangan tunggu telemetri berikutnya (~10 dtk).
      // Telemetri berikutnya tetap menimpa nilai ini (mis. pompa yang mati otomatis).
      const { on, ...params } = JSON.parse(command.payload) as State;
      const current = await t.prepare('SELECT params FROM actuator_state WHERE coop_id = ? AND actuator = ? FOR UPDATE')
        .get<{ params: string }>(command.coop_id, command.actuator);
      const merged = { ...(current ? JSON.parse(current.params) : {}), ...params };
      await t.prepare(`INSERT INTO actuator_state (coop_id, actuator, is_on, params, reported_at) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE is_on = VALUES(is_on), params = VALUES(params), reported_at = VALUES(reported_at)`)
        .run(command.coop_id, command.actuator, Number(on), JSON.stringify(merged), now);
    });
    return { id: command.id, status: ok ? 'done' : 'failed' };
  });
}
