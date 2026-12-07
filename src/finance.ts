/**
 * Catatan biaya & hasil jual untuk menghitung HPP (harga pokok per ekor). Murni, tanpa DOM.
 */
export type FinanceKind = 'biaya' | 'jual';

export interface FinanceEntry {
  id: number;
  date: string;  // YYYY-MM-DD
  kind: FinanceKind;
  category: string;
  qty: number | null;
  amount: number;
  note: string;
  createdAt: string;
  createdBy: string | null;
}

export const COST_CATEGORIES: { id: string; label: string }[] = [
  { id: 'bibit', label: 'Bibit / DOC' },
  { id: 'pakan', label: 'Pakan' },
  { id: 'obat', label: 'Obat & vitamin' },
  { id: 'listrik', label: 'Listrik & air' },
  { id: 'tenaga', label: 'Upah tenaga' },
  { id: 'lain', label: 'Lain-lain' },
];

export const SALE_CATEGORY = { id: 'ayam', label: 'Jual ayam' };

/** 1250000 -> "Rp 1.250.000"; negatif -> "−Rp 50.000"; kosong -> "—". */
export function rupiah(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 && Math.round(n) !== 0 ? '−' : ''}Rp ${abs}`;
}

/** Terima '1.250.000', '1250000', 'Rp 1.250.000', 'Rp 75.000,-', '1,5jt', '200rb', '1.250rb'. Kosong/salah/≤0 -> null. */
export function parseRupiah(text: string): number | null {
  // ',-' di belakang = gaya tulis harga ("Rp 75.000,-")
  let s = text.toLowerCase().replace(/rp\.?/g, '').replace(/\s+/g, '').replace(/,-$/, '');
  if (!s) return null;
  let mult = 1;
  const m = s.match(/^(.*?)(jt|juta|rb|ribu|k)$/);
  if (m) {
    s = m[1];
    mult = m[2] === 'jt' || m[2] === 'juta' ? 1_000_000 : 1_000;
    // '1.250rb' = 1.250 ribu (titik pemisah ribuan); '1,5jt' / '1.5jt' = desimal
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
  } else {
    if (!/^\d+([.,]\d{3})*$/.test(s)) return null;
    s = s.replace(/[.,]/g, '');
  }
  const v = Math.round(Number(s) * mult);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export interface FinanceSummary {
  biaya: number; jual: number; untung: number; ekorJual: number;
  perCategory: Record<string, number>;
}

export function summarize(entries: FinanceEntry[]): FinanceSummary {
  let biaya = 0, jual = 0, ekorJual = 0;
  const perCategory: Record<string, number> = {};
  for (const e of entries) {
    perCategory[e.category] = (perCategory[e.category] ?? 0) + e.amount;
    if (e.kind === 'biaya') biaya += e.amount;
    else { jual += e.amount; ekorJual += e.qty ?? 0; }
  }
  return { biaya, jual, untung: jual - biaya, ekorJual, perCategory };
}

export interface HppResult { perEkor: number | null; hargaRata: number | null; untungPerEkor: number | null }

/** HPP per ekor = total biaya dibagi (ayam terjual + ayam yang masih ada). */
export function hpp({ biaya, jual, ekorJual, flockCount }: { biaya: number; jual: number; ekorJual: number; flockCount: number }): HppResult {
  const denom = ekorJual + flockCount;
  const perEkor = denom > 0 && biaya > 0 ? Math.round(biaya / denom) : null;
  const hargaRata = ekorJual > 0 ? Math.round(jual / ekorJual) : null;
  const untungPerEkor = perEkor != null && hargaRata != null ? hargaRata - perEkor : null;
  return { perEkor, hargaRata, untungPerEkor };
}

export function untungStatus(untung: number): 'untung' | 'rugi' | 'impas' {
  return untung > 0 ? 'untung' : untung < 0 ? 'rugi' : 'impas';
}
