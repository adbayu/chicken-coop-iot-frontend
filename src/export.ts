/** Export tabel ke CSV / PDF dari browser. jsPDF dimuat hanya saat dipakai. */

/** CSV dengan pemisah titik koma (Excel berbahasa Indonesia) dan BOM agar huruf terbaca benar. */
export function toCsv(head: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const text = v == null ? '' : String(v);
    // cegah formula injection saat dibuka di Excel/Sheets
    const safe = /^[=+\-@\t\r]/.test(text) && typeof v === 'string' ? `'${text}` : text;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadCsv = (filename: string, head: string[], rows: (string | number | null)[][]) =>
  downloadBlob(new Blob([toCsv(head, rows)], { type: 'text/csv;charset=utf-8' }), filename);

export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'data';

/** PDF tabel sederhana (A4 lanskap) dengan judul dan subjudul. */
export async function downloadTablePdf(filename: string, title: string, subtitle: string, head: string[], rows: (string | number)[][]) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  doc.setFont('helvetica', 'bold').setFontSize(15).text(title, 14, 16);
  doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(90);
  doc.text(subtitle, 14, 22);
  doc.text(`Dicetak ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} · Smart Poultry`, 14, 27);
  autoTable(doc, {
    startY: 32, head: [head], body: rows.map((r) => r.map(String)),
    styles: { fontSize: 8.5, cellPadding: 1.8 }, headStyles: { fillColor: [0, 107, 53] },
  });
  if (!rows.length) doc.setFontSize(10).text('Tidak ada data untuk filter ini.', 14, 46);
  doc.save(filename);
}
