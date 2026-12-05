import { requireUser, assertCoopAccess } from '../auth.js';
import { audit, fail, iso, tx } from '../db.js';
import { COMMAND_TTL_MS, expireStaleCommands } from './device.js';
import { ONLINE_WINDOW_MS } from './admin.js';
import type { FastifyInstance } from 'fastify';
import type { ActuatorRow, CommandRow, CoopRow, IdParams, TelemetryRow } from '../types.js';

const coopParam = { type: 'object', properties: { id: { type: 'string', maxLength: 64 } } };
const DAY_MS = 24 * 60 * 60 * 1000;

function telemetryView(row: TelemetryRow) {
  return {
    recordedAt: iso(row.recorded_at),
    temperatureC: row.temperature_c,
    humidityPercent: row.humidity_pct,
  };
}

function commandView(row: CommandRow) {
  return {
    id: row.id, coopId: row.coop_id, actuator: row.actuator, payload: JSON.parse(row.payload), status: row.status,
    createdAt: iso(row.created_at), sentAt: iso(row.sent_at), doneAt: iso(row.done_at), error: row.error,
  };
}

export default async function coopRoutes(app: FastifyInstance) {
  const { db } = app;
  app.addHook('preHandler', requireUser);

  app.get<{ Params: IdParams }>('/coops/:id/dashboard', { schema: { params: coopParam } }, async (request) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    const coop = await db.prepare('SELECT id, name, location, flock_count FROM coops WHERE id = ?').get<CoopRow>(coopId);
    if (!coop) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
    const lastSeen = (await db.prepare('SELECT MAX(last_seen_at) AS t FROM devices WHERE coop_id = ?').get<{ t: number | null }>(coopId))?.t;
    const latest = await db.prepare('SELECT * FROM telemetry WHERE coop_id = ? ORDER BY recorded_at DESC LIMIT 1').get<TelemetryRow>(coopId);
    const actuators: Record<string, object> = {
      waterPump: { on: false, reportedAt: null, busy: false }, lighting: { on: false, reportedAt: null, busy: false },
      music: { on: false, volume: null, track: null, reportedAt: null, busy: false },
    };
    const keyOf = (actuator: string) => (actuator === 'water_pump' ? 'waterPump' : actuator);
    for (const row of await db.prepare('SELECT * FROM actuator_state WHERE coop_id = ?').all<ActuatorRow>(coopId)) {
      const key = keyOf(row.actuator);
      actuators[key] = { ...actuators[key], ...JSON.parse(row.params), on: Boolean(row.is_on), reportedAt: iso(row.reported_at) };
    }
    // busy = ada perintah (dari siapa pun) yang belum selesai, supaya pengguna lain tidak mengirim perintah bertabrakan
    const active = await db.prepare(`SELECT DISTINCT actuator FROM commands WHERE coop_id = ? AND status IN ('pending', 'sent') AND created_at >= ?`)
      .all<{ actuator: string }>(coopId, Date.now() - COMMAND_TTL_MS);
    for (const { actuator } of active) actuators[keyOf(actuator)] = { ...actuators[keyOf(actuator)], busy: true };
    return {
      coop: { id: coop.id, name: coop.name, location: coop.location, flockCount: coop.flock_count },
      connection: { online: Boolean(lastSeen && Date.now() - lastSeen < ONLINE_WINDOW_MS), lastSeenAt: iso(lastSeen) },
      telemetry: latest ? telemetryView(latest) : null,
      // Status aktuator = laporan terakhir ESP, bukan perintah yang dikirim.
      actuators,
    };
  });

  app.get<{ Params: IdParams; Querystring: { from?: string; to?: string; limit?: number } }>('/coops/:id/telemetry', {
    schema: { params: coopParam, querystring: { type: 'object', properties: {
      from: { type: 'string', format: 'date-time' }, to: { type: 'string', format: 'date-time' },
      limit: { type: 'integer', minimum: 1, maximum: 10_000 },
    } } },
  }, async (request) => {
    await assertCoopAccess(request, request.params.id);
    const to = request.query.to ? Date.parse(request.query.to) : Date.now();
    const from = request.query.from ? Date.parse(request.query.from) : to - DAY_MS;
    if (from > to) throw fail(400, 'validation', '"from" harus sebelum "to"');
    const rows = await db.prepare(`SELECT * FROM telemetry WHERE coop_id = ? AND recorded_at BETWEEN ? AND ?
      ORDER BY recorded_at DESC, id DESC LIMIT ?`).all<TelemetryRow>(request.params.id, from, to, request.query.limit ?? 2000);
    return { from: iso(from), to: iso(to), points: rows.reverse().map(telemetryView) };
  });

  app.post<{ Params: IdParams & { actuator: string }; Body: { on: boolean; volume?: number; track?: number } }>('/coops/:id/actuators/:actuator', {
    schema: {
      params: { type: 'object', properties: { id: { type: 'string', maxLength: 64 }, actuator: { type: 'string', enum: ['water_pump', 'lighting', 'music'] } } },
      body: { type: 'object', required: ['on'], additionalProperties: false, properties: {
        on: { type: 'boolean' },
        volume: { type: 'integer', minimum: 0, maximum: 100 },
        track: { type: 'integer', minimum: 1, maximum: 255 },
      } },
    },
  }, async (request, reply) => {
    const { id: coopId, actuator } = request.params;
    await assertCoopAccess(request, coopId);
    const { on, volume, track } = request.body;
    if (actuator !== 'music' && (volume != null || track != null)) {
      throw fail(400, 'validation', 'Hanya musik yang menerima volume/track');
    }
    const payload = actuator === 'music' ? { on, ...(volume != null && { volume }), ...(track != null && { track }) } : { on };
    const lastInsertRowid = await tx(db, async (t) => {
      // kunci baris kandang supaya dua orang yang menekan bersamaan diproses bergiliran
      await t.prepare('SELECT id FROM coops WHERE id = ? FOR UPDATE').get(coopId);
      await expireStaleCommands(t, coopId);
      const running = await t.prepare(`SELECT c.id, u.name FROM commands c LEFT JOIN users u ON u.id = c.requested_by
        WHERE c.coop_id = ? AND c.actuator = ? AND c.status IN ('pending', 'sent') LIMIT 1`).get<{ id: number; name: string | null }>(coopId, actuator);
      if (running) {
        throw fail(409, 'command_busy', `Perintah dari ${running.name ?? 'pengguna lain'} untuk alat ini masih diproses. Tunggu sebentar lalu coba lagi.`);
      }
      const inserted = await t.prepare('INSERT INTO commands (coop_id, actuator, payload, requested_by, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(coopId, actuator, JSON.stringify(payload), request.user.id, Date.now());
      await audit(t, request.user.id, 'actuator_command', 'coop', coopId, { actuator, ...payload, commandId: Number(inserted.lastInsertRowid) });
      return inserted.lastInsertRowid;
    });
    const row = await db.prepare('SELECT * FROM commands WHERE id = ?').get<CommandRow>(lastInsertRowid);
    return reply.code(202).send({ command: commandView(row!) });
  });

  /**
   * Log aktivitas kandang untuk semua anggotanya: siapa menyalakan/mematikan alat (beserta hasilnya di perangkat),
   * mencatat telur, atau mengubah jumlah ayam. Terbaru di atas.
   */
  app.get<{ Params: IdParams; Querystring: { limit?: number } }>('/coops/:id/activity', {
    schema: { params: coopParam, querystring: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } } } },
  }, async (request) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    await expireStaleCommands(db, coopId);
    const limit = request.query.limit ?? 50;
    const commands = await db.prepare(`SELECT c.id, c.actuator, c.payload, c.status, c.error, c.created_at, c.done_at, c.requested_by, u.name
      FROM commands c LEFT JOIN users u ON u.id = c.requested_by WHERE c.coop_id = ? ORDER BY c.id DESC LIMIT ?`)
      .all<CommandRow & { requested_by: string | null; name: string | null }>(coopId, limit);
    const logs = await db.prepare(`SELECT a.id, a.action, a.detail, a.created_at, a.actor_id, u.name FROM audit_log a
      LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.target_type = 'coop' AND a.target_id = ? AND a.action IN ('egg_log_saved', 'egg_log_deleted', 'update_flock')
      ORDER BY a.id DESC LIMIT ?`).all<{ id: number; action: string; detail: string; created_at: number; actor_id: string | null; name: string | null }>(coopId, limit);
    const items = [
      ...commands.map((c) => ({
        id: `cmd-${c.id}`, kind: 'command' as const, at: c.created_at, actor: { id: c.requested_by, name: c.name },
        actuator: c.actuator, payload: JSON.parse(c.payload), status: c.status, error: c.error, doneAt: iso(c.done_at),
      })),
      ...logs.map((l) => ({
        id: `log-${l.id}`, kind: l.action === 'update_flock' ? 'flock' as const : 'egg' as const, at: l.created_at,
        actor: { id: l.actor_id, name: l.name }, action: l.action, detail: JSON.parse(l.detail),
      })),
    ].sort((a, b) => b.at - a.at).slice(0, limit);
    return { items: items.map(({ at, ...rest }) => ({ ...rest, at: iso(at) })) };
  });

  app.get<{ Params: { id: number } }>('/commands/:id', {
    schema: { params: { type: 'object', properties: { id: { type: 'integer', minimum: 1 } } } },
  }, async (request) => {
    const row = await db.prepare('SELECT * FROM commands WHERE id = ?').get<CommandRow>(request.params.id);
    if (!row) throw fail(404, 'not_found', 'Perintah tidak ditemukan');
    await assertCoopAccess(request, row.coop_id);
    await expireStaleCommands(db, row.coop_id);
    return { command: commandView((await db.prepare('SELECT * FROM commands WHERE id = ?').get<CommandRow>(row.id))!) };
  });
}
