import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hpp, parseRupiah, rupiah, summarize, untungStatus, type FinanceEntry } from '../src/finance.ts';

const e = (kind: 'biaya' | 'jual', category: string, amount: number, qty: number | null = null): FinanceEntry =>
  ({ id: 1, date: '2026-12-07', kind, category, qty, amount, note: '', createdAt: '', createdBy: null });

test('rupiah memformat dengan titik, minus, dan kosong', () => {
  assert.equal(rupiah(1250000), 'Rp 1.250.000');
  assert.equal(rupiah(0), 'Rp 0');
  assert.equal(rupiah(-50000), '−Rp 50.000');
  assert.equal(rupiah(null), '—');
});

test('parseRupiah menerima berbagai tulisan', () => {
  assert.equal(parseRupiah('1.250.000'), 1250000);
  assert.equal(parseRupiah('1250000'), 1250000);
  assert.equal(parseRupiah('Rp 1.250.000'), 1250000);
  assert.equal(parseRupiah('1,5jt'), 1500000);
  assert.equal(parseRupiah('200rb'), 200000);
  assert.equal(parseRupiah(''), null);
  assert.equal(parseRupiah('abc'), null);
  assert.equal(parseRupiah('0'), null);
  assert.equal(parseRupiah('-5000'), null);
});

test('parseRupiah: akhiran ,- dan titik ribuan sebelum rb/jt', () => {
  assert.equal(parseRupiah('Rp 75.000,-'), 75000);
  assert.equal(parseRupiah('75000,-'), 75000);
  assert.equal(parseRupiah('1.250rb'), 1250000);
  assert.equal(parseRupiah('1.250.000rb'), 1250000000);
  assert.equal(parseRupiah('1,5jt'), 1500000);
  assert.equal(parseRupiah('1.5jt'), 1500000);
  assert.equal(parseRupiah('2,25 jt'), 2250000);
  assert.equal(parseRupiah(',-'), null);
  assert.equal(parseRupiah('75.000-'), null);
});

test('summarize menjumlah biaya, jual, ekor, dan per kategori', () => {
  const s = summarize([e('biaya', 'pakan', 300000), e('biaya', 'pakan', 200000), e('biaya', 'obat', 50000), e('jual', 'ayam', 900000, 10)]);
  assert.deepEqual(s, { biaya: 550000, jual: 900000, untung: 350000, ekorJual: 10, perCategory: { pakan: 500000, obat: 50000, ayam: 900000 } });
  assert.equal(summarize([]).untung, 0);
});

test('hpp dihitung per ekor, dengan kasus tepi', () => {
  assert.deepEqual(hpp({ biaya: 1000000, jual: 900000, ekorJual: 10, flockCount: 40 }), { perEkor: 20000, hargaRata: 90000, untungPerEkor: 70000 });
  assert.deepEqual(hpp({ biaya: 1000000, jual: 0, ekorJual: 0, flockCount: 40 }), { perEkor: 25000, hargaRata: null, untungPerEkor: null });
  assert.deepEqual(hpp({ biaya: 1000000, jual: 0, ekorJual: 0, flockCount: 0 }), { perEkor: null, hargaRata: null, untungPerEkor: null });
  assert.equal(hpp({ biaya: 0, jual: 100, ekorJual: 1, flockCount: 1 }).perEkor, null);
});

test('untungStatus', () => {
  assert.equal(untungStatus(1), 'untung');
  assert.equal(untungStatus(-1), 'rugi');
  assert.equal(untungStatus(0), 'impas');
});
