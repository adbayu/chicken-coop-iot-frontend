import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGE_GROUPS, CARE_TIPS, SICK_ACTIONS, SICK_SIGNS, tempAdvice } from '../src/tips.ts';

test('batas suhu inklusif untuk setiap umur', () => {
  for (const g of AGE_GROUPS) {
    assert.equal(tempAdvice(g.id, g.tempMin).status, 'pas', g.id);
    assert.equal(tempAdvice(g.id, g.tempMax).status, 'pas', g.id);
    assert.equal(tempAdvice(g.id, g.tempMin - 0.1).status, 'dingin', g.id);
    assert.equal(tempAdvice(g.id, g.tempMax + 0.1).status, 'panas', g.id);
  }
});

test('tanpa data suhu atau umur tak dikenal', () => {
  assert.deepEqual(tempAdvice('minggu1', null), { status: 'unknown', text: 'Belum ada data suhu.' });
  assert.equal(tempAdvice('xx', 30).status, 'unknown');
});

test('saran dingin: lampu pemanas hanya untuk anak ayam (umur 1–4 minggu)', () => {
  for (const g of AGE_GROUPS) {
    const text = tempAdvice(g.id, g.tempMin - 1).text;
    if (g.id === 'remaja' || g.id === 'dewasa') {
      assert.doesNotMatch(text, /pemanas/i, g.id);
      assert.equal(text, 'Agak dingin. Tutup tirai dari angin dan pastikan alas kandang kering.');
    } else {
      assert.match(text, /lampu pemanas/, g.id);
    }
  }
});

test('rentang suhu per umur sesuai panduan', () => {
  assert.deepEqual(AGE_GROUPS.map((g) => [g.id, g.tempMin, g.tempMax]),
    [['minggu1', 32, 35], ['minggu2', 29, 32], ['minggu3', 26, 29], ['minggu4', 23, 26], ['remaja', 21, 26], ['dewasa', 20, 28]]);
  assert.ok(AGE_GROUPS.every((g) => g.humMin === 60 && g.humMax === 70));
});

test('daftar tanda sakit dan tips cukup lengkap', () => {
  assert.ok(SICK_SIGNS.length >= 8);
  assert.ok(SICK_ACTIONS.length >= 4);
  assert.ok(CARE_TIPS.length >= 6);
});
