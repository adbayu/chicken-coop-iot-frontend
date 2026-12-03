import {
  SESSION_COOKIE, createUser, createSession, getUser, hashPassword, verifyPassword, normalizeEmail,
  requireUser, checkLoginLimit, recordLoginFail, clearLoginFails,
} from '../auth.js';
import type { FastifyInstance } from 'fastify';
import type { UserRow } from '../types.js';
import { audit, fail } from '../db.js';

const email = { type: 'string', format: 'email', maxLength: 254 };
const password = { type: 'string', minLength: 8, maxLength: 200 };
const name = { type: 'string', minLength: 1, maxLength: 80, pattern: '\\S' };
const phone = { type: 'string', maxLength: 30 };

export default async function authRoutes(app: FastifyInstance) {
  const { db } = app;
  // hash pembanding bila email tidak ada, agar lama respons sama
  const dummyHash = await hashPassword('pembanding-waktu');

  app.post<{ Body: { name: string; email: string; phone?: string; password: string } }>('/auth/register', {
    schema: { body: { type: 'object', required: ['name', 'email', 'password'], additionalProperties: false, properties: { name, email, phone, password } } },
  }, async (request, reply) => {
    // Batas pendaftaran per IP: tiap akun memakan hashing scrypt dan baris database.
    const key = `register|${request.ip}`;
    checkLoginLimit(app.loginFails, key, 10);
    recordLoginFail(app.loginFails, key);
    // Pendaftaran mandiri selalu 'pengguna' tanpa kandang; admin yang menautkan kandang.
    const user = await createUser(db, { ...request.body, role: 'pengguna' });
    await createSession(db, reply, user.id, app.secureCookies);
    await audit(db, user.id, 'register', 'user', user.id);
    return reply.code(201).send({ user });
  });

  app.post<{ Body: { email: string; password: string } }>('/auth/login', {
    schema: { body: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', maxLength: 254 }, password: { type: 'string', maxLength: 200 } } } },
  }, async (request, reply) => {
    const key = `${normalizeEmail(request.body.email)}|${request.ip}`;
    checkLoginLimit(app.loginFails, key);
    const row = await db.prepare('SELECT * FROM users WHERE email = ?').get<UserRow>(normalizeEmail(request.body.email));
    const matches = await verifyPassword(request.body.password, row?.password_hash ?? dummyHash);
    const ok = Boolean(row) && matches;
    if (!row || !ok) {
      recordLoginFail(app.loginFails, key);
      throw fail(401, 'invalid_credentials', 'Email atau kata sandi salah');
    }
    if (!row.active) throw fail(403, 'account_disabled', 'Akun dinonaktifkan admin');
    clearLoginFails(app.loginFails, key);
    await createSession(db, reply, row.id, app.secureCookies);
    return { user: await getUser(db, row.id) };
  });

  app.post('/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) {
      await requireUser(request).catch(() => {});
      if (request.sessionId) await db.prepare('DELETE FROM sessions WHERE id = ?').run(request.sessionId);
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/auth/me', { preHandler: requireUser }, async (request) => {
    const user = (await getUser(db, request.user.id))!;
    const coops = await db.prepare(user.role === 'admin'
      ? 'SELECT id, name, location, flock_count AS flockCount FROM coops ORDER BY name'
      : 'SELECT c.id, c.name, c.location, c.flock_count AS flockCount FROM coops c JOIN coop_members m ON m.coop_id = c.id WHERE m.user_id = ? ORDER BY c.name')
      .all(...(user.role === 'admin' ? [] : [user.id]));
    return { user, coops };
  });

  app.patch<{ Body: { name?: string; phone?: string } }>('/auth/me', {
    preHandler: requireUser,
    schema: { body: { type: 'object', additionalProperties: false, minProperties: 1, properties: { name, phone } } },
  }, async (request) => {
    const current = (await getUser(db, request.user.id))!;
    const { name: newName = current.name, phone: newPhone = current.phone } = request.body;
    await db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(newName.trim(), newPhone.trim(), request.user.id);
    return { user: await getUser(db, request.user.id) };
  });

  app.post<{ Body: { currentPassword: string; newPassword: string } }>('/auth/me/password', {
    preHandler: requireUser,
    schema: { body: { type: 'object', required: ['currentPassword', 'newPassword'], properties: { currentPassword: { type: 'string', maxLength: 200 }, newPassword: password } } },
  }, async (request) => {
    const row = await db.prepare('SELECT password_hash FROM users WHERE id = ?').get<{ password_hash: string }>(request.user.id);
    if (!row || !await verifyPassword(request.body.currentPassword, row.password_hash)) {
      throw fail(401, 'invalid_credentials', 'Kata sandi lama salah');
    }
    await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(request.body.newPassword), request.user.id);
    // Cabut sesi lain; sesi yang sedang dipakai tetap hidup.
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(request.user.id, request.sessionId);
    await audit(db, request.user.id, 'change_password', 'user', request.user.id);
    return { ok: true };
  });
}
