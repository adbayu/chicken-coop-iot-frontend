import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
/** Pembungkus tipis: query berparameter (?), hasil array baris / satu baris / ringkasan tulis. */
function wrap(conn) {
    async function all(sql, ...args) {
        const [rows] = await conn.query(sql, args);
        return rows;
    }
    async function get(sql, ...args) {
        return (await all(sql, ...args))[0];
    }
    async function run(sql, ...args) {
        const [result] = await conn.query(sql, args);
        return { lastInsertRowid: result.insertId, changes: result.affectedRows };
    }
    // Bentuk .prepare(sql).get/all/run dipertahankan agar kode rute tetap ringkas.
    const prepare = (sql) => ({
        get: (...args) => get(sql, ...args),
        all: (...args) => all(sql, ...args),
        run: (...args) => run(sql, ...args),
    });
    return { all, get, run, prepare };
}
/** url: mysql://user:pass@host:3306/nama_db. Tabel dibuat bila belum ada. */
export async function openDb(url) {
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
    for (const statement of statements)
        await pool.query(statement);
    for (const [table, column, ddl] of COLUMNS)
        await ensureColumn(pool, table, column, ddl);
    return db;
}
/** Kolom yang ditambahkan setelah tabelnya sudah ada di produksi (CREATE TABLE IF NOT EXISTS tidak mengubahnya). */
const COLUMNS = [
    ['egg_logs', 'feed_kg', 'DECIMAL(9,2) NULL'],
    ['egg_logs', 'egg_kg', 'DECIMAL(9,2) NULL'],
];
async function ensureColumn(pool, table, column, ddl) {
    const [rows] = await pool.query('SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?', [table, column]);
    if (!rows.length)
        await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
}
/** Jalankan fn(t) dalam satu transaksi; t memakai koneksi yang sama dengan BEGIN. */
export async function tx(db, fn) {
    const conn = await db.pool.getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(wrap(conn));
        await conn.commit();
        return result;
    }
    catch (error) {
        await conn.rollback();
        throw error;
    }
    finally {
        conn.release();
    }
}
/** Kosongkan semua tabel (untuk test). */
export async function truncateAll(db) {
    const conn = await db.pool.getConnection();
    try {
        await conn.query('SET FOREIGN_KEY_CHECKS = 0');
        const [tables] = await conn.query('SHOW TABLES');
        for (const row of tables)
            await conn.query(`TRUNCATE TABLE \`${Object.values(row)[0]}\``);
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    finally {
        conn.release();
    }
}
export async function audit(db, actorId, action, targetType, targetId, detail = {}) {
    await db
        .prepare('INSERT INTO audit_log (actor_id, action, target_type, target_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(actorId, action, targetType, targetId, JSON.stringify(detail), Date.now());
}
export function fail(statusCode, code, message) {
    return Object.assign(new Error(message), { statusCode, code });
}
export const iso = (ms) => (ms == null ? null : new Date(Number(ms)).toISOString());
