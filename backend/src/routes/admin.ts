import { randomUUID } from 'node:crypto';
import { requireAdmin, createUser, getUser, publicUser, hashPassword, newToken, sha256 } from '../auth.js';
import { audit, fail, iso, tx } from '../db.js';
import { alertView, type AlertRow } from '../automation.js';
import { EGG_SELECT, eggView } from './eggs.js';
import type { FastifyInstance } from 'fastify';
import type { NewUser } from '../auth.js';
import type { AuditRow, CoopRow, DeviceRow, IdParams, Role, UserRow } from '../types.js';

interface CoopBody { name?: string; location?: string; flockCount?: number; status?: string }
interface UserPatch { name?: string; phone?: string; role?: Role; active?: boolean; password?: string }

const name = { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' };
const role = { type: 'string', enum: ['admin', 'pengguna'] };
const idParam = { type: 'object', properties: { id: { type: 'string', maxLength: 64 } } };
const coopFields = {
  name,
  location: { type: 'string', maxLength: 120 },
  flockCount: { type: 'integer', minimum: 0, maximum: 100000 },
  status: { type: 'string', enum: ['aktif', 'nonaktif'] },
};

const ONLINE_WINDOW_MS = 60_000;

/** Kelompok aksi audit_log untuk filter log admin. Perintah alat diambil dari tabel commands (kategori 'alat'). */
const CATEGORIES = {
  telur: ['egg_log_saved', 'egg_log_deleted'],
  populasi: ['update_flock', 'flock_event'],
  pengguna: ['create_user', 'update_user', 'set_coop_members', 'set_user_coops', 'register', 'change_password'],
  kandang: ['create_coop', 'update_coop', 'update_rules'],
  perangkat: ['create_device', 'update_device', 'rotate_device_key', 'delete_device'],
};
const categoryOf = (action: string) => (Object.entries(CATEGORIES).find(([, list]) => list.includes(action))?.[0] ?? 'lainnya');
interface LogItem {
  id: string; at: number; category: string; action: string; actor: { id: string | null; name: string | null };
  coop: { id: string; name: string | null } | null; target: string | null; detail: Record<string, unknown>;
}

function coopView(row: CoopRow) {
  return {
    id: row.id, name: row.name, location: row.location, flockCount: row.flock_count, status: row.status,
    createdAt: iso(row.created_at),
  };
}

function deviceView(row: DeviceRow) {
  return {
    id: row.id, coopId: row.coop_id, name: row.name, type: row.type, firmware: row.firmware, rssi: row.rssi,
    hasApiKey: Boolean(row.api_key_hash),
    status: row.last_seen_at && Date.now() - row.last_seen_at < ONLINE_WINDOW_MS ? 'online' : 'offline',
    lastSeenAt: iso(row.last_seen_at), createdAt: iso(row.created_at),
  };
}

export default async function adminRoutes(app: FastifyInstance) {
  const { db } = app;
  app.addHook('preHandler', requireAdmin);

  /* ---------- pengguna ---------- */

  app.get('/admin/users', async () => ({
    users: await Promise.all((await db.prepare('SELECT * FROM users ORDER BY created_at').all<UserRow>()).map((row) => publicUser(db, row))),
  }));

  app.post<{ Body: NewUser }>('/admin/users', {
    schema: { body: { type: 'object', required: ['name', 'email', 'password', 'role'], additionalProperties: false, properties: {
      name, email: { type: 'string', format: 'email', maxLength: 254 }, phone: { type: 'string', maxLength: 30 },
      password: { type: 'string', minLength: 8, maxLength: 200 }, role,
    } } },
  }, async (request, reply) => {
    const user = await createUser(db, request.body);
    await audit(db, request.user.id, 'create_user', 'user', user.id, { role: user.role });
    return reply.code(201).send({ user });
  });

  app.patch<{ Params: IdParams; Body: UserPatch }>('/admin/users/:id', {
    schema: { params: idParam, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      name, phone: { type: 'string', maxLength: 30 }, role, active: { type: 'boolean' },
      password: { type: 'string', minLength: 8, maxLength: 200 },
    } } },
  }, async (request) => {
    const { id } = request.params;
    const current = await getUser(db, id);
    if (!current) throw fail(404, 'not_found', 'Pengguna tidak ditemukan');
    const body = request.body;
    // Cegah admin mengunci dirinya sendiri keluar.
    if (id === request.user.id && (body.role === 'pengguna' || body.active === false)) {
      throw fail(400, 'self_lockout', 'Tidak bisa menurunkan role atau menonaktifkan akun sendiri');
    }
    const passwordHash = body.password ? await hashPassword(body.password) : null;
    await tx(db, async (t) => {
      await t.prepare('UPDATE users SET name = ?, phone = ?, role = ?, active = ? WHERE id = ?').run(
        (body.name ?? current.name).trim(), (body.phone ?? current.phone).trim(), body.role ?? current.role,
        Number(body.active ?? current.active), id,
      );
      if (passwordHash) await t.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
      // Nonaktif, ganti role, atau reset sandi: sesi lama dicabut seketika.
      if (body.active === false || body.role || passwordHash) await t.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      const { password: _omit, ...detail } = body;
      await audit(t, request.user.id, 'update_user', 'user', id, { ...detail, passwordReset: Boolean(passwordHash) });
    });
    return { user: await getUser(db, id) };
  });

  /* ---------- kandang ---------- */

  app.get('/admin/coops', async () => ({
    coops: (await db.prepare('SELECT * FROM coops ORDER BY created_at').all<CoopRow>()).map(coopView),
  }));

  app.post<{ Body: CoopBody & { name: string } }>('/admin/coops', {
    schema: { body: { type: 'object', required: ['name'], additionalProperties: false, properties: coopFields } },
  }, async (request, reply) => {
    const b = request.body;
    const id = randomUUID();
    await db.prepare(`INSERT INTO coops (id, name, location, flock_count, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, b.name.trim(), b.location ?? '', b.flockCount ?? 0, b.status ?? 'aktif', Date.now());
    await audit(db, request.user.id, 'create_coop', 'coop', id, { name: b.name });
    return reply.code(201).send({ coop: coopView((await db.prepare('SELECT * FROM coops WHERE id = ?').get<CoopRow>(id))!) });
  });

  app.patch<{ Params: IdParams; Body: CoopBody }>('/admin/coops/:id', {
    schema: { params: idParam, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: coopFields } },
  }, async (request) => {
    const row = await db.prepare('SELECT * FROM coops WHERE id = ?').get<CoopRow>(request.params.id);
    if (!row) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
    const b = request.body;
    const next = {
      name: b.name?.trim() ?? row.name, location: b.location ?? row.location, flock: b.flockCount ?? row.flock_count,
      status: b.status ?? row.status,
    };
    await db.prepare('UPDATE coops SET name = ?, location = ?, flock_count = ?, status = ? WHERE id = ?')
      .run(next.name, next.location, next.flock, next.status, row.id);
    await audit(db, request.user.id, 'update_coop', 'coop', row.id, b);
    return { coop: coopView((await db.prepare('SELECT * FROM coops WHERE id = ?').get<CoopRow>(row.id))!) };
  });

  app.put<{ Params: IdParams; Body: { userIds: string[] } }>('/admin/coops/:id/members', {
    schema: { params: idParam, body: { type: 'object', required: ['userIds'], additionalProperties: false, properties: {
      userIds: { type: 'array', maxItems: 500, uniqueItems: true, items: { type: 'string', maxLength: 64 } },
    } } },
  }, async (request) => {
    const coopId = request.params.id;
    if (!await db.prepare('SELECT 1 AS ok FROM coops WHERE id = ?').get(coopId)) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
    const { userIds } = request.body;
    const unknown: string[] = [];
    for (const id of userIds) {
      if (!await db.prepare('SELECT 1 AS ok FROM users WHERE id = ?').get(id)) unknown.push(id);
    }
    if (unknown.length) throw fail(400, 'unknown_user', `Pengguna tidak dikenal: ${unknown.join(', ')}`);
    await tx(db, async (t) => {
      await t.prepare('DELETE FROM coop_members WHERE coop_id = ?').run(coopId);
      for (const userId of userIds) await t.prepare('INSERT INTO coop_members (coop_id, user_id) VALUES (?, ?)').run(coopId, userId);
      await audit(t, request.user.id, 'set_coop_members', 'coop', coopId, { userIds });
    });
    return { coopId, userIds };
  });

  /* ---------- perangkat ---------- */

  app.get('/admin/devices', async () => ({
    devices: (await db.prepare('SELECT * FROM devices ORDER BY created_at').all<DeviceRow>()).map(deviceView),
  }));

  app.post<{ Body: { coopId: string; name: string; type?: string } }>('/admin/devices', {
    schema: { body: { type: 'object', required: ['coopId', 'name'], additionalProperties: false, properties: {
      coopId: { type: 'string', maxLength: 64 }, name, type: { type: 'string', enum: ['esp', 'sensor', 'actuator', 'camera'] },
    } } },
  }, async (request, reply) => {
    const { coopId, name: deviceName, type = 'esp' } = request.body;
    if (!await db.prepare('SELECT 1 AS ok FROM coops WHERE id = ?').get(coopId)) throw fail(400, 'unknown_coop', 'Kandang tidak ditemukan');
    const id = randomUUID();
    const apiKey = type === 'esp' ? newToken() : null;
    await db.prepare('INSERT INTO devices (id, coop_id, name, type, api_key_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, coopId, deviceName.trim(), type, apiKey && sha256(apiKey), Date.now());
    await audit(db, request.user.id, 'create_device', 'device', id, { coopId, type });
    // apiKey hanya ditampilkan sekali; server hanya menyimpan hash-nya.
    return reply.code(201).send({ device: deviceView((await db.prepare('SELECT * FROM devices WHERE id = ?').get<DeviceRow>(id))!), apiKey });
  });

  app.patch<{ Params: IdParams; Body: { name?: string; coopId?: string; revokeKey?: boolean } }>('/admin/devices/:id', {
    schema: { params: idParam, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
      name, coopId: { type: 'string', maxLength: 64 }, revokeKey: { type: 'boolean' },
    } } },
  }, async (request) => {
    const row = await db.prepare('SELECT * FROM devices WHERE id = ?').get<DeviceRow>(request.params.id);
    if (!row) throw fail(404, 'not_found', 'Perangkat tidak ditemukan');
    const b = request.body;
    if (b.coopId && !await db.prepare('SELECT 1 AS ok FROM coops WHERE id = ?').get(b.coopId)) throw fail(400, 'unknown_coop', 'Kandang tidak ditemukan');
    await db.prepare('UPDATE devices SET name = ?, coop_id = ?, api_key_hash = ? WHERE id = ?').run(
      b.name?.trim() ?? row.name, b.coopId ?? row.coop_id, b.revokeKey ? null : row.api_key_hash, row.id,
    );
    await audit(db, request.user.id, 'update_device', 'device', row.id, b);
    return { device: deviceView((await db.prepare('SELECT * FROM devices WHERE id = ?').get<DeviceRow>(row.id))!) };
  });

  app.post<{ Params: IdParams }>('/admin/devices/:id/rotate-key', { schema: { params: idParam } }, async (request) => {
    const row = await db.prepare('SELECT * FROM devices WHERE id = ?').get<DeviceRow>(request.params.id);
    if (!row) throw fail(404, 'not_found', 'Perangkat tidak ditemukan');
    const apiKey = newToken();
    await db.prepare('UPDATE devices SET api_key_hash = ? WHERE id = ?').run(sha256(apiKey), row.id);
    await audit(db, request.user.id, 'rotate_device_key', 'device', row.id);
    return { apiKey };
  });

  /* ---------- audit ---------- */

  app.get<{ Querystring: { before?: number; limit?: number } }>('/admin/audit-log', {
    schema: { querystring: { type: 'object', properties: { before: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 200 } } } },
  }, async (request) => {
    const { before = Number.MAX_SAFE_INTEGER, limit = 50 } = request.query;
    const rows = await db.prepare(`SELECT a.*, u.name AS actor_name FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.id < ? ORDER BY a.id DESC LIMIT ?`).all<AuditRow>(before, limit);
    return {
      entries: rows.map((r) => ({
        id: r.id, actorId: r.actor_id, actorName: r.actor_name ?? 'Sistem', action: r.action,
        targetType: r.target_type, targetId: r.target_id, detail: JSON.parse(r.detail), createdAt: iso(r.created_at),
      })),
    };
  });

  /* ---------- pengguna: kandang yang boleh diakses ---------- */

  app.put<{ Params: IdParams; Body: { coopIds: string[] } }>('/admin/users/:id/coops', {
    schema: { params: idParam, body: { type: 'object', required: ['coopIds'], additionalProperties: false, properties: {
      coopIds: { type: 'array', maxItems: 500, uniqueItems: true, items: { type: 'string', maxLength: 64 } },
    } } },
  }, async (request) => {
    const userId = request.params.id;
    if (!await getUser(db, userId)) throw fail(404, 'not_found', 'Pengguna tidak ditemukan');
    const { coopIds } = request.body;
    for (const coopId of coopIds) {
      if (!await db.prepare('SELECT 1 AS ok FROM coops WHERE id = ?').get(coopId)) throw fail(400, 'unknown_coop', 'Kandang tidak ditemukan');
    }
    await tx(db, async (t) => {
      await t.prepare('DELETE FROM coop_members WHERE user_id = ?').run(userId);
      for (const coopId of coopIds) await t.prepare('INSERT INTO coop_members (coop_id, user_id) VALUES (?, ?)').run(coopId, userId);
      await audit(t, request.user.id, 'set_user_coops', 'user', userId, { coopIds });
    });
    return { user: await getUser(db, userId) };
  });

  /* ---------- perangkat: hapus ---------- */

  app.delete<{ Params: IdParams }>('/admin/devices/:id', { schema: { params: idParam } }, async (request) => {
    const row = await db.prepare('SELECT * FROM devices WHERE id = ?').get<DeviceRow>(request.params.id);
    if (!row) throw fail(404, 'not_found', 'Perangkat tidak ditemukan');
    await tx(db, async (t) => {
      // pembacaan sensor dari perangkat ini ikut terhapus (FK telemetry -> devices)
      const removed = await t.prepare('DELETE FROM telemetry WHERE device_id = ?').run(row.id);
      await t.prepare('DELETE FROM devices WHERE id = ?').run(row.id);
      await audit(t, request.user.id, 'delete_device', 'device', row.id, { name: row.name, coopId: row.coop_id, telemetryRows: removed.changes });
    });
    return { ok: true };
  });

  /* ---------- produksi: telur & populasi semua kandang ---------- */

  const DATE = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
  app.get<{ Querystring: { from: string; to: string; coopId?: string } }>('/admin/eggs', {
    schema: { querystring: { type: 'object', required: ['from', 'to'], properties: { from: DATE, to: DATE, coopId: { type: 'string', maxLength: 64 } } } },
  }, async (request) => {
    const { from, to, coopId } = request.query;
    if (from > to) throw fail(400, 'validation', '"from" harus sebelum "to"');
    const rows = await db.prepare(`${EGG_SELECT.replace('SELECT ', 'SELECT e.coop_id, ')} WHERE e.log_date BETWEEN ? AND ? ${coopId ? 'AND e.coop_id = ?' : ''}
      ORDER BY e.log_date DESC, e.coop_id LIMIT 5000`).all<Parameters<typeof eggView>[0] & { coop_id: string }>(from, to, ...(coopId ? [coopId] : []));
    const events = await db.prepare(`SELECT f.coop_id, f.id, f.event_date, f.kind, f.count, f.flock_after, f.note, f.created_at, u.name AS created_by_name
      FROM flock_events f LEFT JOIN users u ON u.id = f.created_by WHERE f.event_date BETWEEN ? AND ? ${coopId ? 'AND f.coop_id = ?' : ''}
      ORDER BY f.event_date DESC, f.id DESC LIMIT 5000`)
      .all<{ coop_id: string; id: number; event_date: string; kind: string; count: number; flock_after: number; note: string; created_at: number; created_by_name: string | null }>(from, to, ...(coopId ? [coopId] : []));
    return {
      from, to,
      logs: rows.map((r) => ({ coopId: r.coop_id, ...eggView(r) })),
      flockEvents: events.map((e) => ({
        coopId: e.coop_id, id: e.id, date: e.event_date, kind: e.kind, count: e.count, flockAfter: e.flock_after, note: e.note,
        createdAt: iso(e.created_at), createdBy: e.created_by_name,
      })),
    };
  });

  /* ---------- peringatan semua kandang ---------- */

  app.get<{ Querystring: { status?: 'open' | 'all'; coopId?: string; limit?: number } }>('/admin/alerts', {
    schema: { querystring: { type: 'object', properties: {
      status: { type: 'string', enum: ['open', 'all'] }, coopId: { type: 'string', maxLength: 64 }, limit: { type: 'integer', minimum: 1, maximum: 500 },
    } } },
  }, async (request) => {
    const { status = 'all', coopId, limit = 100 } = request.query;
    const where = [status === 'open' ? 'a.resolved_at IS NULL' : '1 = 1', coopId ? 'a.coop_id = ?' : '1 = 1'].join(' AND ');
    const rows = await db.prepare(`SELECT a.*, c.name AS coop_name FROM alerts a JOIN coops c ON c.id = a.coop_id WHERE ${where}
      ORDER BY a.resolved_at IS NULL DESC, a.id DESC LIMIT ?`).all<AlertRow>(...(coopId ? [coopId] : []), limit);
    return { alerts: rows.map(alertView) };
  });

  /* ---------- log perangkat (dikirim ESP32), terbaru dulu ---------- */

  app.get<{ Querystring: { deviceId?: string; before?: number; limit?: number } }>('/admin/device-logs', {
    schema: { querystring: { type: 'object', properties: {
      deviceId: { type: 'string', maxLength: 64 }, before: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 100 },
    } } },
  }, async (request) => {
    const { deviceId, before, limit = 30 } = request.query;
    const where = ['1 = 1'];
    const args: unknown[] = [];
    if (deviceId) { where.push('l.device_id = ?'); args.push(deviceId); }
    if (before) { where.push('l.id < ?'); args.push(before); }
    const rows = await db.prepare(`SELECT l.*, d.name AS device_name, d.coop_id FROM device_logs l JOIN devices d ON d.id = l.device_id
      WHERE ${where.join(' AND ')} ORDER BY l.id DESC LIMIT ?`).all<{
        id: number; device_id: string; device_name: string; coop_id: string; received_at: number; kind: string; firmware: string | null;
        reset_reason: string | null; uptime_s: number | null; previous_log: string | null; log: string;
      }>(...args, limit + 1);
    const more = rows.length > limit;
    const items = rows.slice(0, limit).map((r) => ({
      id: r.id, deviceId: r.device_id, deviceName: r.device_name, coopId: r.coop_id, receivedAt: iso(r.received_at), kind: r.kind,
      firmware: r.firmware, resetReason: r.reset_reason, uptimeS: r.uptime_s, previousLog: r.previous_log, log: r.log,
    }));
    return { items, nextBefore: more ? items[items.length - 1].id : null };
  });

  /* ---------- log gabungan (perubahan data + perintah alat) dengan filter ---------- */

  app.get<{ Querystring: { from?: number; to?: number; coopId?: string; actorId?: string; category?: string; before?: number; limit?: number } }>('/admin/logs', {
    schema: { querystring: { type: 'object', properties: {
      from: { type: 'integer', minimum: 0 }, to: { type: 'integer', minimum: 0 },
      coopId: { type: 'string', maxLength: 64 }, actorId: { type: 'string', maxLength: 64 },
      category: { type: 'string', enum: [...Object.keys(CATEGORIES), 'alat'] },
      before: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 1000 },
    } } },
  }, async (request) => {
    const q = request.query;
    const limit = q.limit ?? 100;
    const from = q.from ?? 0;
    // before = kursor halaman berikutnya (epoch ms item terakhir); to = batas atas filter tanggal
    const to = Math.min(q.to ?? Number.MAX_SAFE_INTEGER, (q.before ?? Number.MAX_SAFE_INTEGER) - 1);
    const items: LogItem[] = [];

    if (!q.category || q.category === 'alat') {
      const where = ['c.created_at BETWEEN ? AND ?'];
      const args: unknown[] = [from, to];
      if (q.coopId) { where.push('c.coop_id = ?'); args.push(q.coopId); }
      if (q.actorId) { where.push(q.actorId === 'system' ? 'c.requested_by IS NULL' : 'c.requested_by = ?'); if (q.actorId !== 'system') args.push(q.actorId); }
      const rows = await db.prepare(`SELECT c.id, c.coop_id, c.actuator, c.payload, c.status, c.error, c.created_at, c.requested_by, u.name AS actor_name, k.name AS coop_name
        FROM commands c LEFT JOIN users u ON u.id = c.requested_by LEFT JOIN coops k ON k.id = c.coop_id
        WHERE ${where.join(' AND ')} ORDER BY c.created_at DESC, c.id DESC LIMIT ?`)
        .all<{ id: number; coop_id: string; actuator: string; payload: string; status: string; error: string | null; created_at: number; requested_by: string | null; actor_name: string | null; coop_name: string | null }>(...args, limit);
      for (const c of rows) {
        items.push({
          id: `cmd-${c.id}`, at: c.created_at, category: 'alat', action: 'actuator_command',
          actor: { id: c.requested_by, name: c.requested_by ? c.actor_name : null }, coop: { id: c.coop_id, name: c.coop_name },
          target: null, detail: { actuator: c.actuator, ...JSON.parse(c.payload), status: c.status, error: c.error },
        });
      }
    }

    if (q.category !== 'alat') {
      const actions = q.category ? CATEGORIES[q.category as keyof typeof CATEGORIES] : Object.values(CATEGORIES).flat();
      const where = ['a.created_at BETWEEN ? AND ?', 'a.action IN (?)'];
      const args: unknown[] = [from, to, actions];
      if (q.coopId) { where.push(`(CASE a.target_type WHEN 'coop' THEN a.target_id WHEN 'device' THEN d.coop_id END) = ?`); args.push(q.coopId); }
      if (q.actorId) { where.push(q.actorId === 'system' ? 'a.actor_id IS NULL' : 'a.actor_id = ?'); if (q.actorId !== 'system') args.push(q.actorId); }
      const rows = await db.prepare(`SELECT a.*, u.name AS actor_name, k.name AS coop_name, k.id AS coop_ref, tu.name AS target_user, d.name AS device_name
        FROM audit_log a
        LEFT JOIN users u ON u.id = a.actor_id
        LEFT JOIN devices d ON a.target_type = 'device' AND d.id = a.target_id
        LEFT JOIN users tu ON a.target_type = 'user' AND tu.id = a.target_id
        LEFT JOIN coops k ON k.id = (CASE a.target_type WHEN 'coop' THEN a.target_id WHEN 'device' THEN d.coop_id END)
        WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC, a.id DESC LIMIT ?`)
        .all<AuditRow & { coop_name: string | null; coop_ref: string | null; target_user: string | null; device_name: string | null }>(...args, limit);
      for (const r of rows) {
        const detail = JSON.parse(r.detail) as Record<string, unknown>;
        items.push({
          id: `log-${r.id}`, at: r.created_at, category: categoryOf(r.action), action: r.action,
          actor: { id: r.actor_id, name: r.actor_id ? r.actor_name : null },
          coop: r.coop_ref ? { id: r.coop_ref, name: r.coop_name } : null,
          target: r.target_type === 'user' ? (r.target_user ?? null) : r.target_type === 'device' ? (r.device_name ?? (detail.name as string | undefined) ?? null) : null,
          detail,
        });
      }
    }

    items.sort((a, b) => b.at - a.at);
    const page = items.slice(0, limit);
    return {
      items: page.map(({ at, ...rest }) => ({ ...rest, at: iso(at) })),
      nextBefore: page.length === limit ? page[page.length - 1].at : null,
    };
  });
}

export { deviceView, ONLINE_WINDOW_MS };
