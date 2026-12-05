import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';

export interface WriteResult { lastInsertRowid: number; changes: number }

export interface Queryable {
  all<T = unknown>(sql: string, ...args: unknown[]): Promise<T[]>;
  get<T = unknown>(sql: string, ...args: unknown[]): Promise<T | undefined>;
  run(sql: string, ...args: unknown[]): Promise<WriteResult>;
  prepare(sql: string): {
    get<T = unknown>(...args: unknown[]): Promise<T | undefined>;
    all<T = unknown>(...args: unknown[]): Promise<T[]>;
    run(...args: unknown[]): Promise<WriteResult>;
  };
}

export interface Db extends Queryable {
  pool: mysql.Pool;
  close(): Promise<void>;
}

/** Pembungkus tipis: query berparameter (?), hasil array baris / satu baris / ringkasan tulis. */
function wrap(conn: mysql.Pool | mysql.PoolConnection): Queryable {
  async function all<T>(sql: string, ...args: unknown[]): Promise<T[]> {
    const [rows] = await conn.query(sql, args);
    return rows as T[];
  }
  async function get<T>(sql: string, ...args: unknown[]): Promise<T | undefined> {
    return (await all<T>(sql, ...args))[0];
  }
  async function run(sql: string, ...args: unknown[]): Promise<WriteResult> {
    const [result] = await conn.query<mysql.ResultSetHeader>(sql, args);
    return { lastInsertRowid: result.insertId, changes: result.affectedRows };
  }
  // Bentuk .prepare(sql).get/all/run dipertahankan agar kode rute tetap ringkas.
  const prepare = (sql: string) => ({
    get: <T>(...args: unknown[]) => get<T>(sql, ...args),
    all: <T>(...args: unknown[]) => all<T>(sql, ...args),
    run: (...args: unknown[]) => run(sql, ...args),
  });
  return { all, get, run, prepare };
}

/** url: mysql://user:pass@host:3306/nama_db. Tabel dibuat bila belum ada. */
export async function openDb(url: string): Promise<Db> {
  const pool = mysql.createPool({
    uri: url,
    connectionLimit: 10,
    charset: 'utf8mb4',
    timezone: 'Z',
    // MySQL 8 (caching_sha2_password) tanpa TLS butuh ini. Hanya untuk koneksi loopback lokal;
    // di server produksi pakai TLS (tambahkan opsi ssl) dan biarkan false.
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY === 'true',
  });
  const db = { ...wrap(pool), pool, close: () => pool.end() };
  const statements = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
    .split(/;\s*\n\s*\n/)
    .map((part) => part.trim().replace(/;$/, ''))
    .filter((part) => part && !part.split('\n').every((line) => line.trim().startsWith('--')));
  for (const statement of statements) await pool.query(statement);
  for (const [table, column, ddl] of COLUMNS) await ensureColumn(pool, table, column, ddl);
  return db;
}

/** Kolom yang ditambahkan setelah tabelnya sudah ada di produksi (CREATE TABLE IF NOT EXISTS tidak mengubahnya). */
const COLUMNS: [string, string, string][] = [
  ['egg_logs', 'feed_kg', 'DECIMAL(9,2) NULL'],
  ['egg_logs', 'egg_kg', 'DECIMAL(9,2) NULL'],
];

async function ensureColumn(pool: mysql.Pool, table: string, column: string, ddl: string): Promise<void> {
  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [table, column]);
  if (!rows.length) await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
}

/** Jalankan fn(t) dalam satu transaksi; t memakai koneksi yang sama dengan BEGIN. */
export async function tx<T>(db: Db, fn: (t: Queryable) => Promise<T>): Promise<T> {
  const conn = await db.pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(wrap(conn));
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/** Kosongkan semua tabel (untuk test). */
export async function truncateAll(db: Db): Promise<void> {
  const conn = await db.pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const [tables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES');
    for (const row of tables) await conn.query(`TRUNCATE TABLE \`${Object.values(row)[0]}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    conn.release();
  }
}

export async function audit(db: Queryable, actorId: string | null, action: string, targetType: string, targetId: string, detail: object = {}): Promise<void> {
  await db
    .prepare('INSERT INTO audit_log (actor_id, action, target_type, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(actorId, action, targetType, targetId, JSON.stringify(detail), Date.now());
}

export function fail(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code });
}

export const iso = (ms: number | null | undefined) => (ms == null ? null : new Date(Number(ms)).toISOString());
