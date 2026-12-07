import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, type Dashboard, type FinanceList } from '../../api.ts';
import { dateLabel, localDate, localMonth, monthLabel, monthRange, parseCount, shortDateLabel } from '../../egg-report.ts';
import { COST_CATEGORIES, SALE_CATEGORY, hpp, parseRupiah, rupiah, summarize, untungStatus, type FinanceEntry, type FinanceKind } from '../../finance.ts';
import { Empty, Icon, SectionHeading } from './ui.tsx';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
// catatan orang lain ikut muncul tanpa perlu muat ulang halaman
const REFRESH_MS = 15_000;
const MAX_AMOUNT = 10_000_000_000;
const MAX_QTY = 100_000;

/** '2026-12' + (-1) -> '2026-11' */
function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  return localMonth(new Date(y, m - 1 + delta, 1));
}
const categoryLabel = (entry: FinanceEntry) =>
  entry.kind === 'jual' ? SALE_CATEGORY.label : COST_CATEGORIES.find((c) => c.id === entry.category)?.label ?? entry.category;
const ekor = (n: number) => `${n.toLocaleString('id-ID')} ekor`;

interface Draft { date: string; category: string; amount: string; qty: string; price: string; perEkor: boolean; reduceFlock: boolean; note: string }
const emptyDraft = (date: string): Draft => ({ date, category: 'pakan', amount: '', qty: '', price: '', perEkor: true, reduceFlock: true, note: '' });

export function Finance({ coopId, dashboard, notify, reloadDashboard }: {
  coopId: string; dashboard: Dashboard; notify: (text: string) => void; reloadDashboard: () => Promise<void>;
}) {
  const today = localDate();
  const thisMonth = localMonth();
  const flockCount = dashboard.coop.flockCount;
  const [month, setMonth] = useState(thisMonth);
  // hasil ditandai bulannya: ringkasan bulan hanya dipakai bila cocok dengan bulan yang dipilih
  const [list, setList] = useState<{ month: string; data: FinanceList } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [listError, setListError] = useState('');
  const [deleting, setDeleting] = useState<number | null>(null);
  const latest = useRef(0);
  const [kind, setKind] = useState<FinanceKind>('biaya');
  const [draft, setDraft] = useState<Draft>(emptyDraft(today));
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { from, to } = monthRange(month);
    // balasan yang datang terlambat (bulan lain / permintaan lama) dibuang
    const ticket = ++latest.current;
    try {
      const data = await api.finance(coopId, from, to);
      if (ticket !== latest.current) return;
      setList({ month, data });
      setLoadError('');
    } catch (error) {
      if (ticket === latest.current) setLoadError(errorText(error));
    }
  }, [coopId, month]);

  useEffect(() => {
    setLoadError('');
    setListError('');
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const set = (patch: Partial<Draft>) => { setDraft({ ...draft, ...patch }); setFormError(''); };

  // angka hasil ketikan, untuk pratinjau "= Rp …" dan untuk disimpan
  const amountValue = parseRupiah(draft.amount);
  const qtyValue = /^\d+$/.test(draft.qty.trim()) ? Number(draft.qty.trim()) : null;
  const priceValue = parseRupiah(draft.price);
  const saleTotal = priceValue == null ? null : draft.perEkor ? (qtyValue ? qtyValue * priceValue : null) : priceValue;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    let body: Parameters<typeof api.addFinance>[1];
    try {
      if (kind === 'biaya') {
        if (amountValue == null) throw new Error('Isi jumlah uang dengan angka, mis. 150.000.');
        if (amountValue > MAX_AMOUNT) throw new Error('Jumlah uang terlalu besar.');
        const qty = draft.category === 'bibit' && draft.qty.trim() ? parseCount(draft.qty, 'Jumlah ekor', MAX_QTY) : null;
        body = { date: draft.date, kind, category: draft.category, amount: amountValue, note: draft.note.trim(), ...(qty ? { qty } : {}) };
      } else {
        const qty = parseCount(draft.qty, 'Jumlah ekor', MAX_QTY);
        if (qty < 1) throw new Error('Jumlah ayam yang dijual minimal 1 ekor.');
        if (priceValue == null) throw new Error(draft.perEkor ? 'Isi harga per ekor dengan angka, mis. 75.000.' : 'Isi total uang penjualan dengan angka, mis. 750.000.');
        const amount = draft.perEkor ? qty * priceValue : priceValue;
        if (amount > MAX_AMOUNT) throw new Error('Jumlah uang terlalu besar.');
        if (draft.reduceFlock && qty > flockCount) throw new Error(`Jumlah melebihi ayam di kandang sekarang (${ekor(flockCount)}).`);
        body = { date: draft.date, kind, category: SALE_CATEGORY.id, qty, amount, note: draft.note.trim(),
          ...(draft.reduceFlock ? { reduceFlock: true, expected: flockCount } : {}) };
      }
    } catch (error) { setFormError(errorText(error)); return; }
    setSaving(true);
    setFormError('');
    const flockChanges = body.reduceFlock === true;
    try {
      await api.addFinance(coopId, body);
      notify('Tersimpan');
      setDraft({ ...emptyDraft(draft.date), category: draft.category, perEkor: draft.perEkor, reduceFlock: draft.reduceFlock });
      if (draft.date.slice(0, 7) !== month) setMonth(draft.date.slice(0, 7));
      else await load();
      if (flockChanges) await reloadDashboard();
    } catch (error) {
      // 409: jumlah ayam baru diubah orang lain -> pesan server apa adanya, lalu ambil angka terbaru
      setFormError(errorText(error));
      if (error instanceof ApiError && error.status === 409) await reloadDashboard();
    }
    setSaving(false);
  };

  const remove = async (entry: FinanceEntry) => {
    const what = `${categoryLabel(entry)} ${rupiah(entry.amount)} (${dateLabel(entry.date)})`;
    const extra = entry.kind === 'jual' ? '\nJumlah ayam di kandang tidak ikut kembali.' : '';
    if (deleting !== null || !window.confirm(`Hapus catatan ${what}?${extra}`)) return;
    setDeleting(entry.id);
    setListError('');
    try {
      await api.deleteFinance(coopId, entry.id);
      notify('Catatan dihapus.');
    } catch (error) {
      setListError(`Gagal menghapus: ${errorText(error)}`);
    }
    await load();
    setDeleting(null);
  };

  const monthData = list?.month === month ? list.data : null;
  const entries = monthData?.entries ?? [];
  const sum = summarize(entries);
  const status = untungStatus(sum.untung);
  // total seumur kandang: boleh tetap dari muatan bulan sebelumnya selama bulan baru dimuat
  const totals = list?.data.totals ?? { biaya: 0, jual: 0, ekorJual: 0, bibit: 0 };
  const per = hpp({ ...totals, flockCount });
  const lossPerEkor = per.untungPerEkor != null && per.untungPerEkor < 0;
  // tanpa biaya bibit, modal per ekor terlalu kecil: jangan tampilkan "untung" hijau yang menyesatkan
  const noBibit = list != null && totals.bibit === 0;
  const perEkorTone = per.untungPerEkor == null || per.untungPerEkor === 0 || noBibit ? undefined : lossPerEkor ? 'is-rugi' : 'is-untung';
  const emptyMonth = monthData != null && entries.length === 0;

  return <div className="page-stack finance-page">
    <div className="finance-month" role="group" aria-label="Pilih bulan">
      <button className="secondary-button finance-month-step" type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Bulan sebelumnya">‹</button>
      <strong aria-live="polite">{monthLabel(month)}</strong>
      <button className="secondary-button finance-month-step" type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Bulan berikutnya">›</button>
    </div>
    {loadError && <p className="form-message" role="alert">{loadError}</p>}

    <div className="finance-top">
      <section className="surface-card finance-summary"><SectionHeading title={month === thisMonth ? 'Bulan ini' : monthLabel(month)} detail={`Uang keluar dan masuk pada ${monthLabel(month)}.`} />
        <dl className="finance-lines">
          <div><dt>Biaya</dt><dd>{rupiah(monthData ? sum.biaya : null)}</dd></div>
          <div><dt>Hasil jual</dt><dd>{rupiah(monthData ? sum.jual : null)}{monthData && sum.ekorJual > 0 && <small>{ekor(sum.ekorJual)}</small>}</dd></div>
        </dl>
        <p className={`finance-result is-${!monthData ? 'loading' : emptyMonth ? 'empty' : status}`}>
          {!monthData ? <><span>Memuat…</span><strong>—</strong></>
            : emptyMonth ? <span>Belum ada catatan bulan ini</span>
            : status === 'impas' ? <><span>Impas</span><strong>{rupiah(0)}</strong></>
            : <><span>{status === 'untung' ? 'Untung' : 'Rugi'}</span><strong>{rupiah(Math.abs(sum.untung))}</strong></>}
        </p>
      </section>

      <section className="surface-card finance-hpp"><SectionHeading title="Modal per ekor (HPP)" detail="Dihitung dari semua catatan sejak awal." />
        <dl className="finance-lines">
          <div><dt>Modal per ekor (HPP)</dt><dd>{rupiah(per.perEkor)}</dd></div>
          <div><dt>Harga jual rata-rata</dt><dd>{rupiah(per.hargaRata)}</dd></div>
          <div className={perEkorTone}>
            <dt>{lossPerEkor ? 'Rugi per ekor' : 'Untung per ekor'}</dt><dd>{rupiah(per.untungPerEkor == null ? null : Math.abs(per.untungPerEkor))}</dd></div>
        </dl>
        {noBibit && <p className="finance-hint" role="note">Catat juga biaya bibit (DOC) supaya modal per ekor benar.</p>}
        <p className="finance-explain">HPP = semua biaya ÷ jumlah ayam (yang ada + yang sudah dijual).</p>
        <p className="finance-basis">Semua biaya {rupiah(totals.biaya)} · ayam {ekor(flockCount + totals.ekorJual)} ({ekor(flockCount)} ada + {ekor(totals.ekorJual)} dijual)</p>
      </section>
    </div>

    <section className="surface-card finance-entry">
      <div className="finance-kind" role="group" aria-label="Jenis catatan">
        <button type="button" className={kind === 'biaya' ? 'is-active' : undefined} aria-pressed={kind === 'biaya'} onClick={() => { setKind('biaya'); setDraft({ ...draft, qty: '' }); setFormError(''); }}><Icon name="wallet" />Catat biaya</button>
        <button type="button" className={kind === 'jual' ? 'is-active' : undefined} aria-pressed={kind === 'jual'} onClick={() => { setKind('jual'); setDraft({ ...draft, qty: '' }); setFormError(''); }}><Icon name="arrow" />Catat jual ayam</button>
      </div>
      <form className="profile-form finance-form" onSubmit={save} noValidate>
        <div className="form-field"><label htmlFor="fin-date">Tanggal</label><input id="fin-date" type="date" max={today} required value={draft.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></div>
        {kind === 'biaya' ? <>
          <div className="form-field"><label htmlFor="fin-category">Jenis biaya</label>
            <select id="fin-category" value={draft.category} onChange={(e) => set({ category: e.target.value })}>{COST_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
          <div className="form-field form-field-full"><label htmlFor="fin-amount">Jumlah uang (Rp)</label>
            <input id="fin-amount" type="text" inputMode="numeric" autoComplete="off" value={draft.amount} placeholder="mis. 150.000" onChange={(e) => set({ amount: e.target.value })} />
            <span className="finance-preview" aria-live="polite">{amountValue != null ? `= ${rupiah(amountValue)}` : draft.amount.trim() ? 'Tulis angka saja, mis. 150.000 atau 1,5jt' : ''}</span></div>
          {draft.category === 'bibit' && <div className="form-field"><label htmlFor="fin-qty">Jumlah ekor (opsional)</label>
            <input id="fin-qty" type="number" inputMode="numeric" min={1} max={MAX_QTY} step={1} value={draft.qty} placeholder="mis. 50" onChange={(e) => set({ qty: e.target.value })} /></div>}
        </> : <>
          <div className="form-field"><label htmlFor="fin-qty">Jumlah ekor dijual</label>
            <input id="fin-qty" type="number" inputMode="numeric" min={1} max={MAX_QTY} step={1} required value={draft.qty} placeholder="mis. 10" onChange={(e) => set({ qty: e.target.value })} /></div>
          <div className="form-field form-field-full">
            <div className="finance-price-mode" role="group" aria-label="Cara isi harga">
              <button type="button" className={draft.perEkor ? 'is-active' : undefined} aria-pressed={draft.perEkor} onClick={() => set({ perEkor: true })}>Harga per ekor</button>
              <button type="button" className={draft.perEkor ? undefined : 'is-active'} aria-pressed={!draft.perEkor} onClick={() => set({ perEkor: false })}>Total uang</button>
            </div>
            <label htmlFor="fin-price">{draft.perEkor ? 'Harga per ekor (Rp)' : 'Total uang diterima (Rp)'}</label>
            <input id="fin-price" type="text" inputMode="numeric" autoComplete="off" value={draft.price} placeholder={draft.perEkor ? 'mis. 75.000' : 'mis. 750.000'} onChange={(e) => set({ price: e.target.value })} />
            <span className="finance-preview" aria-live="polite">{saleTotal != null
              ? (draft.perEkor ? `Total = ${qtyValue} × ${rupiah(priceValue)} = ${rupiah(saleTotal)}` : `= ${rupiah(saleTotal)}${qtyValue ? ` (${rupiah(Math.round(saleTotal / qtyValue))} per ekor)` : ''}`)
              : priceValue != null ? `= ${rupiah(priceValue)} per ekor` : draft.price.trim() ? 'Tulis angka saja, mis. 75.000' : ''}</span>
          </div>
          <label className="finance-check form-field-full"><input type="checkbox" checked={draft.reduceFlock} onChange={(e) => set({ reduceFlock: e.target.checked })} />
            <span>Kurangi jumlah ayam di kandang<small>Sekarang {ekor(flockCount)}</small></span></label>
          <p className="finance-check-hint form-field-full">Matikan hanya jika ayam sudah dikurangi di Catatan telur.</p>
        </>}
        <div className="form-field form-field-full"><label htmlFor="fin-note">Catatan (opsional)</label><input id="fin-note" type="text" maxLength={200} value={draft.note} placeholder={kind === 'biaya' ? 'mis. pakan 2 karung' : 'mis. dijual ke Pak RT'} onChange={(e) => set({ note: e.target.value })} /></div>
        {formError && <p className="form-message form-field-full" role="alert">{formError}</p>}
        <div className="form-actions"><button className="primary-button finance-save" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : kind === 'biaya' ? 'Simpan biaya' : 'Simpan penjualan'}</button></div>
      </form>
    </section>

    <section className="surface-card finance-history"><SectionHeading title="Daftar catatan" detail={monthLabel(month)} />
      {listError && <p className="form-message finance-list-error" role="alert">{listError}</p>}
      {!monthData ? <Empty icon="info" title="Memuat catatan" detail="Mengambil catatan keuangan…" />
        : !entries.length ? <Empty icon="wallet" title="Belum ada catatan" detail={`Belum ada biaya atau penjualan pada ${monthLabel(month)}.`} />
          : <ul className="finance-list">{entries.map((entry) => <li key={entry.id} className={`is-${entry.kind}`}>
            <span className="finance-list-main">
              <strong>{categoryLabel(entry)}{entry.qty ? ` · ${ekor(entry.qty)}` : ''}</strong>
              <small>{shortDateLabel(entry.date)} · {entry.createdBy ?? '—'}{entry.note ? ` · ${entry.note}` : ''}</small>
            </span>
            <span className="finance-list-amount">{entry.kind === 'biaya' ? '−' : '+'}{rupiah(entry.amount)}</span>
            <button className="icon-action is-danger finance-delete" type="button" aria-label={`Hapus catatan ${categoryLabel(entry)} ${dateLabel(entry.date)}`} disabled={deleting !== null} aria-busy={deleting === entry.id} onClick={() => void remove(entry)}><Icon name="trash" /></button>
          </li>)}</ul>}
    </section>
  </div>;
}
