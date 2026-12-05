import test from 'node:test';
import assert from 'node:assert/strict';
import { coopStatusText, eggDayText, eggMonthText, telegramUrl, whatsappUrl } from '../src/share-text.ts';

const log = (date: string, eggCount: number) => ({ date, eggCount, flockCount: 20, note: '', version: 1, updatedAt: '2026-12-05T00:00:00Z', updatedBy: 'Rani', feedKg: null, eggKg: null });

test('teks kondisi kandang memuat sensor dan status alat apa adanya', () => {
  const text = coopStatusText({ coopName: 'Kandang A', connectionLabel: 'Perangkat online', flockCount: '20', temperatureC: '28.4', humidityPercent: '—', pumpLabel: 'Mati', lightingLabel: 'Menyala', musicLabel: 'Tidak diketahui' }, new Date(2026, 11, 5, 8, 0));
  assert.match(text, /Kandang A/);
  assert.match(text, /Suhu: 28\.4°C/);
  assert.match(text, /Kelembapan: —\n/);
  assert.match(text, /Lampu: Menyala/);
  assert.match(text, /Musik: Tidak diketahui/);
});

test('teks telur harian dan rekap bulan', () => {
  assert.match(eggDayText('Kandang A', { ...log('2026-12-05', 17), note: '2 retak' }), /17 butir\* dari 20 ekor ayam \(produksi 85%\)\nCatatan: 2 retak/);
  const month = eggMonthText('Kandang A', '2026-12', Array.from({ length: 9 }, (_, i) => log(`2026-12-0${i + 1}`, 10 + i)));
  assert.match(month, /Total: \*126 butir\* dalam 9 hari tercatat/);
  assert.equal((month.match(/^• /gm) ?? []).length, 7, 'hanya 7 catatan terakhir');
  assert.match(month, /• .*9 Des 2026: 18 butir/);
  assert.match(eggMonthText('Kandang A', '2026-12', []), /Total: \*0 butir\* dalam 0 hari/);
});

test('tautan WhatsApp dan Telegram meng-encode teks', () => {
  assert.equal(whatsappUrl('a & b\nc'), 'https://wa.me/?text=a%20%26%20b%0Ac');
  assert.equal(telegramUrl('hai', 'https://x.test'), 'https://t.me/share/url?url=https%3A%2F%2Fx.test&text=hai');
});
