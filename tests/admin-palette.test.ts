import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildSensorHistory,
  buildWeeklyTrend,
  createAdminState,
  getEnvironmentModel,
  getSelectedHistory,
  historyMonthGrid,
  normalizeAdminPage,
  resolveTheme,
  selectHistoryDate,
  setRuleValue,
  shiftHistoryMonth,
} from '../src/admin/state.ts';

// Palet admin resmi: 7 warna, masing-masing punya token sendiri.
const PALETTE = [
  ['forest', '#006B35', 'Forest Green'],
  ['deep',   '#00843D', 'Deep Green'],
  ['fresh',  '#55B82A', 'Fresh Green'],
  ['orange', '#FF8A00', 'Vibrant Orange'],
  ['gold',   '#FFB515', 'Golden Yellow'],
  ['cream',  '#FFF4D8', 'Cream'],
  ['white',  '#FFFFFF', 'White'],
];


const readAdminStyles = () => readFile(new URL('../src/admin/styles.css', import.meta.url), 'utf8');

function block(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
}

function token(blockText: string, name: string): string {
  const value = blockText.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim();
  assert.ok(value, `missing --${name} token`);
  return value;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: string, b: string) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

test('panel admin memakai tujuh warna palet resmi sebagai token', async () => {
  const css = await readAdminStyles();
  const root = block(css, ':root');

  for (const [name, hex, label] of PALETTE) {
    assert.equal(token(root, name).toLowerCase(), hex.toLowerCase(), `token --${name} harus ${hex} (${label})`);
  }

  // kanvas ivory, permukaan putih
  assert.equal(token(root, 'canvas').toUpperCase(), '#FFF4D8');
  assert.equal(token(root, 'surface-solid').toUpperCase(), '#FFFFFF');

  // sidebar memakai Dark Forest, penanda Muted Khaki
  assert.equal(token(root, 'sidebar-bg').toUpperCase(), '#006B35');
  assert.equal(token(root, 'sidebar-active-icon').toUpperCase(), '#FFB515');
});

test('warna palet lama tidak tersisa di panel admin', async () => {
  const css = await readAdminStyles();
  const legacy = ['#154212', '#2d5a27', '#faf9f4', '#4b7d83', '#7e5700', '#ffdead', '#fdbe50', '#39754d'];
  for (const hex of legacy) {
    assert.equal(css.toLowerCase().includes(hex), false, `warna lama ${hex} masih dipakai`);
  }
});

test('tiga tema admin (aurora, sore, night) mendefinisikan kanvas dan teks', async () => {
  const css = await readAdminStyles();
  for (const selector of [':root', '[data-theme="sore"]', '[data-theme="night"]']) {
    const tokens = block(css, selector);
    assert.ok(tokens, `blok ${selector} tidak ditemukan`);
    for (const name of ['canvas', 'surface-solid', 'ink', 'line', 'ok-dot', 'warn-dot', 'bad-dot']) {
      assert.ok(token(tokens, name), `${selector} harus punya --${name}`);
    }
  }
});

test('teks dan aksen tema terang memenuhi kontras minimum', async () => {
  const css = await readAdminStyles();
  const root = block(css, ':root');
  const canvas = token(root, 'canvas');
  const surface = token(root, 'surface-solid');

  for (const name of ['ink', 'ink-2', 'ink-3']) {
    assert.ok(contrast(token(root, name), canvas) >= 4.5, `--${name} harus terbaca di kanvas krem`);
    assert.ok(contrast(token(root, name), surface) >= 4.5, `--${name} harus terbaca di permukaan putih`);
  }
  // pill status tetap terbaca di atas kanvas krem
  for (const name of ['ok-fg', 'warn-fg', 'bad-fg']) {
    assert.ok(contrast(token(root, name), canvas) >= 4.5, `--${name} harus terbaca di kanvas`);
  }
});

test('teks tema gelap memenuhi kontras minimum di kanvas gelap', async () => {
  const css = await readAdminStyles();
  const night = block(css, '[data-theme="night"]');
  const canvas = token(night, 'canvas');
  for (const name of ['ink', 'ink-2', 'ink-3', 'muted', 'ok-fg', 'warn-fg', 'bad-fg']) {
    assert.ok(contrast(token(night, name), canvas) >= 4.5, `--${name} tema night harus terbaca`);
  }
});

test('dashboard admin punya model lingkungan yang mencerminkan sensor pengguna', () => {
  const state = createAdminState();
  const env = getEnvironmentModel(state);

  assert.equal(env.temperatureC, 28.4);
  assert.equal(env.humidityPercent, 67);
  assert.equal(env.feedLabel, 'Tersedia');
  assert.equal(env.temperatureState, 'ok');
  assert.equal(env.humidityState, 'ok');
  assert.equal(env.temperatureRange, '24–32 °C');
  assert.equal(env.humidityRange, '55–75%');
  assert.equal(env.temperatureSeries.length, env.chartLabels.length);
});

test('status lingkungan mengikuti ambang aturan yang diubah admin', () => {
  const base = createAdminState();
  const hot = setRuleValue(base, 'temperature', 'max', 28);
  assert.equal(getEnvironmentModel(hot).temperatureState, 'high');

  const cold = setRuleValue(base, 'temperature', 'min', 29);
  assert.equal(getEnvironmentModel(cold).temperatureState, 'low');

  const dry = setRuleValue(base, 'humidity', 'max', 60);
  assert.equal(getEnvironmentModel(dry).humidityState, 'high');

  const off = { ...base, rules: { ...base.rules, temperature: { ...base.rules.temperature, enabled: false } } };
  assert.equal(getEnvironmentModel(off).temperatureState, 'off');
});

test('tema otomatis admin membedakan siang, sore, dan malam seperti panel pengguna', () => {
  const auto = { ...createAdminState(), themePreference: 'auto' };
  assert.equal(resolveTheme(auto, new Date(2026, 0, 1, 10, 0)), 'aurora');
  assert.equal(resolveTheme(auto, new Date(2026, 0, 1, 18, 0)), 'sore');
  assert.equal(resolveTheme(auto, new Date(2026, 0, 1, 22, 0)), 'night');
});

/* ---------- kalender & riwayat sensor ---------- */

test('riwayat adalah halaman admin yang sah dan punya data sensor', () => {
  assert.equal(normalizeAdminPage('riwayat'), 'riwayat');
  const state = createAdminState();
  assert.ok(state.sensorHistory.length >= 30, 'riwayat minimal 30 hari');
  const day = getSelectedHistory(state);
  assert.equal(day.readings.length, 24, 'setiap hari punya 24 pembacaan');
  assert.ok(day.key.match(/^\d{4}-\d{2}-\d{2}$/));
});

test('setiap pembacaan sensor punya flag kondisi yang konsisten dengan ambang', () => {
  const state = createAdminState();
  for (const day of state.sensorHistory) {
    for (const r of day.readings) {
      assert.ok(Array.isArray(r.flags), 'flags harus array');
      const expectHot = r.temperatureC > 30;
      const expectHumid = r.humidityPercent > 72;
      assert.equal(r.flags.includes('suhu tinggi'), expectHot);
      assert.equal(r.flags.includes('lembap tinggi'), expectHumid);
    }
    assert.equal(day.okCount + day.badCount, day.readings.length);
  }
});

test('kalender punya variasi: ada hari baik dan hari perlu dicek', () => {
  const days = buildSensorHistory();
  const ok = days.filter((d) => d.healthy).length;
  const bad = days.length - ok;
  assert.ok(ok > 0, 'harus ada hari sehat');
  assert.ok(bad > 0, 'harus ada hari bermasalah agar kalender tidak seragam');
});

test('memilih tanggal mengubah catatan yang ditampilkan', () => {
  const state = createAdminState();
  const other = state.sensorHistory[0];
  const next = selectHistoryDate(state, other.key);
  assert.equal(next.ui.historyDate, other.key);
  assert.equal(getSelectedHistory(next).key, other.key);

  // tanggal yang tidak ada tidak boleh mengubah state
  const same = selectHistoryDate(state, '1999-01-01');
  assert.equal(same.ui.historyDate, state.ui.historyDate);
});

test('kalender bisa digeser antar bulan dan grid-nya lengkap', () => {
  const state = createAdminState();
  const prev = shiftHistoryMonth(state, -1);
  assert.notEqual(prev.ui.historyMonth, state.ui.historyMonth);

  const [y, m] = state.ui.historyMonth.split('-').map(Number);
  const cells = historyMonthGrid(state, y, m - 1);
  const total = new Date(y, m, 0).getDate();
  const filled = cells.filter((c) => !c.empty);
  assert.equal(filled.length, total, 'jumlah sel tanggal harus sama dengan hari dalam bulan');
  assert.equal(cells.length % 7, 0, 'grid harus kelipatan 7');
});

/* ---------- tren mingguan (grafik batang) ---------- */

test('tren mingguan mengembalikan tujuh hari terakhir berurutan', () => {
  const state = createAdminState();
  const week = buildWeeklyTrend(state);

  assert.equal(week.length, 7, 'default tujuh hari');
  // urutan harus sama dengan ekor sensorHistory: hari terlama dulu
  const tail = state.sensorHistory.slice(-7);
  assert.deepEqual(week.map((d) => d.key), tail.map((d) => d.key));
  // label sumbu-x singkat (3 huruf) karena grafik batang sempit
  for (const d of week) assert.equal(d.label.length, 3);
});

test('tren mingguan membawa angka yang sama dengan data sensor harian', () => {
  const state = createAdminState();
  const week = buildWeeklyTrend(state);
  const byKey = new Map(state.sensorHistory.map((d) => [d.key, d]));

  for (const day of week) {
    const source = byKey.get(day.key);
    assert.ok(source, `hari ${day.key} harus ada di sensorHistory`);
    assert.equal(day.tAvg, source.tAvg);
    assert.equal(day.hAvg, source.hAvg);
    assert.equal(day.fAvg, source.fAvg);
    assert.equal(day.healthy, source.healthy);
  }
});

test('tren mingguan bisa diminta lebih pendek dari data yang ada', () => {
  const state = createAdminState();
  const three = buildWeeklyTrend(state, 3);
  assert.equal(three.length, 3);
  // jumlah yang diminta melebihi data tidak boleh menghasilkan sel kosong
  const many = buildWeeklyTrend(state, 999);
  assert.equal(many.length, state.sensorHistory.length);
  assert.ok(many.every((d) => d.key && Number.isFinite(d.tAvg)));
});

test('grafik batang dipakai di dashboard dan riwayat, dengan CSS pendukung', async () => {
  const main = await readFile(new URL('../src/admin/main.ts', import.meta.url), 'utf8');
  const css = await readAdminStyles();

  assert.ok(main.includes('function barChart('), 'fungsi barChart harus ada');
  assert.ok(main.includes('renderWeeklyTrend'), 'kartu tren mingguan harus ada');
  // dipakai di dua tempat berbeda: dashboard + riwayat
  const uses = main.match(/barChart\(/g) ?? [];
  assert.ok(uses.length >= 3, `barChart dipanggil minimal 3 kali, dapat ${uses.length}`);

  for (const cls of ['.ch-bar', '.ch-base', '.chart-caption', '.chart-legend', '.stat-grid--3']) {
    assert.ok(css.includes(cls), `CSS ${cls} harus ada`);
  }

  // batang yang keluar ambang diberi warna peringatan
  assert.ok(main.includes("'var(--warn-dot)'"), 'batang pelanggaran memakai warna peringatan');
});
