import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { buildAll } from '../scripts/build-lottie.ts';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFile(new URL(path, root), 'utf8');
const names = (await readdir(new URL('src/assets/lottie/', root))).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''));
const load = async (name: string) => JSON.parse(await read(`src/assets/lottie/${name}.json`));

type Json = Record<string, any>;

function walk(node: unknown, visit: (n: Json) => void): void {
  if (Array.isArray(node)) node.forEach((child) => walk(child, visit));
  else if (node && typeof node === 'object') { visit(node); Object.values(node).forEach((child) => walk(child, visit)); }
}

test('berkas Lottie sama persis dengan keluaran generator (node scripts/build-lottie.ts)', async () => {
  const built = buildAll();
  assert.deepEqual(names.sort(), Object.keys(built).sort());
  for (const [name, data] of Object.entries(built)) {
    assert.deepEqual(await load(name), JSON.parse(JSON.stringify(data)), `${name}.json basi: jalankan node scripts/build-lottie.ts`);
  }
});

test('tiap animasi valid, kecil, berulang mulus, dan tanpa efek/ekspresi', async () => {
  for (const name of names) {
    const raw = await read(`src/assets/lottie/${name}.json`);
    assert.ok(raw.length < 12_000, `${name}.json ${raw.length} B terlalu besar`);
    assert.ok(!raw.includes('null'), `${name}.json memuat null (biasanya NaN dari perhitungan keyframe)`);
    const data = JSON.parse(raw);
    assert.deepEqual([data.w, data.h, data.fr], [64, 64, 30], `${name}: kanvas harus 64x64 @30fps`);
    assert.ok(data.op > data.ip && data.layers.length > 0, `${name}: durasi/layer kosong`);
    assert.deepEqual(data.assets, [], `${name}: tidak boleh memakai aset gambar`);
    walk(data, (n) => {
      // nilai properti: statis = angka/larik angka; animasi = tiap keyframe punya `s` larik angka
      // (larik campuran seperti [100, {a:1,...}] membuat lottie-web menghasilkan NaN)
      if ('a' in n && 'k' in n && Array.isArray(n.k)) {
        if (n.a === 0) assert.ok(n.k.every((v: unknown) => typeof v === 'number'), `${name}: nilai statis bukan larik angka`);
        else for (const frame of n.k) assert.ok(Array.isArray(frame.s) && frame.s.every((v: unknown) => typeof v === 'number'), `${name}: keyframe t=${frame.t} tidak berisi angka`);
      }
      assert.ok(!('ef' in n) && !('x' in n && typeof n.x === 'string'), `${name}: efek/ekspresi tidak didukung build light`);
      assert.ok(n.ty !== 0 && n.ty !== 2, `${name}: layer precomp/gambar tidak diperbolehkan`);
    });
  }
});

test('setiap bentuk berwarna memakai kelas lt-* yang dipetakan ke token di lottie.css', async () => {
  const css = await read('src/lottie.css');
  const tokens = await read('src/tokens.css');
  const mapped = Object.fromEntries([...css.matchAll(/\.(lt-[\w-]+)\s*\{\s*(?:fill|stroke):\s*var\((--ds-[\w-]+)\)/g)].map((m) => [m[1], m[2]]));
  assert.ok(Object.keys(mapped).length >= 7, 'kelas lt-* tidak ditemukan di lottie.css');
  for (const token of Object.values(mapped)) assert.ok(tokens.includes(`${token}:`), `${token} tidak ada di tokens.css`);

  for (const name of names) {
    walk(await load(name), (n) => {
      if (n.ty === 'fl' || n.ty === 'st') assert.ok(mapped[n.cl], `${name}: bentuk ${n.ty} tanpa kelas lt-* yang dikenal (${n.cl})`);
    });
  }
});

test('semua nama animasi yang dipakai di kode ada berkasnya, dan pustaka dari npm', async () => {
  const sources = (await Promise.all(['src/react/user/pages.tsx', 'src/react/public/Landing.tsx'].map(read))).join('\n');
  const used = new Set([...sources.matchAll(/data-lottie="(\w+)"|lottieSlot\('(\w+)'/g)].map((m) => m[1] ?? m[2]));
  assert.ok(used.size >= 4, 'animasi tidak dipakai di mana pun'); // camera.json disimpan untuk saat fitur kamera dibuka lagi
  for (const name of used) assert.ok(names.includes(name), `animasi "${name}" dipakai tapi tidak ada JSON-nya`);

  // pustaka berasal dari npm (versi dipin di package.json), dimuat malas sebagai chunk terpisah
  const pkg = JSON.parse(await read('package.json'));
  assert.match(pkg.dependencies['lottie-web'], /^\^?5\./, 'lottie-web harus jadi dependency');
  assert.match(await read('src/lottie.ts'), /import\('lottie-web\/build\/player\/lottie_light'\)/);
  await stat(new URL('node_modules/lottie-web/LICENSE.md', root)); // lisensi MIT ikut paket
});

test('reduced motion: animasi tidak diputar otomatis', async () => {
  const js = await read('src/lottie.ts');
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /if \(reduceMotion\(\)\) \{ anim\.goToAndStop\(0, true\)/);
});
