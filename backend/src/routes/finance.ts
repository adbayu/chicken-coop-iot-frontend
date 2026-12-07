import { requireUser, assertCoopAccess } from '../auth.js';
import { audit, fail, iso, tx } from '../db.js';
import type { FastifyInstance } from 'fastify';
import type { IdParams } from '../types.js';

interface FinanceRow {
  id: number; entry_date: string; kind: 'biaya' | 'jual'; category: string; qty: number | null; amount: string | number;
  note: string; created_at: number; created_by_name: string | null;
}
type EntryParams = IdParams & { entryId: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = '^\\d{4}-\\d{2}-\\d{2}$';
const coopParam = { type: 'object', properties: { id: { type: 'string', maxLength: 64 } } };
const entryParams = { type: 'object', properties: { id: { type: 'string', maxLength: 64 }, entryId: { type: 'string', pattern: '^\\d{1,15}$' } } };

const CATEGORIES = {
  biaya: ['bibit', 'pakan', 'obat', 'listrik', 'tenaga', 'lain'],
  jual: ['ayam'],
} as const;

/** Tanggal kalender yang valid (bukan 2026-02-31) dan tidak lebih dari besok (zona waktu pengguna bisa di depan server). */
function checkDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw fail(400, 'validation', 'Tanggal tidak valid');
  if (date > new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)) throw fail(400, 'validation', 'Tanggal tidak boleh di masa depan');
}

// BIGINT dibaca mysql2 sebagai string
const view = (row: FinanceRow) => ({
  id: row.id, date: row.entry_date, kind: row.kind, category: row.category, qty: row.qty, amount: Number(row.amount), note: row.note,
  createdAt: iso(row.created_at), createdBy: row.created_by_name,
});

export default async function financeRoutes(app: FastifyInstance) {
  const { db } = app;
  app.addHook('preHandler', requireUser);

  const SELECT = `SELECT f.id, f.entry_date, f.kind, f.category, f.qty, f.amount, f.note, f.created_at, u.name AS created_by_name
    FROM finance_entries f LEFT JOIN users u ON u.id = f.created_by`;

  app.get<{ Params: IdParams; Querystring: { from?: string; to?: string } }>('/coops/:id/finance', {
    schema: { params: coopParam, querystring: { type: 'object', properties: { from: { type: 'string', pattern: DATE }, to: { type: 'string', pattern: DATE } } } },
  }, async (request) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    const to = request.query.to ?? new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
    const from = request.query.from ?? new Date(Date.parse(`${to}T00:00:00Z`) - 60 * DAY_MS).toISOString().slice(0, 10);
    if (from > to) throw fail(400, 'validation', '"from" harus sebelum "to"');
    const rows = await db.prepare(`${SELECT} WHERE f.coop_id = ? AND f.entry_date BETWEEN ? AND ? ORDER BY f.entry_date DESC, f.id DESC LIMIT 500`)
      .all<FinanceRow>(coopId, from, to);
    // total seumur kandang, bukan hanya rentang yang ditampilkan
    const sums = await db.prepare(`SELECT
        COALESCE(SUM(CASE WHEN kind = 'biaya' THEN amount ELSE 0 END), 0) AS biaya,
        COALESCE(SUM(CASE WHEN kind = 'jual' THEN amount ELSE 0 END), 0) AS jual,
        COALESCE(SUM(CASE WHEN kind = 'jual' THEN qty ELSE 0 END), 0) AS ekor_jual,
        COALESCE(SUM(CASE WHEN kind = 'biaya' AND category = 'bibit' THEN amount ELSE 0 END), 0) AS bibit
      FROM finance_entries WHERE coop_id = ?`).get<{ biaya: string | number; jual: string | number; ekor_jual: string | number; bibit: string | number }>(coopId);
    return {
      from, to, entries: rows.map(view),
      totals: { biaya: Number(sums?.biaya ?? 0), jual: Number(sums?.jual ?? 0), ekorJual: Number(sums?.ekor_jual ?? 0),
        // biaya bibit seumur kandang; 0 = HPP belum memuat harga bibit
        bibit: Number(sums?.bibit ?? 0) },
    };
  });

  /**
   * Catat biaya atau penjualan ayam. Penjualan dengan reduceFlock ikut mengurangi populasi (dicatat sebagai afkir 'Dijual');
   * expected = jumlah ayam yang terakhir dilihat pengguna, supaya dua pencatatan bersamaan tidak saling menimpa.
   */
  app.post<{ Params: IdParams; Body: {
    date: string; kind: 'biaya' | 'jual'; category: string; qty?: number; amount: number; note?: string; reduceFlock?: boolean; expected?: number;
  } }>('/coops/:id/finance', {
    schema: { params: coopParam, body: { type: 'object', required: ['date', 'kind', 'category', 'amount'], additionalProperties: false, properties: {
      date: { type: 'string', pattern: DATE }, kind: { type: 'string', enum: ['biaya', 'jual'] },
      category: { type: 'string', maxLength: 16 },
      qty: { type: 'integer', minimum: 1, maximum: 100_000 },
      amount: { type: 'integer', minimum: 1, maximum: 10_000_000_000 },
      note: { type: 'string', maxLength: 200 },
      reduceFlock: { type: 'boolean' },
      expected: { type: 'integer', minimum: 0 },
    } } },
  }, async (request, reply) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    const { date, kind, category, amount } = request.body;
    checkDate(date);
    if (!(CATEGORIES[kind] as readonly string[]).includes(category)) throw fail(400, 'validation', 'Kategori tidak sesuai dengan jenis catatan');
    const qty = request.body.qty ?? null;
    if (kind === 'jual' && qty == null) throw fail(400, 'validation', 'Jumlah ayam yang dijual wajib diisi');
    const reduceFlock = kind === 'jual' && request.body.reduceFlock === true;
    const expected = request.body.expected;
    if (reduceFlock && expected == null) throw fail(400, 'validation', 'Jumlah ayam terakhir yang Anda lihat wajib disertakan');
    const note = (request.body.note ?? '').trim();
    const now = Date.now();
    const { id, flockCount } = await tx(db, async (t) => {
      const coop = await t.prepare('SELECT flock_count FROM coops WHERE id = ? FOR UPDATE').get<{ flock_count: number }>(coopId);
      if (!coop) throw fail(404, 'not_found', 'Kandang tidak ditemukan');
      let flockNow = coop.flock_count;
      if (reduceFlock) {
        if (coop.flock_count !== expected) throw fail(409, 'conflict', `Jumlah ayam baru saja diubah pengguna lain menjadi ${coop.flock_count} ekor. Periksa lalu catat lagi.`);
        if (qty! > coop.flock_count) throw fail(400, 'validation', `Jumlah melebihi populasi sekarang (${coop.flock_count} ekor).`);
        flockNow = coop.flock_count - qty!;
        await t.prepare('UPDATE coops SET flock_count = ? WHERE id = ?').run(flockNow, coopId);
        const eventNote = (note ? `Dijual · ${note}` : 'Dijual').slice(0, 200);
        await t.prepare(`INSERT INTO flock_events (coop_id, event_date, kind, count, flock_after, note, created_by, created_at)
          VALUES (?, ?, 'afkir', ?, ?, ?, ?, ?)`).run(coopId, date, qty, flockNow, eventNote, request.user.id, now);
        await audit(t, request.user.id, 'flock_event', 'coop', coopId, { date, kind: 'afkir', count: qty, from: coop.flock_count, to: flockNow });
      }
      const inserted = await t.prepare(`INSERT INTO finance_entries (coop_id, entry_date, kind, category, qty, amount, note, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(coopId, date, kind, category, qty, amount, note, request.user.id, now);
      await audit(t, request.user.id, 'finance_saved', 'coop', coopId, { date, kind, category, amount });
      return { id: inserted.lastInsertRowid, flockCount: flockNow };
    });
    const row = await db.prepare(`${SELECT} WHERE f.id = ?`).get<FinanceRow>(id);
    return reply.code(201).send({ entry: view(row!), flockCount });
  });

  /** Menghapus catatan penjualan TIDAK mengembalikan jumlah ayam; koreksi populasi dilakukan lewat pencatatan ayam (tambah). */
  app.delete<{ Params: EntryParams }>('/coops/:id/finance/:entryId', { schema: { params: entryParams } }, async (request) => {
    const coopId = request.params.id;
    await assertCoopAccess(request, coopId);
    await tx(db, async (t) => {
      const row = await t.prepare('SELECT entry_date, kind, category, amount FROM finance_entries WHERE id = ? AND coop_id = ? FOR UPDATE')
        .get<{ entry_date: string; kind: string; category: string; amount: string | number }>(request.params.entryId, coopId);
      if (!row) throw fail(404, 'not_found', 'Catatan tidak ditemukan');
      await t.prepare('DELETE FROM finance_entries WHERE id = ? AND coop_id = ?').run(request.params.entryId, coopId);
      await audit(t, request.user.id, 'finance_deleted', 'coop', coopId, { date: row.entry_date, kind: row.kind, category: row.category, amount: Number(row.amount) });
    });
    return { ok: true };
  });
}
