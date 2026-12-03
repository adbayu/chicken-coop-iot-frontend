import { randomUUID } from 'node:crypto';
import { requireAdmin, createUser, getUser, publicUser, hashPassword, newToken, sha256 } from '../auth.js';
import { audit, fail, iso, tx } from '../db.js';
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
}

export { deviceView, ONLINE_WINDOW_MS };
