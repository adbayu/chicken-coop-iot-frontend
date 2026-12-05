import { requireUser, assertCoopAccess } from '../auth.js';
import { audit, fail, iso, tx } from '../db.js';
import type { FastifyInstance } from 'fastify';
import type { IdParams } from '../types.js';

interface EggRow {
  log_date: string; egg_count: number; flock_count: number; note: string; version: number;
  feed_kg: string | number | null; egg_kg: string | number | null; updated_at: number; updated_by_name: string | null;
}
interface FlockEventRow {
  id: number; event_date: string; kind: 'mati' | 'afkir' | 'tambah'; count: number; flock_after: number; note: string;
  created_at: number; created_by_name: string | null;
}
type DateParams = IdParams & { date: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = '^\\d{4}-\\d{2}-\\d{2}$';
const coopParam = { type: 'object', properties: { id: { type: 'string', maxLength: 64 } } };
const dateParams = { type: 'object', properties: { id: { type: 'string', maxLength: 64 }, date: { type: 'string', pattern: DATE } } };

/** Tanggal kalender yang valid (bukan 2026-02-31) dan tidak lebih dari besok (zona waktu pengguna bisa di depan server). */
function checkDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw fail(400, 'validation', 'Tanggal tidak valid');
  if (date > new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)) throw fail(400, 'validation', 'Tanggal tidak boleh di masa depan');
}

// DECIMAL dibaca mysql2 sebagai string
const num = (v: string | number | null) => (v == null ? null : Number(v));

export const eggView = (row: EggRow) => ({
  date: row.log_date, eggCount: row.egg_count, flockCount: row.flock_count, note: row.note, version: row.version,
  feedKg: num(row.feed_kg), eggKg: num(row.egg_kg), updatedAt: iso(row.updated_at), updatedBy: row.updated_by_name,
});
const view = eggView;

export const EGG_SELECT = `SELECT e.log_date, e.egg_count, e.flock_count, e.note, e.version, e.feed_kg, e.egg_kg, e.updated_at, u.name AS updated_by_name
  FROM egg_logs e LEFT JOIN users u ON u.id = e.updated_by`;
const SELECT = EGG_SELECT;

const flockEventView = (row: FlockEventRow) => ({
  id: row.id, date: row.event_date, kind: row.kind, count: row.count, flockAfter: row.flock_after, note: row.note,
  createdAt: iso(row.created_at), createdBy: row.created_by_name,
});
const kg = { type: ['number', 'null'], minimum: 0, maximum: 100_000 };

export default async function eggRoutes(app: FastifyInstance) {
  const { db } = app;
  app.addHook('preHandler', requireUser);

  app.get<{ Params: IdParams; Querystring: { from?: string; to?: string } }>('/coops/:id/eggs', {
    schema: { params: coopParam, querystring: { type: 'object', properties: { from: { type: 'string', pattern: DATE }, to: { type: 'string', pattern: DATE } } } },
  }, async (request) => {
    await assertCoopAccess(request, request.params.id);
    const to = request.query.to ?? new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
    const from = request.query.from ?? new Date(Date.parse(`${to}T00:00:00Z`) - 60 * DAY_MS).toISOString().slice(0, 10);
    if (from > to) throw fail(400, 'validation', '"from" harus sebelum "to"');
    const rows = await db.prepare(`${SELECT} WHERE e.coop_id = ? AND e.log_date BETWEEN ? AND ? ORDER BY e.log_date DESC LIMIT 400`)
      .all<EggRow>(request.params.id, from, to);
    return { from, to, logs: rows.map(view) };
  });

  /**
   * Simpan catatan satu tanggal. version = versi yang terakhir dilihat pengguna (null untuk catatan baru);
   * bila orang lain sudah menyimpan lebih dulu, 409 supaya isian mereka tidak tertimpa diam-diam.
   */
  app.put<{ Params: DateParams; Body: { eggCount: number; note?: string; feedKg?: number | null; eggKg?: number | null; version: number | null } }>('/coops/:id/eggs/:date', {
    schema: { params: dateParams, body: { type: 'object', required: ['eggCount', 'version'], additionalProperties: false, properties: {
      eggCount: { type: 'integer', minimum: 0, maximum: 1_000_000 },
      note: { type: 'string', maxLength: 200 },
      feedKg: kg, eggKg: kg,
      version: { type: ['integer', 'null'], minimum: 1 },
    } } },
  }, async (request) => {
    const { id: coopId, date } = request.params;
    await assertCoopAccess(request, coopId);
    checkDate(date);
    const { eggCount, version } = request.body;
    const note = (request.body.note ?? '').trim();
    const feedKg = request.body.feedKg ?? null;
    const eggKg = request.body.eggKg ?? null;
    const now = Date.now();
    await tx(db, async (t) => {
      // kunci baris kandang: penyimpanan untuk kandang yang sama berjalan bergiliran
      const coop = await t.prepare('SELECT flock_count FROM coops WHERE id = ? FOR UPDATE').get<{ flock_count: number }>(coopId);
      if (!coop) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
      const current = await t.prepare(`${SELECT} WHERE e.coop_id = ? AND e.log_date = ?`).get<EggRow>(coopId, date);
      if ((current?.version ?? null) !== version) {
        throw fail(409, 'conflict', current
          ? `Catatan ${date} baru saja diubah oleh ${current.updated_by_name ?? 'pengguna lain'}. Periksa data terbaru lalu simpan lagi.`
          : `Catatan ${date} sudah dihapus pengguna lain. Periksa data terbaru lalu simpan lagi.`);
      }
      if (current) {
        await t.prepare(`UPDATE egg_logs SET egg_count = ?, flock_count = ?, note = ?, feed_kg = ?, egg_kg = ?, version = version + 1, updated_by = ?, updated_at = ?
          WHERE coop_id = ? AND log_date = ?`).run(eggCount, coop.flock_count, note, feedKg, eggKg, request.user.id, now, coopId, date);
      } else {
        await t.prepare(`INSERT INTO egg_logs (coop_id, log_date, egg_count, flock_count, note, feed_kg, egg_kg, version, updated_by, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).run(coopId, date, eggCount, coop.flock_count, note, feedKg, eggKg, request.user.id, now);
      }
      await audit(t, request.user.id, 'egg_log_saved', 'coop', coopId, { date, eggCount, ...(feedKg != null && { feedKg }) });
    });
    return { log: view((await db.prepare(`${SELECT} WHERE e.coop_id = ? AND e.log_date = ?`).get<EggRow>(coopId, date))!) };
  });

  app.delete<{ Params: DateParams; Querystring: { version: number } }>('/coops/:id/eggs/:date', {
    schema: { params: dateParams, querystring: { type: 'object', required: ['version'], properties: { version: { type: 'integer', minimum: 1 } } } },
  }, async (request) => {
    const { id: coopId, date } = request.params;
    await assertCoopAccess(request, coopId);
    await tx(db, async (t) => {
      const current = await t.prepare('SELECT version FROM egg_logs WHERE coop_id = ? AND log_date = ? FOR UPDATE').get<{ version: number }>(coopId, date);
      if (!current) throw fail(404, 'not_found', 'Catatan tidak ditemukan');
      if (current.version !== request.query.version) throw fail(409, 'conflict', `Catatan ${date} baru saja diubah pengguna lain. Periksa data terbaru dulu.`);
      await t.prepare('DELETE FROM egg_logs WHERE coop_id = ? AND log_date = ?').run(coopId, date);
      await audit(t, request.user.id, 'egg_log_deleted', 'coop', coopId, { date });
    });
    return { ok: true };
  });

  /** Ubah jumlah ayam. expected = angka yang terakhir dilihat pengguna; beda berarti sudah diubah orang lain. */
  app.patch<{ Params: IdParams; Body: { flockCount: number; expected: number } }>('/coops/:id/flock', {
    schema: { params: coopParam, body: { type: 'object', required: ['flockCount', 'expected'], additionalProperties: false, properties: {
      flockCount: { type: 'integer', minimum: 0, maximum: 100_000 },
      expected: { type: 'integer', minimum: 0 },
    } } },
  }, async (request) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    const { flockCount, expected } = request.body;
    await tx(db, async (t) => {
      const coop = await t.prepare('SELECT flock_count FROM coops WHERE id = ? FOR UPDATE').get<{ flock_count: number }>(coopId);
      if (!coop) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
      if (coop.flock_count !== expected) throw fail(409, 'conflict', `Jumlah ayam baru saja diubah pengguna lain menjadi ${coop.flock_count} ekor.`);
      await t.prepare('UPDATE coops SET flock_count = ? WHERE id = ?').run(flockCount, coopId);
      await audit(t, request.user.id, 'update_flock', 'coop', coopId, { from: expected, to: flockCount });
    });
    return { flockCount };
  });

  app.get<{ Params: IdParams; Querystring: { from?: string; to?: string } }>('/coops/:id/flock-events', {
    schema: { params: coopParam, querystring: { type: 'object', properties: { from: { type: 'string', pattern: DATE }, to: { type: 'string', pattern: DATE } } } },
  }, async (request) => {
    await assertCoopAccess(request, request.params.id);
    const to = request.query.to ?? new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
    const from = request.query.from ?? new Date(Date.parse(`${to}T00:00:00Z`) - 60 * DAY_MS).toISOString().slice(0, 10);
    const rows = await db.prepare(`SELECT f.*, u.name AS created_by_name FROM flock_events f LEFT JOIN users u ON u.id = f.created_by
      WHERE f.coop_id = ? AND f.event_date BETWEEN ? AND ? ORDER BY f.event_date DESC, f.id DESC LIMIT 500`).all<FlockEventRow>(request.params.id, from, to);
    return { from, to, events: rows.map(flockEventView) };
  });

  /**
   * Catat ayam mati / afkir / tambahan; jumlah ayam kandang ikut berubah.
   * expected = jumlah ayam yang terakhir dilihat pengguna, supaya dua pencatatan bersamaan tidak saling menimpa.
   */
  app.post<{ Params: IdParams; Body: { date: string; kind: 'mati' | 'afkir' | 'tambah'; count: number; note?: string; expected: number } }>('/coops/:id/flock-events', {
    schema: { params: coopParam, body: { type: 'object', required: ['date', 'kind', 'count', 'expected'], additionalProperties: false, properties: {
      date: { type: 'string', pattern: DATE }, kind: { type: 'string', enum: ['mati', 'afkir', 'tambah'] },
      count: { type: 'integer', minimum: 1, maximum: 100_000 }, note: { type: 'string', maxLength: 200 },
      expected: { type: 'integer', minimum: 0 },
    } } },
  }, async (request, reply) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    const { date, kind, count, expected } = request.body;
    checkDate(date);
    const note = (request.body.note ?? '').trim();
    const id = await tx(db, async (t) => {
      const coop = await t.prepare('SELECT flock_count FROM coops WHERE id = ? FOR UPDATE').get<{ flock_count: number }>(coopId);
      if (!coop) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
      if (coop.flock_count !== expected) throw fail(409, 'conflict', `Jumlah ayam baru saja diubah pengguna lain menjadi ${coop.flock_count} ekor. Periksa lalu catat lagi.`);
      const after = kind === 'tambah' ? coop.flock_count + count : coop.flock_count - count;
      if (after < 0) throw fail(400, 'validation', `Jumlah melebihi populasi sekarang (${coop.flock_count} ekor).`);
      if (after > 100_000) throw fail(400, 'validation', 'Populasi maksimal 100000 ekor.');
      await t.prepare('UPDATE coops SET flock_count = ? WHERE id = ?').run(after, coopId);
      const inserted = await t.prepare(`INSERT INTO flock_events (coop_id, event_date, kind, count, flock_after, note, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(coopId, date, kind, count, after, note, request.user.id, Date.now());
      await audit(t, request.user.id, 'flock_event', 'coop', coopId, { date, kind, count, from: coop.flock_count, to: after });
      return inserted.lastInsertRowid;
    });
    const row = await db.prepare('SELECT f.*, u.name AS created_by_name FROM flock_events f LEFT JOIN users u ON u.id = f.created_by WHERE f.id = ?').get<FlockEventRow>(id);
    return reply.code(201).send({ event: flockEventView(row!) });
  });
}
