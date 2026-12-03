import { scrypt, randomBytes, timingSafeEqual, createHash, randomUUID, type ScryptOptions } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { fail, iso, type Db } from './db.js';
import type { DeviceRow, Role, UserRow } from './types.js';

const scryptAsync = (password: string, salt: Buffer, length: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, length, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_COOKIE = 'sp_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, saltHex, keyHex] = String(stored).split('$');
  if (scheme !== 'scrypt') return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length, { ...SCRYPT, N: Number(n) });
  return timingSafeEqual(actual, expected);
}

export const normalizeEmail = (email: string) => String(email).trim().toLowerCase();

export interface NewUser { name: string; email: string; phone?: string; password: string; role?: Role }
export type PublicUser = Awaited<ReturnType<typeof publicUser>>;

export async function createUser(db: Db, { name, email, phone = '', password, role = 'pengguna' }: NewUser): Promise<PublicUser> {
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  try {
    await db
      .prepare('INSERT INTO users (id, name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, name.trim(), normalizeEmail(email), phone.trim(), passwordHash, role, Date.now());
  } catch (error) {
    if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw fail(409, 'email_taken', 'Email sudah terdaftar');
    throw error;
  }
  return (await getUser(db, id))!;
}

export async function getUser(db: Db, id: string): Promise<PublicUser | null> {
  const row = await db.prepare('SELECT * FROM users WHERE id = ?').get<UserRow>(id);
  return row ? publicUser(db, row) : null;
}

export async function publicUser(db: Db, row: UserRow) {
  const coopIds = (await db.prepare('SELECT coop_id FROM coop_members WHERE user_id = ?').all<{ coop_id: string }>(row.id)).map((r) => r.coop_id);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    active: Boolean(row.active),
    coopIds,
    createdAt: iso(row.created_at),
    lastActiveAt: iso(row.last_active_at),
  };
}

export async function createSession(db: Db, reply: FastifyReply, userId: string, secure: boolean): Promise<string> {
  const token = newToken();
  const now = Date.now();
  await db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?').run(userId, now);
  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, now + SESSION_TTL_MS, now);
  reply.setCookie(SESSION_COOKIE, token, {
    path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: SESSION_TTL_MS / 1000,
  });
  return token;
}

export async function requireUser(request: FastifyRequest): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) throw fail(401, 'unauthenticated', 'Silakan login');
  const { db } = request.server;
  const row = await db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = ? AND s.expires_at > ? AND u.active = 1`).get<UserRow>(sha256(token), Date.now());
  if (!row) throw fail(401, 'unauthenticated', 'Sesi tidak valid atau sudah berakhir');
  // cukup sekali per menit; dashboard yang polling tidak perlu menulis di tiap request
  if (Date.now() - (row.last_active_at ?? 0) > 60_000) {
    await db.prepare('UPDATE users SET last_active_at = ? WHERE id = ?').run(Date.now(), row.id);
  }
  request.user = { id: row.id, role: row.role };
  request.sessionId = sha256(token);
}

export async function requireAdmin(request: FastifyRequest): Promise<void> {
  await requireUser(request);
  if (request.user.role !== 'admin') throw fail(403, 'forbidden', 'Khusus admin');
}

// 404 (bukan 403) untuk kandang orang lain, agar ID kandang tidak bocor.
export async function assertCoopAccess(request: FastifyRequest, coopId: string): Promise<void> {
  const { db } = request.server;
  const found = request.user.role === 'admin'
    ? await db.prepare('SELECT 1 AS ok FROM coops WHERE id = ?').get(coopId)
    : await db.prepare('SELECT 1 AS ok FROM coop_members WHERE coop_id = ? AND user_id = ?').get(coopId, request.user.id);
  if (!found) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
}

export async function requireDevice(request: FastifyRequest): Promise<void> {
  const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '');
  const device = match && await request.server.db.prepare('SELECT * FROM devices WHERE api_key_hash = ?').get<DeviceRow>(sha256(match[1]));
  if (!device) throw fail(401, 'unauthenticated', 'API key perangkat tidak valid');
  request.device = device;
}

// shortcut: rate limit di memori, reset saat restart & tidak dibagi antar proses; pindah ke DB/Redis saat multi-instance.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 5;

type Fails = Map<string, { count: number; until: number }>;

export function checkLoginLimit(loginFails: Fails, key: string, max = LOGIN_MAX_FAILS): void {
  const entry = loginFails.get(key);
  if (entry && entry.until > Date.now() && entry.count >= max) {
    throw fail(429, 'too_many_attempts', 'Terlalu banyak percobaan login. Coba lagi 15 menit lagi');
  }
}

export function recordLoginFail(loginFails: Fails, key: string): void {
  // buang entri kedaluwarsa agar Map tidak tumbuh tanpa batas
  if (loginFails.size >= 1000) {
    for (const [k, v] of loginFails) if (v.until <= Date.now()) loginFails.delete(k);
  }
  const entry = loginFails.get(key);
  if (!entry || entry.until <= Date.now()) loginFails.set(key, { count: 1, until: Date.now() + LOGIN_WINDOW_MS });
  else entry.count += 1;
}

export const clearLoginFails = (loginFails: Fails, key: string) => loginFails.delete(key);
