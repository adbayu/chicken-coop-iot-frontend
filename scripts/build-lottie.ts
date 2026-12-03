// Membuat src/assets/lottie/*.json. Jalankan: node scripts/build-lottie.ts
//
// Kenapa generator, bukan file unduhan: warna tiap bentuk diberi kelas (`cl`) yang
// dipetakan ke token di src/lottie.css, jadi animasi ikut tema siang/sore/malam
// dan tetap di dalam palet. Warna hex di sini hanya cadangan bila CSS tidak termuat.
//
// Konvensi: kanvas 64x64, 30 fps, 60 frame (2 dtk) berulang mulus.
// Frame 0 = pose diam (dipakai sebagai gambar statis bila animasi tidak diputar).
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OP = 60;
type Json = Record<string, unknown>;
type Pt = [number, number];
type Vec = number[];
/** Properti Lottie: statis (a:0) atau berkeyframe (a:1). */
interface Prop { a: 0 | 1; k: unknown }
type Frame = [t: number, value: number | Vec, mode?: 'hold'];

const rgba = (hex: string) => [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).concat(1);

/* ---------- nilai: statis atau berkeyframe ---------- */

const V = (k: unknown): Prop => ({ a: 0, k });
const arr = (s: number | Vec): Vec => (Array.isArray(s) ? s : [s]);
const EASE = { i: { x: [0.42], y: [1] }, o: { x: [0.58], y: [0] } };

/** frames: [[t, nilai, 'hold'?], ...]. Keyframe 'hold' menahan nilai sampai keyframe berikutnya.
 *  spatial: true untuk posisi (menambah tangen ruang nol agar lintasan lurus). */
function kf(frames: Frame[], { spatial = false }: { spatial?: boolean } = {}): Prop {
  return {
    a: 1,
    k: frames.map(([t, s, mode], index) => {
      if (index === frames.length - 1) return { t, s: arr(s) };
      if (mode === 'hold') return { t, s: arr(s), h: 1 };
      return { t, s: arr(s), e: arr(frames[index + 1][1]), ...EASE, ...(spatial && { to: [0, 0], ti: [0, 0] }) };
    }),
  };
}
const val = (x: unknown): Prop => (typeof x === 'object' && x !== null && 'a' in x ? (x as Prop) : V(x));

/* ---------- jalur bezier ---------- */

class Path {
  v: Pt[] = [];
  i: Pt[] = [];
  o: Pt[] = [];
  c = false;
  moveTo(x: number, y: number): this { this.v.push([x, y]); this.i.push([0, 0]); this.o.push([0, 0]); return this; }
  lineTo(x: number, y: number): this { return this.moveTo(x, y); }
  curveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): this {
    const p = this.v.length - 1;
    this.o[p] = [c1x - this.v[p][0], c1y - this.v[p][1]];
    this.v.push([x, y]);
    this.i.push([c2x - x, c2y - y]);
    this.o.push([0, 0]);
    return this;
  }
  /** Busur lingkaran dari titik saat ini; sudut dalam derajat, searah jarum jam (y ke bawah). */
  arc(cx: number, cy: number, r: number, a0: number, a1: number): this {
    const n = Math.ceil(Math.abs(a1 - a0) / 90);
    const step = ((a1 - a0) / n) * (Math.PI / 180);
    const [px, py] = this.v[this.v.length - 1];
    const sx = cx + r * Math.cos((a0 * Math.PI) / 180);
    const sy = cy + r * Math.sin((a0 * Math.PI) / 180);
    if (Math.hypot(px - sx, py - sy) > 0.05) throw new Error(`busur tidak mulai di titik saat ini (${px},${py}) vs (${sx.toFixed(2)},${sy.toFixed(2)})`);
    for (let k = 0; k < n; k += 1) {
      const t0 = (a0 * Math.PI) / 180 + k * step;
      const t1 = t0 + step;
      const q = (4 / 3) * Math.tan((t1 - t0) / 4);
      this.curveTo(
        cx + r * Math.cos(t0) - q * r * Math.sin(t0), cy + r * Math.sin(t0) + q * r * Math.cos(t0),
        cx + r * Math.cos(t1) + q * r * Math.sin(t1), cy + r * Math.sin(t1) - q * r * Math.cos(t1),
        cx + r * Math.cos(t1), cy + r * Math.sin(t1),
      );
    }
    return this;
  }
  close(): this {
    const [fx, fy] = this.v[0];
    const [lx, ly] = this.v[this.v.length - 1];
    if (this.v.length > 1 && Math.hypot(fx - lx, fy - ly) < 0.05) { // titik akhir = titik awal: gabungkan
      this.i[0] = this.i[this.i.length - 1];
      this.v.pop(); this.i.pop(); this.o.pop();
    }
    this.c = true;
    return this;
  }
  get lottie() { return { i: this.i, o: this.o, v: this.v, c: this.c }; }
}

/* ---------- item bentuk ---------- */

type Val = number | Vec | Prop;

const round = (n: number) => Math.round(n * 100) / 100;
const roundTree = (x: unknown): unknown => Array.isArray(x) ? x.map(roundTree) : typeof x === 'number' ? round(x) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, roundTree(v)])) : x;

const path = (p: Path, nm = 'path'): Json => ({ ty: 'sh', nm, d: 1, ks: V(p.lottie) });
const ellipse = (cx: number, cy: number, w: number, h = w, nm = 'ellipse'): Json => ({ ty: 'el', nm, d: 1, p: val([cx, cy]), s: val([w, h]) });
const rect = (cx: number, cy: number, w: number, h: number, r = 0, nm = 'rect'): Json => ({ ty: 'rc', nm, d: 1, p: val([cx, cy]), s: val([w, h]), r: val(r) });
const fill = (hex: string, cl: string, o: Val = 100): Json => ({ ty: 'fl', nm: 'fill', c: V(rgba(hex)), o: val(o), r: 1, bm: 0, cl });
const stroke = (hex: string, w: Val, cl: string, o: Val = 100): Json => ({ ty: 'st', nm: 'stroke', c: V(rgba(hex)), o: val(o), w: val(w), lc: 2, lj: 2, ml: 4, bm: 0, cl });
const trim = (s: Val, e: Val, o: Val = 0): Json => ({ ty: 'tm', nm: 'trim', s: val(s), e: val(e), o: val(o), m: 1 });

/** Grup; `a` = titik pusat putar/skala (anchor = posisi, jadi pivot tetap di tempat). */
interface GroupOpts { a?: Vec; s?: Val; r?: Val; o?: Val; p?: Val }
const group = (nm: string, items: Json[], { a = [0, 0], s = [100, 100], r = 0, o = 100, p }: GroupOpts = {}): Json => ({
  ty: 'gr', nm,
  it: [...items, { ty: 'tr', nm: 'transform', a: val(a), p: val(p ?? a), s: val(s), r: val(r), o: val(o), sk: V(0), sa: V(0) }],
});

const layer = (ind: number, nm: string, shapes: Json[]): Json => ({
  ddd: 0, ind, ty: 4, nm, sr: 1,
  ks: { o: V(100), r: V(0), p: V([0, 0, 0]), a: V([0, 0, 0]), s: V([100, 100, 100]) },
  ao: 0, shapes, ip: 0, op: OP, st: 0, bm: 0,
});

const lottie = (nm: string, layers: Json[]): Json => roundTree({ v: '5.7.4', fr: 30, ip: 0, op: OP, w: 64, h: 64, nm, ddd: 0, assets: [], layers: layers.map((l, i) => ({ ...l, ind: i + 1 })) }) as Json;

/* ---------- palet cadangan + kelas (dipetakan ke token di src/lottie.css) ---------- */

const C = { forest: '#006B35', fresh: '#55B82A', orange: '#C96500', gold: '#FFB515' };
const PS = (w: Val = 5, o: Val = 100) => stroke(C.forest, w, 'lt-p', o);     // garis utama
const PF = (o: Val = 100) => fill(C.forest, 'lt-pf', o);                // isian utama
const WF = (o: Val = 100) => fill(C.orange, 'lt-w', o);                 // aksen hangat (suhu, biji, indikator)
const WS = (w: Val = 4, o: Val = 100) => stroke(C.orange, w, 'lt-ws', o);
const GF = (o: Val = 100) => fill(C.fresh, 'lt-g', o);                  // aksen hijau (kelembapan)
const GS = (w: Val = 4, o: Val = 100) => stroke(C.fresh, w, 'lt-gs', o);
const AF = (o: Val = 100) => fill(C.gold, 'lt-a', o);                   // cahaya

/* ---------- animasi ---------- */

const thermo = () => {
  // tabung + bulb sebagai satu garis luar (tanpa garis yang memotong bulb)
  const dy = Math.sqrt(10 * 10 - 5.5 * 5.5);                   // jarak titik sambung di atas pusat bulb
  const k = (Math.atan2(dy, 5.5) * 180) / Math.PI;             // ~56.6 derajat
  const outline = new Path().moveTo(26.5, 47 - dy).lineTo(26.5, 14).arc(32, 14, 5.5, 180, 360).lineTo(37.5, 47 - dy)
    .arc(32, 47, 10, -k, 180 + k).close();
  const ticks = [16, 24, 32].map((y, k) => path(new Path().moveTo(44, y).lineTo(k === 1 ? 49 : 51, y), `tick${k}`));
  return lottie('thermo', [
    layer(1, 'merkuri', [
      group('kolom', [rect(32, 33, 5, 28, 2.5), WF()], { a: [32, 47], s: kf([[0, [100, 34]], [30, [100, 100]], [OP, [100, 34]]]) }),
      group('bulb', [ellipse(32, 47, 11), WF()]),
    ]),
    layer(2, 'tabung', [group('garis', [path(outline), PS(5)]), group('skala', [...ticks, PS(3.5, 55)])]),
  ]);
};

const droplet = () => {
  const drop = new Path().moveTo(32, 8)
    .curveTo(40, 20, 47, 29, 47, 38).curveTo(47, 46, 41, 53, 32, 53)
    .curveTo(23, 53, 17, 46, 17, 38).curveTo(17, 29, 24, 20, 32, 8).close();
  const shine = new Path().moveTo(24.5, 39).curveTo(24.5, 43.5, 27, 46.5, 31, 47.5);
  const ripple = (nm: string, t0: number, t1: number) => group(nm, [ellipse(32, 58, 48, 12), GS(3)], {
    a: [32, 58],
    s: kf([[0, [30, 30], 'hold'], [t0, [30, 30]], [t1, [100, 100]], [OP, [100, 100]]]),
    o: kf([[0, 0, 'hold'], [t0, 90], [t1, 0], [OP, 0]]),
  });
  return lottie('droplet', [
    layer(1, 'riak', [ripple('riak 1', 6, 46), ripple('riak 2', 26, 60)]),
    layer(2, 'tetes', [
      group('tetes', [path(drop), PS(5)], { a: [32, 34], s: kf([[0, [100, 100]], [20, [105, 105]], [40, [100, 100]], [OP, [100, 100]]]) }),
      group('kilau', [path(shine), PS(3.5, 45)]),
    ]),
  ]);
};

const bulb = () => {
  const dy = Math.sqrt(15 * 15 - 6 * 6);
  const left = 180 - (Math.atan2(dy, 6) * 180) / Math.PI;
  const right = (Math.atan2(dy, 6) * 180) / Math.PI;
  const glass = new Path().moveTo(26, 26 + dy).arc(32, 26, 15, left, right + 360).lineTo(38, 46).lineTo(26, 46).close();
  const filament = new Path().moveTo(27.5, 33).lineTo(30, 27).lineTo(34, 33).lineTo(36.5, 27);
  const ray = (angle: number) => {
    const t = (angle * Math.PI) / 180;
    return path(new Path().moveTo(32 + 21 * Math.cos(t), 26 + 21 * Math.sin(t)).lineTo(32 + 27 * Math.cos(t), 26 + 27 * Math.sin(t)), `sinar ${angle}`);
  };
  return lottie('bulb', [
    layer(1, 'cahaya', [
      group('halo', [ellipse(32, 26, 44), AF(30)], { a: [32, 26], s: kf([[0, [70, 70]], [30, [100, 100]], [OP, [70, 70]]]), o: kf([[0, 0], [30, 100], [OP, 0]]) }),
      group('sinar', [-150, -115, -90, -65, -30].map(ray).concat(WS(3.5)), { a: [32, 26], s: kf([[0, [88, 88]], [30, [108, 108]], [OP, [88, 88]]]), o: kf([[0, 0], [30, 100], [OP, 0]]) }),
    ]),
    layer(2, 'bohlam', [
      group('kaca', [path(glass), PS(5)]),
      group('dudukan', [path(new Path().moveTo(27, 52).lineTo(37, 52)), path(new Path().moveTo(29.5, 57.5).lineTo(34.5, 57.5)), PS(4)]),
      group('filamen', [path(filament), WS(3, 100)], { o: kf([[0, 35], [30, 100], [OP, 35]]) }),
    ]),
  ]);
};

const music = () => {
  const bars: [number, number[]][] = [
    [14, [34, 78, 100, 52, 34]], [26, [72, 40, 70, 100, 72]], [38, [48, 100, 36, 76, 48]], [50, [86, 50, 94, 38, 86]],
  ];
  const times = [0, 15, 30, 45, OP];
  return lottie('music', [
    layer(1, 'batang', bars.map(([x, h], k) => group(`batang ${k + 1}`, [rect(x, 32, 8, 40, 4), k % 2 ? GF() : PF()], {
      a: [x, 52], s: kf(times.map((t, j): Frame => [t, [100, h[j]]])),
    }))),
  ]);
};

const feed = () => {
  const bowl = new Path().moveTo(10, 34).lineTo(54, 34)
    .curveTo(54, 46, 44, 54, 32, 54).curveTo(20, 54, 10, 46, 10, 34).close();
  const grain = (x: number, t0: number) => group(`biji ${x}`, [ellipse(x, 8, 6.4), WF()], {
    a: [x, 8],
    // segmen berpanjang nol membuat lottie-web menghasilkan NaN: akhiri dengan keyframe 'hold', bukan ease ke titik sama
    p: kf([[0, [x, 8], 'hold'], [t0, [x, 8]], [t0 + 24, [x, 30], 'hold'], [OP, [x, 30]]], { spatial: true }),
    o: kf([[0, 0, 'hold'], [t0, 100], [t0 + 14, 100], [t0 + 24, 0], [OP, 0]]),
  });
  return lottie('feed', [
    layer(1, 'biji jatuh', [grain(22, 4), grain(32, 20), grain(42, 36)]),
    layer(2, 'mangkuk', [
      group('timbunan', [ellipse(24, 31, 6.4), ellipse(32, 29.5, 6.4), ellipse(40, 31, 6.4), WF()]),
      group('badan', [path(bowl), PS(5)]),
      group('alas', [path(new Path().moveTo(24, 59).lineTo(40, 59)), PS(4, 70)]),
    ]),
  ]);
};

const camera = () => {
  const top = new Path().moveTo(21, 20).lineTo(25, 13).lineTo(39, 13).lineTo(43, 20);
  return lottie('camera', [
    layer(1, 'lampu', [group('indikator', [ellipse(48, 27, 5), WF()], { o: kf([[0, 100], [15, 100], [30, 25], [45, 100], [OP, 100]]) })]),
    layer(2, 'lensa', [
      group('pupil', [ellipse(32, 36, 9), GF()], { a: [32, 36], s: kf([[0, [100, 100]], [30, [62, 62]], [OP, [100, 100]]]) }),
      group('cincin', [ellipse(32, 36, 18), PS(4.5)]),
    ]),
    layer(3, 'badan', [group('bodi', [rect(32, 36, 48, 32, 7), PS(5)]), group('bonggol', [path(top), PS(5)])]),
  ]);
};

export const animations = { thermo, droplet, bulb, music, feed, camera };

export function buildAll() {
  return Object.fromEntries(Object.entries(animations).map(([name, make]) => [name, make()]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new URL('../src/assets/lottie/', import.meta.url);
  mkdirSync(out, { recursive: true });
  for (const [name, data] of Object.entries(buildAll())) {
    const json = JSON.stringify(data);
    writeFileSync(new URL(`${name}.json`, out), json + '\n');
    console.log(name.padEnd(8), `${json.length} B`);
  }
}
