/**
 * Panduan suhu menurut umur ayam, tanda ayam sakit, dan tips perawatan. Murni, tanpa DOM.
 */
export interface AgeGroup {
  id: string; label: string; tempMin: number; tempMax: number; humMin: number; humMax: number; note: string;
}

const hum = { humMin: 60, humMax: 70 };

export const AGE_GROUPS: AgeGroup[] = [
  { id: 'minggu1', label: 'Umur 1 minggu (DOC)', tempMin: 32, tempMax: 35, ...hum, note: 'Anak ayam masih butuh banyak kehangatan. Pakai lampu pemanas.' },
  { id: 'minggu2', label: 'Umur 2 minggu', tempMin: 29, tempMax: 32, ...hum, note: 'Kurangi pemanas pelan-pelan.' },
  { id: 'minggu3', label: 'Umur 3 minggu', tempMin: 26, tempMax: 29, ...hum, note: 'Bulu mulai tumbuh, ayam lebih tahan dingin.' },
  { id: 'minggu4', label: 'Umur 4 minggu', tempMin: 23, tempMax: 26, ...hum, note: 'Pemanas biasanya sudah bisa dimatikan.' },
  { id: 'remaja', label: 'Umur 5–18 minggu', tempMin: 21, tempMax: 26, ...hum, note: 'Jaga kandang sejuk dan kering.' },
  { id: 'dewasa', label: 'Ayam dewasa / petelur', tempMin: 20, tempMax: 28, ...hum, note: 'Ayam dewasa tahan dingin, tapi mudah stres kalau panas.' },
];

const GROWN = new Set(['remaja', 'dewasa']);

export interface TempAdvice { status: 'pas' | 'dingin' | 'panas' | 'unknown'; text: string }

export function tempAdvice(groupId: string, tempC: number | null): TempAdvice {
  const g = AGE_GROUPS.find((x) => x.id === groupId);
  if (!g || tempC == null || !Number.isFinite(tempC)) return { status: 'unknown', text: 'Belum ada data suhu.' };
  if (tempC < g.tempMin) {
    // ayam besar tidak perlu lampu pemanas; cukup lindungi dari angin dan alas basah
    return GROWN.has(g.id)
      ? { status: 'dingin', text: 'Agak dingin. Tutup tirai dari angin dan pastikan alas kandang kering.' }
      : { status: 'dingin', text: 'Terlalu dingin. Nyalakan lampu pemanas dan tutup tirai dari angin.' };
  }
  if (tempC > g.tempMax) return { status: 'panas', text: 'Terlalu panas. Buka ventilasi, beri air minum dingin, semprot air di atap.' };
  return { status: 'pas', text: 'Suhu sudah pas untuk umur ini.' };
}

export const SICK_SIGNS: { title: string; detail: string }[] = [
  { title: 'Lesu dan menyendiri', detail: 'Ayam diam, duduk sendiri, tidak mau bergerak bersama yang lain.' },
  { title: 'Nafsu makan dan minum turun', detail: 'Pakan dan air minum banyak sisa dari biasanya.' },
  { title: 'Bulu kusam dan mengembang', detail: 'Bulu tidak mengilap, berdiri, dan ayam terlihat meringkuk.' },
  { title: 'Mata berair atau bengkak', detail: 'Mata basah, lengket, atau wajah terlihat bengkak.' },
  { title: 'Napas ngorok atau mangap', detail: 'Ayam bersuara saat bernapas, bersin, atau membuka paruh untuk bernapas.' },
  { title: 'Kotoran encer atau berwarna', detail: 'Kotoran encer, hijau, putih, atau ada darah.' },
  { title: 'Jengger pucat atau kebiruan', detail: 'Jengger yang sehat berwarna merah segar.' },
  { title: 'Telur turun mendadak', detail: 'Jumlah telur tiba-tiba berkurang banyak tanpa sebab yang jelas.' },
];

export const SICK_ACTIONS: string[] = [
  'Pisahkan ayam yang sakit dari yang sehat.',
  'Beri air minum bersih dan vitamin.',
  'Bersihkan kandang dan ganti alas yang basah.',
  'Hubungi mantri atau dokter hewan bila banyak ayam yang sakit atau ada yang mati mendadak.',
];

export const CARE_TIPS: { title: string; detail: string }[] = [
  { title: 'Air minum bersih selalu ada', detail: 'Ganti air setiap hari dan cuci tempat minum.' },
  { title: 'Pakan sesuai umur dan teratur', detail: 'Beri pakan yang cocok dengan umur ayam, di waktu yang sama setiap hari.' },
  { title: 'Kandang kering, alas diganti', detail: 'Alas yang basah bikin ayam gampang sakit. Ganti kalau lembap atau bau.' },
  { title: 'Ventilasi cukup, tanpa angin kencang', detail: 'Udara harus mengalir, tapi jangan sampai angin langsung mengenai ayam.' },
  { title: 'Vaksin sesuai jadwal', detail: 'Vaksin ND (tetelo) dan Gumboro sesuai jadwal dari mantri atau dokter hewan.' },
  { title: 'Cuci tangan dan batasi tamu', detail: 'Cuci tangan sebelum dan sesudah masuk kandang. Jangan sembarang orang masuk.' },
];
