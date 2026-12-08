import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { openDb, truncateAll } from '../src/db.js';
import { createUser } from '../src/auth.js';
import { DEVICE_LOG_KEEP } from '../src/routes/device.js';
import type { Response as InjectResponse } from 'light-my-request';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Cookies = Record<string, string>;
type Call = (method: Method, url: string, payload?: object) => Promise<InjectResponse>;

const PW = 'kata-sandi-uji-1';
if (!process.env.DATABASE_URL_TEST) throw new Error('Set DATABASE_URL_TEST (database khusus test; isinya dikosongkan)');
const db = await openDb(process.env.DATABASE_URL_TEST);
after(() => db.close());

async function setup() {
  await truncateAll(db);
  const app = buildApp({ db });
  await createUser(db, { name: 'Admin', email: 'admin@kandang.test', password: PW, role: 'admin' });
  const login = async (email: string, password = PW) => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password } });
    return { res, cookies: { sp_session: res.cookies.find((c) => c.name === 'sp_session')?.value ?? '' } as Cookies };
  };
  const admin = (await login('admin@kandang.test')).cookies;
  const as = (cookies: Cookies): Call => (method, url, payload) => app.inject({ method, url, payload, cookies });
  const device = (key: string): Call => (method, url, payload) => app.inject({ method, url, payload, headers: { authorization: `Bearer ${key}` } });
  return { db, app, login, admin: as(admin), as, device };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

async function coopWithDevice(t: Ctx) {
  const coop = (await t.admin('POST', '/api/v1/admin/coops', { name: 'Kandang Utama', flockCount: 12 })).json().coop;
  const created = (await t.admin('POST', '/api/v1/admin/devices', { coopId: coop.id, name: 'ESP32-C3' })).json();
  return { coop, esp: t.device(created.apiKey), deviceId: created.device.id };
}

async function registerUser(t: Ctx, email = 'rani@kandang.test') {
  const res = await t.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Rani', email, password: PW } });
  assert.equal(res.statusCode, 201);
  const user = res.json().user;
  return { user, req: t.as({ sp_session: res.cookies.find((c) => c.name === 'sp_session')!.value }) };
}

test('register selalu pengguna, sandi di-hash, cookie HttpOnly', async () => {
  const t = await setup();
  const res = await t.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'X', email: 'X@Kandang.test', password: PW, role: 'admin' } });
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().user.role, 'pengguna');
  assert.equal(res.json().user.email, 'x@kandang.test');
  const cookie = res.cookies.find((c) => c.name === 'sp_session');
  assert.ok(cookie);
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.sameSite, 'Lax');
  const row = await t.db.prepare('SELECT password_hash FROM users WHERE email = ?').get<{ password_hash: string }>('x@kandang.test');
  assert.match(row!.password_hash, /^scrypt\$/);
  const dup = await t.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'X', email: 'x@kandang.test', password: PW } });
  assert.equal(dup.statusCode, 409);
  const short = await t.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { name: 'Y', email: 'y@kandang.test', password: '123' } });
  assert.equal(short.statusCode, 400);
});

test('login salah 401, rate limit 429 setelah 5 gagal', async () => {
  const t = await setup();
  for (let i = 0; i < 5; i += 1) assert.equal((await t.login('admin@kandang.test', 'salah-salah')).res.statusCode, 401);
  assert.equal((await t.login('admin@kandang.test')).res.statusCode, 429);
});

test('role: pengguna tidak bisa akses admin; tanpa sesi 401', async () => {
  const t = await setup();
  const { req } = await registerUser(t);
  assert.equal((await req('GET', '/api/v1/admin/users')).statusCode, 403);
  assert.equal((await t.app.inject({ method: 'GET', url: '/api/v1/auth/me' })).statusCode, 401);
  assert.equal((await t.admin('GET', '/api/v1/admin/users')).statusCode, 200);
});

test('pengguna hanya melihat kandang yang ditautkan', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).statusCode, 404);
  assert.equal((await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] })).statusCode, 200);
  const dash = await req('GET', `/api/v1/coops/${coop.id}/dashboard`);
  assert.equal(dash.statusCode, 200);
  assert.equal(dash.json().telemetry, null);
  assert.equal(dash.json().connection.online, false);
  assert.deepEqual((await req('GET', '/api/v1/auth/me')).json().coops.map((c: { id: string }) => c.id), [coop.id]);
});

test('ESP: key salah 401; telemetri masuk ke dashboard', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  assert.equal((await t.device('salah')('POST', '/api/v1/device/telemetry', {})).statusCode, 401);
  const res = await esp('POST', '/api/v1/device/telemetry', {
    temperature_c: 28.4, humidity_pct: 67, firmware: 'v0.1.0', rssi: -60,
    actuators: { water_pump: { on: false }, lighting: { on: true }, music: { on: true, volume: 45, track: 1 } },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json().commands, []);
  const dash = (await t.admin('GET', `/api/v1/coops/${coop.id}/dashboard`)).json();
  assert.equal(dash.connection.online, true);
  assert.equal(dash.telemetry.temperatureC, 28.4);
  assert.equal(dash.telemetry.feedLevelPercent, undefined);
  assert.equal(dash.actuators.lighting.on, true);
  assert.equal(dash.actuators.waterPump.on, false);
  assert.deepEqual({ ...dash.actuators.music, reportedAt: null }, { on: true, volume: 45, track: 1, reportedAt: null, busy: false });
  assert.equal((await esp('POST', '/api/v1/device/telemetry', { humidity_pct: 150 })).statusCode, 400);
  const series = (await t.admin('GET', `/api/v1/coops/${coop.id}/telemetry`)).json();
  assert.equal(series.points.length, 1);
});

test('ESP kirim log perangkat; admin bisa baca, yang lama dipangkas', async () => {
  const t = await setup();
  const { esp, deviceId } = await coopWithDevice(t);
  assert.equal((await t.device('salah')('POST', '/api/v1/device/log', { kind: 'boot', log: 'x' })).statusCode, 401);
  assert.equal((await esp('POST', '/api/v1/device/log', { kind: 'lain', log: 'x' })).statusCode, 400);
  const boot = await esp('POST', '/api/v1/device/log', {
    kind: 'boot', firmware: '1.1.6', resetReason: 'TASK_WDT (macet)', uptimeS: 12,
    previousLog: '[00:10:00] [wifi] putus\n', log: '[00:00:01] boot\n',
  });
  assert.equal(boot.statusCode, 201);
  await esp('POST', '/api/v1/device/log', { kind: 'berkala', uptimeS: 1800, log: 'berkala' });
  const list = (await t.admin('GET', `/api/v1/admin/device-logs?deviceId=${deviceId}`)).json();
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0].kind, 'berkala');
  assert.deepEqual({ ...list.items[1], id: 0, receivedAt: '' }, {
    id: 0, deviceId, deviceName: 'ESP32-C3', coopId: list.items[1].coopId, receivedAt: '', kind: 'boot', firmware: '1.1.6',
    resetReason: 'TASK_WDT (macet)', uptimeS: 12, previousLog: '[00:10:00] [wifi] putus\n', log: '[00:00:01] boot\n',
  });
  const page = (await t.admin('GET', '/api/v1/admin/device-logs?limit=1')).json();
  assert.equal(page.items.length, 1);
  assert.equal(page.nextBefore, page.items[0].id);
  // pangkas: hanya DEVICE_LOG_KEEP terakhir yang disimpan
  for (let i = 0; i < DEVICE_LOG_KEEP; i += 1) await esp('POST', '/api/v1/device/log', { kind: 'berkala', log: `n${i}` });
  const [{ n }] = await t.db.prepare('SELECT COUNT(*) AS n FROM device_logs').all<{ n: number }>();
  assert.equal(Number(n), DEVICE_LOG_KEEP);
  const newest = (await t.admin('GET', '/api/v1/admin/device-logs?limit=1')).json().items[0];
  assert.equal(newest.log, `n${DEVICE_LOG_KEEP - 1}`);
});

test('riwayat telemetri menyimpan data terbaru saat dibatasi dan mengembalikan urutan waktu', async () => {
  const t = await setup();
  const { coop, deviceId } = await coopWithDevice(t);
  const now = Date.now();
  const insert = t.db.prepare('INSERT INTO telemetry (device_id, coop_id, recorded_at, temperature_c) VALUES (?, ?, ?, ?)');
  await insert.run(deviceId, coop.id, now - 30_000, 26);
  await insert.run(deviceId, coop.id, now - 20_000, 27);
  await insert.run(deviceId, coop.id, now - 10_000, 28);

  const path = `/api/v1/coops/${coop.id}/telemetry`;
  const latest = await t.admin('GET', `${path}?limit=2`);
  assert.equal(latest.statusCode, 200);
  assert.deepEqual(latest.json().points.map((point: { temperatureC: number }) => point.temperatureC), [27, 28]);
  assert.equal((await t.admin('GET', `${path}?limit=10000`)).statusCode, 200);
  assert.equal((await t.admin('GET', `${path}?limit=10001`)).statusCode, 400);
});

test('alur perintah: pengguna -> pending -> sent -> done', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });

  assert.equal((await req('POST', `/api/v1/coops/${coop.id}/actuators/water_pump`, { on: true, volume: 3 })).statusCode, 400);
  assert.equal((await req('POST', `/api/v1/coops/${coop.id}/actuators/camera`, { on: true })).statusCode, 400);
  const sent = await req('POST', `/api/v1/coops/${coop.id}/actuators/water_pump`, { on: true });
  assert.equal(sent.statusCode, 202);
  const { id } = sent.json().command;
  assert.equal(sent.json().command.status, 'pending');

  const poll = (await esp('POST', '/api/v1/device/telemetry', {})).json();
  assert.deepEqual(poll.commands, [{ id, actuator: 'water_pump', on: true }]);
  assert.deepEqual((await esp('POST', '/api/v1/device/telemetry', {})).json().commands, []);
  assert.equal((await req('GET', `/api/v1/commands/${id}`)).json().command.status, 'sent');

  assert.equal((await esp('POST', `/api/v1/device/commands/${id}/ack`, { ok: true })).statusCode, 200);
  assert.equal((await req('GET', `/api/v1/commands/${id}`)).json().command.status, 'done');
  assert.equal((await esp('POST', `/api/v1/device/commands/${id}/ack`, { ok: true })).statusCode, 409);
  const log = (await t.admin('GET', '/api/v1/admin/audit-log')).json().entries;
  assert.ok(log.some((e: { action: string; detail: { commandId?: number } }) => e.action === 'actuator_command' && e.detail.commandId === id));
});

test('ack sukses langsung memperbarui status aktuator; ack gagal tidak', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const dash = async () => (await t.admin('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().actuators;
  await esp('POST', '/api/v1/device/telemetry', { actuators: { lighting: { on: false }, music: { on: true, volume: 45, track: 2 } } });

  const command = async (actuator: string, body: object, ok: boolean) => {
    const { id } = (await t.admin('POST', `/api/v1/coops/${coop.id}/actuators/${actuator}`, body)).json().command;
    await esp('POST', '/api/v1/device/telemetry', {});
    assert.equal((await esp('POST', `/api/v1/device/commands/${id}/ack`, ok ? { ok } : { ok, error: 'rusak' })).statusCode, 200);
  };

  await command('lighting', { on: true }, true);
  assert.equal((await dash()).lighting.on, true);
  await command('lighting', { on: false }, false);
  assert.equal((await dash()).lighting.on, true);
  // volume baru, lagu tetap dari laporan terakhir
  await command('music', { on: true, volume: 70 }, true);
  assert.deepEqual({ ...(await dash()).music, reportedAt: null }, { on: true, volume: 70, track: 2, reportedAt: null, busy: false });
  // aktuator yang belum pernah dilaporkan
  await command('water_pump', { on: true }, true);
  assert.equal((await dash()).waterPump.on, true);
});

test('perintah kedaluwarsa tidak dikirim ke ESP', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const { id } = (await t.admin('POST', `/api/v1/coops/${coop.id}/actuators/water_pump`, { on: true })).json().command;
  await t.db.prepare('UPDATE commands SET created_at = ? WHERE id = ?').run(Date.now() - 61_000, id);
  assert.deepEqual((await esp('POST', '/api/v1/device/telemetry', {})).json().commands, []);
  assert.equal((await t.admin('GET', `/api/v1/commands/${id}`)).json().command.status, 'expired');
});

test('ESP kandang lain tidak bisa ack perintah kandang ini', async () => {
  const t = await setup();
  const a = await coopWithDevice(t);
  const b = await coopWithDevice(t);
  const { id } = (await t.admin('POST', `/api/v1/coops/${a.coop.id}/actuators/music`, { on: true, volume: 30 })).json().command;
  await a.esp('POST', '/api/v1/device/telemetry', {});
  assert.equal((await b.esp('POST', `/api/v1/device/commands/${id}/ack`, { ok: true })).statusCode, 404);
});

test('rotate key mematikan key lama', async () => {
  const t = await setup();
  const { esp, deviceId } = await coopWithDevice(t);
  const { apiKey } = (await t.admin('POST', `/api/v1/admin/devices/${deviceId}/rotate-key`)).json();
  assert.equal((await esp('POST', '/api/v1/device/telemetry', {})).statusCode, 401);
  assert.equal((await t.device(apiKey)('POST', '/api/v1/device/telemetry', {})).statusCode, 200);
});

test('nonaktifkan pengguna mencabut sesi; admin tidak bisa menonaktifkan diri', async () => {
  const t = await setup();
  const { user, req } = await registerUser(t);
  assert.equal((await t.admin('PATCH', `/api/v1/admin/users/${user.id}`, { active: false })).statusCode, 200);
  assert.equal((await req('GET', '/api/v1/auth/me')).statusCode, 401);
  assert.equal((await t.login('rani@kandang.test')).res.statusCode, 403);
  const me = (await t.admin('GET', '/api/v1/auth/me')).json().user;
  assert.equal((await t.admin('PATCH', `/api/v1/admin/users/${me.id}`, { role: 'pengguna' })).statusCode, 400);
});

test('ganti sandi mencabut sesi lain', async () => {
  const t = await setup();
  const { req } = await registerUser(t);
  const other = t.as((await t.login('rani@kandang.test')).cookies);
  assert.equal((await req('POST', '/api/v1/auth/me/password', { currentPassword: PW, newPassword: 'sandi-baru-123' })).statusCode, 200);
  assert.equal((await req('GET', '/api/v1/auth/me')).statusCode, 200);
  assert.equal((await other('GET', '/api/v1/auth/me')).statusCode, 401);
});

test('CSRF: origin asing ditolak, origin sama diterima', async () => {
  const t = await setup();
  const post = (origin: string) => t.app.inject({
    method: 'POST', url: '/api/v1/auth/login', headers: { origin, host: 'localhost:3000' },
    payload: { email: 'admin@kandang.test', password: PW },
  });
  assert.equal((await post('https://jahat.example')).statusCode, 403);
  assert.equal((await post('null')).statusCode, 403);
  assert.equal((await post('http://localhost:3000')).statusCode, 200);
});

test('logout menghapus sesi', async () => {
  const t = await setup();
  const { req } = await registerUser(t);
  assert.equal((await req('POST', '/api/v1/auth/logout')).statusCode, 200);
  assert.equal((await req('GET', '/api/v1/auth/me')).statusCode, 401);
});

test('dua orang: perintah kedua untuk alat yang sama ditolak sampai yang pertama selesai', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });

  const [a, b] = await Promise.all([
    req('POST', `/api/v1/coops/${coop.id}/actuators/lighting`, { on: true }),
    t.admin('POST', `/api/v1/coops/${coop.id}/actuators/lighting`, { on: false }),
  ]);
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [202, 409]);
  const rejected = a.statusCode === 409 ? a : b;
  assert.equal(rejected.json().error.code, 'command_busy');
  assert.equal((await t.admin('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().actuators.lighting.busy, true);
  // alat lain tetap bisa
  assert.equal((await req('POST', `/api/v1/coops/${coop.id}/actuators/water_pump`, { on: true })).statusCode, 202);

  const accepted = a.statusCode === 202 ? a : b;
  await esp('POST', '/api/v1/device/telemetry', {});
  await esp('POST', `/api/v1/device/commands/${accepted.json().command.id}/ack`, { ok: true });
  assert.equal((await t.admin('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().actuators.lighting.busy, false);
  assert.equal((await req('POST', `/api/v1/coops/${coop.id}/actuators/lighting`, { on: false })).statusCode, 202);
});

test('catatan telur: pengguna kandang bisa simpan, ubah, hapus; simpanan bersamaan tidak saling menimpa', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  const outsider = await registerUser(t, 'luar@kandang.test');
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });
  const url = `/api/v1/coops/${coop.id}/eggs/2026-12-01`;

  assert.equal((await outsider.req('PUT', url, { eggCount: 5, version: null })).statusCode, 404);
  assert.equal((await req('PUT', `/api/v1/coops/${coop.id}/eggs/2026-02-31`, { eggCount: 5, version: null })).statusCode, 400);
  assert.equal((await req('PUT', `/api/v1/coops/${coop.id}/eggs/2999-01-01`, { eggCount: 5, version: null })).statusCode, 400);
  assert.equal((await req('PUT', url, { eggCount: -1, version: null })).statusCode, 400);

  const first = await req('PUT', url, { eggCount: 9, note: ' pagi ', version: null });
  assert.equal(first.statusCode, 200);
  assert.deepEqual({ ...first.json().log, updatedAt: null }, { date: '2026-12-01', eggCount: 9, flockCount: 12, note: 'pagi', version: 1, feedKg: null, eggKg: null, updatedAt: null, updatedBy: 'Rani' });

  // dua orang membuka versi 1 lalu menyimpan: yang kedua ditolak
  const [x, y] = await Promise.all([req('PUT', url, { eggCount: 10, version: 1 }), t.admin('PUT', url, { eggCount: 11, version: 1 })]);
  assert.deepEqual([x.statusCode, y.statusCode].sort(), [200, 409]);
  assert.equal((x.statusCode === 409 ? x : y).json().error.code, 'conflict');
  // catatan baru untuk tanggal yang sudah ada juga ditolak
  assert.equal((await t.admin('PUT', url, { eggCount: 3, version: null })).statusCode, 409);

  const list = (await req('GET', `/api/v1/coops/${coop.id}/eggs?from=2026-11-01&to=2026-12-31`)).json().logs;
  assert.equal(list.length, 1);
  assert.equal(list[0].version, 2);
  assert.equal((await req('DELETE', `${url}?version=1`)).statusCode, 409);
  assert.equal((await req('DELETE', `${url}?version=2`)).statusCode, 200);
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/eggs?from=2026-11-01&to=2026-12-31`)).json().logs.length, 0);
});

test('jumlah ayam: pengguna kandang bisa ubah; perubahan bersamaan ditolak', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });
  const url = `/api/v1/coops/${coop.id}/flock`;

  assert.equal((await req('PATCH', url, { flockCount: 20, expected: 12 })).statusCode, 200);
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().coop.flockCount, 20);
  const stale = await t.admin('PATCH', url, { flockCount: 15, expected: 12 });
  assert.equal(stale.statusCode, 409);
  assert.match(stale.json().error.message, /20 ekor/);
  // catatan telur baru memakai jumlah ayam terbaru
  assert.equal((await req('PUT', `/api/v1/coops/${coop.id}/eggs/2026-12-02`, { eggCount: 15, version: null })).json().log.flockCount, 20);
});

test('log aktivitas: anggota kandang melihat siapa menyalakan/mematikan alat dan hasilnya', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  const outsider = await registerUser(t, 'luar@kandang.test');
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });

  const { id } = (await req('POST', `/api/v1/coops/${coop.id}/actuators/lighting`, { on: true })).json().command;
  await esp('POST', '/api/v1/device/telemetry', {});
  await esp('POST', `/api/v1/device/commands/${id}/ack`, { ok: true });
  await t.admin('POST', `/api/v1/coops/${coop.id}/actuators/water_pump`, { on: false });
  await req('PUT', `/api/v1/coops/${coop.id}/eggs/2026-12-01`, { eggCount: 9, version: null });
  await req('PATCH', `/api/v1/coops/${coop.id}/flock`, { flockCount: 15, expected: 12 });

  assert.equal((await outsider.req('GET', `/api/v1/coops/${coop.id}/activity`)).statusCode, 404);
  const items = (await req('GET', `/api/v1/coops/${coop.id}/activity`)).json().items;
  assert.deepEqual(items.map((i: { kind: string }) => i.kind), ['flock', 'egg', 'command', 'command']);
  const [flock, egg, pump, lamp] = items;
  assert.deepEqual([flock.actor.name, flock.detail], ['Rani', { from: 12, to: 15 }]);
  assert.deepEqual([egg.actor.name, egg.detail], ['Rani', { date: '2026-12-01', eggCount: 9 }]);
  assert.deepEqual([pump.actor.name, pump.actuator, pump.payload, pump.status], ['Admin', 'water_pump', { on: false }, 'pending']);
  assert.deepEqual([lamp.actor.name, lamp.actuator, lamp.payload, lamp.status], ['Rani', 'lighting', { on: true }, 'done']);
});

test('populasi: ayam mati/afkir mengurangi, tambah menambah; data basi ditolak', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });
  const mati = await req('POST', `/api/v1/coops/${coop.id}/flock-events`, { date: '2026-12-01', kind: 'mati', count: 2, note: 'sakit', expected: 12 });
  assert.equal(mati.statusCode, 201);
  assert.equal(mati.json().event.flockAfter, 10);
  const stale = await t.admin('POST', `/api/v1/coops/${coop.id}/flock-events`, { date: '2026-12-01', kind: 'afkir', count: 1, expected: 12 });
  assert.equal(stale.statusCode, 409);
  assert.equal((await t.admin('POST', `/api/v1/coops/${coop.id}/flock-events`, { date: '2026-12-02', kind: 'afkir', count: 11, expected: 10 })).statusCode, 400);
  assert.equal((await t.admin('POST', `/api/v1/coops/${coop.id}/flock-events`, { date: '2026-12-02', kind: 'tambah', count: 5, expected: 10 })).json().event.flockAfter, 15);
  const list = (await req('GET', `/api/v1/coops/${coop.id}/flock-events?from=2026-12-01&to=2026-12-31`)).json().events;
  assert.deepEqual(list.map((e: { kind: string }) => e.kind), ['tambah', 'mati']);
  assert.equal(list[1].createdBy, 'Rani');
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().coop.flockCount, 15);
});

test('keuangan: biaya & penjualan, total seumur kandang, validasi, hapus', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  const outsider = await registerUser(t, 'luar@kandang.test');
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });
  const url = `/api/v1/coops/${coop.id}/finance`;

  assert.deepEqual((await req('GET', url)).json().totals, { biaya: 0, jual: 0, ekorJual: 0, bibit: 0 });
  const bibit = await req('POST', url, { date: '2026-10-01', kind: 'biaya', category: 'bibit', qty: 12, amount: 600_000, note: ' DOC ' });
  assert.equal(bibit.statusCode, 201);
  assert.deepEqual({ ...bibit.json().entry, id: null, createdAt: null },
    { id: null, date: '2026-10-01', kind: 'biaya', category: 'bibit', qty: 12, amount: 600_000, note: 'DOC', createdAt: null, createdBy: 'Rani' });
  assert.equal(bibit.json().flockCount, 12);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'biaya', category: 'pakan', amount: 150_000 })).statusCode, 201);
  const jual = await req('POST', url, { date: '2026-12-02', kind: 'jual', category: 'ayam', qty: 4, amount: 400_000 });
  assert.equal(jual.statusCode, 201);
  assert.equal(jual.json().flockCount, 12); // tanpa reduceFlock populasi tidak berubah

  // total seumur kandang walau rentang tampilan hanya sebagian
  const ranged = (await req('GET', `${url}?from=2026-11-15&to=2026-12-31`)).json();
  assert.deepEqual(ranged.entries.map((e: { category: string }) => e.category), ['ayam', 'pakan']);
  assert.deepEqual(ranged.totals, { biaya: 750_000, jual: 400_000, ekorJual: 4, bibit: 600_000 });
  assert.equal((await req('GET', `${url}?from=2026-12-31&to=2026-12-01`)).statusCode, 400);

  // validasi
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'biaya', category: 'ayam', amount: 1000 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'jual', category: 'pakan', qty: 1, amount: 1000 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'jual', category: 'ayam', amount: 1000 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'biaya', category: 'pakan', amount: 0 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'biaya', category: 'pakan', amount: 1.5 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2999-01-01', kind: 'biaya', category: 'pakan', amount: 1000 })).statusCode, 400);
  assert.equal((await req('POST', url, { date: '2026-12-01', kind: 'jual', category: 'ayam', qty: 1, amount: 1000, reduceFlock: true })).statusCode, 400);

  // penjualan yang mengurangi populasi
  const sold = await req('POST', url, { date: '2026-12-03', kind: 'jual', category: 'ayam', qty: 5, amount: 500_000, note: 'ke pasar', reduceFlock: true, expected: 12 });
  assert.equal(sold.statusCode, 201);
  assert.equal(sold.json().flockCount, 7);
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().coop.flockCount, 7);
  const events = (await req('GET', `/api/v1/coops/${coop.id}/flock-events?from=2026-12-01&to=2026-12-31`)).json().events;
  assert.deepEqual([events[0].kind, events[0].count, events[0].flockAfter, events[0].note], ['afkir', 5, 7, 'Dijual · ke pasar']);
  assert.equal((await req('POST', url, { date: '2026-12-03', kind: 'jual', category: 'ayam', qty: 1, amount: 1000, reduceFlock: true, expected: 12 })).statusCode, 409);
  assert.equal((await req('POST', url, { date: '2026-12-03', kind: 'jual', category: 'ayam', qty: 8, amount: 1000, reduceFlock: true, expected: 7 })).statusCode, 400);
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().coop.flockCount, 7);
  assert.deepEqual((await req('GET', url)).json().totals, { biaya: 750_000, jual: 900_000, ekorJual: 9, bibit: 600_000 });

  // akses
  assert.equal((await outsider.req('GET', url)).statusCode, 404);
  assert.equal((await outsider.req('POST', url, { date: '2026-12-01', kind: 'biaya', category: 'pakan', amount: 1000 })).statusCode, 404);
  assert.equal((await outsider.req('DELETE', `${url}/${sold.json().entry.id}`)).statusCode, 404);
  assert.equal((await t.app.inject({ method: 'GET', url })).statusCode, 401);

  // hapus: catatan hilang, populasi tidak kembali
  assert.equal((await req('DELETE', `${url}/${sold.json().entry.id}`)).statusCode, 200);
  assert.equal((await req('DELETE', `${url}/${sold.json().entry.id}`)).statusCode, 404);
  assert.deepEqual((await req('GET', url)).json().totals, { biaya: 750_000, jual: 400_000, ekorJual: 4, bibit: 600_000 });
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/dashboard`)).json().coop.flockCount, 7);
});

test('catatan harian menyimpan pakan dan berat telur; admin melihat rekap semua kandang', async () => {
  const t = await setup();
  const { coop } = await coopWithDevice(t);
  const saved = await t.admin('PUT', `/api/v1/coops/${coop.id}/eggs/2026-12-01`, { eggCount: 10, feedKg: 1.35, eggKg: 0.62, version: null });
  assert.equal(saved.statusCode, 200);
  assert.equal(saved.json().log.feedKg, 1.35);
  assert.equal(saved.json().log.eggKg, 0.62);
  const all = (await t.admin('GET', '/api/v1/admin/eggs?from=2026-12-01&to=2026-12-31')).json();
  assert.equal(all.logs.length, 1);
  assert.equal(all.logs[0].coopId, coop.id);
  const { req } = await registerUser(t);
  assert.equal((await req('GET', '/api/v1/admin/eggs?from=2026-12-01&to=2026-12-31')).statusCode, 403);
});

test('aturan: hanya admin yang mengubah; suhu tinggi membuka peringatan dan menutup setelah turun', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/coops/${coop.id}/members`, { userIds: [user.id] });
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/rules`)).json().rules.tempMax, 32);
  const rules = { tempMin: null, tempMax: 30, humMin: null, humMax: 85, offlineMin: 5, lightSchedule: [{ on: '05:00', off: '07:00' }] };
  assert.equal((await req('PUT', `/api/v1/coops/${coop.id}/rules`, rules)).statusCode, 403);
  assert.equal((await t.admin('PUT', `/api/v1/coops/${coop.id}/rules`, { ...rules, tempMin: 31 })).statusCode, 400);
  assert.equal((await t.admin('PUT', `/api/v1/coops/${coop.id}/rules`, rules)).statusCode, 200);

  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 31.2, humidity_pct: 70 });
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 31.8, humidity_pct: 70 });
  let open = (await req('GET', `/api/v1/coops/${coop.id}/alerts?status=open`)).json().alerts;
  assert.equal(open.length, 1);
  assert.equal(open[0].kind, 'temp_high');
  assert.equal(open[0].value, 31.8);
  // masih di dalam histeresis (30 - 0,5): belum selesai
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 29.8, humidity_pct: 70 });
  assert.equal((await req('GET', `/api/v1/coops/${coop.id}/alerts?status=open`)).json().alerts.length, 1);
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 29.2, humidity_pct: 70 });
  open = (await req('GET', `/api/v1/coops/${coop.id}/alerts?status=open`)).json().alerts;
  assert.equal(open.length, 0);
  const admin = (await t.admin('GET', '/api/v1/admin/alerts')).json().alerts;
  assert.equal(admin.length, 1);
  assert.ok(admin[0].resolvedAt);
  assert.equal(admin[0].coopName, 'Kandang Utama');
});

test('otomasi: perangkat diam melewati batas membuka peringatan offline; jadwal lampu mengirim perintah sekali', async () => {
  const { automationTick, localClock, scheduledLight } = await import('../src/automation.js');
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  await t.admin('PUT', `/api/v1/coops/${coop.id}/rules`, { tempMin: null, tempMax: null, humMin: null, humMax: null, offlineMin: 5, lightSchedule: [{ on: '05:00', off: '07:00' }] });
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 27 });
  // 05:00 WIB = 22:00 UTC hari sebelumnya
  const fiveAm = Date.parse('2026-12-05T22:00:10Z');
  assert.deepEqual(localClock(fiveAm, 'Asia/Jakarta'), { date: '2026-12-06', time: '05:00' });
  assert.equal(scheduledLight([{ on: '05:00', off: '07:00' }], '06:00'), null);
  await automationTick(t.db, fiveAm, 'Asia/Jakarta');
  await automationTick(t.db, fiveAm + 20_000, 'Asia/Jakarta');
  const cmds = await t.db.prepare("SELECT payload, requested_by FROM commands WHERE coop_id = ? AND actuator = 'lighting'").all<{ payload: string; requested_by: string | null }>(coop.id);
  assert.equal(cmds.length, 1);
  assert.deepEqual(JSON.parse(cmds[0].payload), { on: true });
  assert.equal(cmds[0].requested_by, null);
  const alerts = (await t.admin('GET', `/api/v1/coops/${coop.id}/alerts?status=open`)).json().alerts;
  assert.equal(alerts[0].kind, 'offline');
  // telemetri berikutnya menutup peringatan offline
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 27 });
  assert.equal((await t.admin('GET', `/api/v1/coops/${coop.id}/alerts?status=open`)).json().alerts.length, 0);
  const activity = (await t.admin('GET', `/api/v1/coops/${coop.id}/activity`)).json().items;
  assert.equal(activity.find((i: { kind: string }) => i.kind === 'command').actor.id, null);
});

test('log admin: gabungan perintah dan perubahan, filter kategori/kandang/pengguna, halaman berikutnya', async () => {
  const t = await setup();
  const { coop, deviceId } = await coopWithDevice(t);
  const other = (await t.admin('POST', '/api/v1/admin/coops', { name: 'Kandang B' })).json().coop;
  const { user, req } = await registerUser(t);
  await t.admin('PUT', `/api/v1/admin/users/${user.id}/coops`, { coopIds: [coop.id] });
  assert.deepEqual((await t.admin('GET', '/api/v1/admin/users')).json().users.find((u: { id: string }) => u.id === user.id).coopIds, [coop.id]);
  await req('POST', `/api/v1/coops/${coop.id}/actuators/lighting`, { on: true });
  await req('PUT', `/api/v1/coops/${coop.id}/eggs/2026-12-01`, { eggCount: 9, version: null });
  await t.admin('PUT', `/api/v1/coops/${other.id}/eggs/2026-12-01`, { eggCount: 4, version: null });

  const all = (await t.admin('GET', '/api/v1/admin/logs')).json();
  assert.ok(all.items.some((i: { category: string }) => i.category === 'alat'));
  assert.ok(!all.items.some((i: { action: string; id: string }) => i.action === 'actuator_command' && i.id.startsWith('log-')));
  const eggsA = (await t.admin('GET', `/api/v1/admin/logs?category=telur&coopId=${coop.id}`)).json().items;
  assert.equal(eggsA.length, 1);
  assert.equal(eggsA[0].actor.name, 'Rani');
  assert.equal(eggsA[0].coop.name, 'Kandang Utama');
  const byRani = (await t.admin('GET', `/api/v1/admin/logs?actorId=${user.id}`)).json().items;
  assert.deepEqual(byRani.map((i: { category: string }) => i.category).sort(), ['alat', 'pengguna', 'telur']);
  const page1 = (await t.admin('GET', '/api/v1/admin/logs?limit=2')).json();
  assert.equal(page1.items.length, 2);
  const page2 = (await t.admin('GET', `/api/v1/admin/logs?limit=2&before=${page1.nextBefore}`)).json();
  assert.ok(page2.items.every((i: { at: string }) => Date.parse(i.at) < page1.nextBefore));

  assert.equal((await t.admin('DELETE', `/api/v1/admin/devices/${deviceId}`)).statusCode, 200);
  assert.equal((await t.admin('GET', '/api/v1/admin/devices')).json().devices.length, 0);
  const deviceLog = (await t.admin('GET', '/api/v1/admin/logs?category=perangkat')).json().items;
  assert.equal(deviceLog[0].action, 'delete_device');
  assert.equal(deviceLog[0].target, 'ESP32-C3');
  assert.equal((await req('GET', '/api/v1/admin/logs')).statusCode, 403);
});

test('telemetri bucket: rata-rata per selang', async () => {
  const t = await setup();
  const { coop, esp } = await coopWithDevice(t);
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 26, humidity_pct: 60 });
  await esp('POST', '/api/v1/device/telemetry', { temperature_c: 28, humidity_pct: 70 });
  const points = (await t.admin('GET', `/api/v1/coops/${coop.id}/telemetry?bucket=3600`)).json().points;
  assert.equal(points.length, 1);
  assert.equal(points[0].temperatureC, 27);
  assert.equal(points[0].humidityPercent, 65);
});
