/** Logika murni catatan telur + pembuat PDF (jsPDF dimuat hanya saat tombol export ditekan). */
import type { EggLog } from './api.ts';

const pad = (n: number) => String(n).padStart(2, '0');
/** Tanggal kalender lokal pengguna, YYYY-MM-DD. */
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localMonth = (d = new Date()) => localDate(d).slice(0, 7);

/** Rentang tanggal satu bulan (YYYY-MM) untuk query. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${pad(new Date(y, m, 0).getDate())}` };
}

export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
export const dateLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** Produksi harian (hen-day) dalam persen; null bila jumlah ayam 0. */
export const layingRate = (log: Pick<EggLog, 'eggCount' | 'flockCount'>) =>
  (log.flockCount > 0 ? (log.eggCount / log.flockCount) * 100 : null);
export const percent = (value: number | null) => (value == null ? '—' : `${value.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`);

export function summarize(logs: EggLog[]) {
  const total = logs.reduce((sum, log) => sum + log.eggCount, 0);
  const rates = logs.map(layingRate).filter((r): r is number => r != null);
  return {
    days: logs.length,
    total,
    average: logs.length ? total / logs.length : null,
    rate: rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null,
  };
}

/** Jumlah telur wajib bilangan bulat 0..1.000.000. */
export function parseCount(value: string, label: string, max = 1_000_000): number {
  const n = value.trim() === '' ? NaN : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new Error(`${label} harus angka bulat 0 sampai ${max.toLocaleString('id-ID')}.`);
  return n;
}

/** Buat PDF laporan bulanan; hasilnya bisa diunduh atau dibagikan sebagai file. */
export async function buildEggReport(coopName: string, month: string, logs: EggLog[]) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const rows = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const sum = summarize(rows);
  const number = (n: number | null, digits = 0) => (n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: digits }));

  doc.setFont('helvetica', 'bold').setFontSize(16).text('Laporan Telur Harian', 14, 18);
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90);
  doc.text(`${coopName} · ${monthLabel(month)}`, 14, 25);
  doc.text(`Dicetak ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} · Smart Poultry`, 14, 30);

  autoTable(doc, {
    startY: 36,
    head: [['Tanggal', 'Telur', 'Ayam', 'Produksi', 'Catatan', 'Dicatat oleh']],
    body: rows.map((log) => [dateLabel(log.date), number(log.eggCount), number(log.flockCount), percent(layingRate(log)), log.note || '—', log.updatedBy ?? '—']),
    foot: [['Total / rata-rata', number(sum.total), '', percent(sum.rate), `${sum.days} hari tercatat · rata-rata ${number(sum.average, 1)} butir/hari`, '']],
    styles: { fontSize: 9, cellPadding: 2.2 },
    headStyles: { fillColor: [0, 107, 53] },
    footStyles: { fillColor: [232, 242, 235], textColor: 30 },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { cellWidth: 52 } },
  });
  if (!rows.length) doc.setFontSize(10).text('Belum ada catatan telur pada bulan ini.', 14, 52);
  const slug = coopName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kandang';
  const filename = `laporan-telur-${slug}-${month}.pdf`;
  return { filename, blob: doc.output('blob'), save: () => doc.save(filename) };
}

export async function downloadEggReport(coopName: string, month: string, logs: EggLog[]) {
  (await buildEggReport(coopName, month, logs)).save();
}
