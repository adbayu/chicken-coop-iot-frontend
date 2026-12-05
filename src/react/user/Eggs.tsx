import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type Dashboard, type EggLog, type FlockEvent, type FlockKind } from '../../api.ts';
import { buildEggReport, dateLabel, shortDateLabel, downloadEggReport, feedPerBird, layingRate, localDate, localMonth, monthLabel, monthRange, parseCount, parseKg, percent, summarize } from '../../egg-report.ts';
import { Empty, Icon, SectionHeading } from './ui.tsx';
import { ShareMenu, shareFile } from './Share.tsx';
import { eggDayText, eggMonthText } from '../../share-text.ts';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const when = (iso: string) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
// catatan orang lain ikut muncul tanpa perlu muat ulang halaman
const REFRESH_MS = 15_000;

interface Draft { date: string; eggCount: string; note: string; feedKg: string; eggKg: string; version: number | null }
const kgText = (v: number | null) => (v == null ? '' : String(v));
const toDraft = (date: string, log?: EggLog): Draft => ({
  date, eggCount: log ? String(log.eggCount) : '', note: log?.note ?? '', feedKg: kgText(log?.feedKg ?? null), eggKg: kgText(log?.eggKg ?? null), version: log?.version ?? null,
});
const KINDS: [FlockKind, string][] = [['mati', 'Ayam mati'], ['afkir', 'Afkir (dikeluarkan)'], ['tambah', 'Ayam tambahan']];
const KIND_SHORT: Record<FlockKind, string> = { mati: 'mati', afkir: 'afkir', tambah: 'tambahan' };
const fmt = (n: number | null, digits = 0) => (n == null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: digits }));

export function Eggs({ coopId, dashboard, notify, reloadDashboard }: {
  coopId: string; dashboard: Dashboard; notify: (text: string) => void; reloadDashboard: () => Promise<void>;
}) {
  const today = localDate();
  const [month, setMonth] = useState(localMonth());
  const [logs, setLogs] = useState<EggLog[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft>(toDraft(today));
  const [events, setEvents] = useState<FlockEvent[]>([]);
  const [mutation, setMutation] = useState({ date: today, kind: 'mati' as FlockKind, count: '', note: '' });
  const [mutationMessage, setMutationMessage] = useState('');
  const [savingMutation, setSavingMutation] = useState(false);
  const [formMessage, setFormMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [flock, setFlock] = useState(String(dashboard.coop.flockCount));
  const [flockMessage, setFlockMessage] = useState('');
  const [savingFlock, setSavingFlock] = useState(false);
  const [exporting, setExporting] = useState(false);
  const flockCount = dashboard.coop.flockCount;

  const load = useCallback(async () => {
    const { from, to } = monthRange(month);
    try {
      const [eggs, flockEvents] = await Promise.all([api.eggs(coopId, from, to), api.flockEvents(coopId, from, to)]);
      setLogs(eggs.logs);
      setEvents(flockEvents.events);
      setLoadError('');
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, [coopId, month]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  // jumlah ayam di server berubah (mis. diubah orang lain): tampilkan angka terbaru
  useEffect(() => { setFlock(String(flockCount)); }, [flockCount]);

  /** Isi formulir dari catatan tanggal itu (bila ada) beserta versinya, untuk deteksi tabrakan saat simpan. */
  const pick = async (date: string) => {
    let found = logs?.find((log) => log.date === date);
    if (!found && date.slice(0, 7) !== month) {
      try { found = (await api.eggs(coopId, date, date)).logs[0]; } catch { /* tetap kosong */ }
    }
    setDraft(toDraft(date, found));
    setFormMessage(found ? `Mengubah catatan ${dateLabel(date)} (terakhir oleh ${found.updatedBy ?? 'pengguna'}, ${when(found.updatedAt)}).` : '');
  };

  // pertama kali data bulan ini datang: siapkan formulir untuk hari ini
  const [primed, setPrimed] = useState(false);
  useEffect(() => {
    if (logs && !primed) { setPrimed(true); void pick(draft.date); }
  }, [logs]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    let eggCount: number;
    let feedKg: number | null;
    let eggKg: number | null;
    try {
      eggCount = parseCount(draft.eggCount, 'Jumlah telur');
      feedKg = parseKg(draft.feedKg, 'Pakan');
      eggKg = parseKg(draft.eggKg, 'Berat telur');
    } catch (error) { setFormMessage(errorText(error)); return; }
    setSaving(true);
    setFormMessage('Menyimpan…');
    try {
      const { log } = await api.saveEggs(coopId, draft.date, { eggCount, note: draft.note, feedKg, eggKg, version: draft.version });
      setDraft(toDraft(log.date, log));
      setFormMessage('');
      notify(`Catatan ${dateLabel(log.date)} disimpan: ${log.eggCount} butir.`);
      await load();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // orang lain menyimpan lebih dulu: tampilkan data terbaru, jangan timpa diam-diam
        const fresh = (await api.eggs(coopId, draft.date, draft.date).catch(() => ({ logs: [] as EggLog[] }))).logs[0];
        setDraft(fresh ? toDraft(draft.date, fresh) : { ...draft, version: null });
        setFormMessage(`${error.message} Angka di formulir sudah diganti dengan data terbaru.`);
        void load();
      } else {
        setFormMessage(errorText(error));
      }
    }
    setSaving(false);
  };

  const remove = async (log: EggLog) => {
    if (!window.confirm(`Hapus catatan ${dateLabel(log.date)} (${log.eggCount} butir)?`)) return;
    try {
      await api.deleteEggs(coopId, log.date, log.version);
      notify('Catatan dihapus.');
      if (draft.date === log.date) setDraft(toDraft(log.date));
    } catch (error) {
      notify(errorText(error));
    }
    await load();
  };

  const saveFlock = async (event: FormEvent) => {
    event.preventDefault();
    let next: number;
    try { next = parseCount(flock, 'Jumlah ayam', 100_000); } catch (error) { setFlockMessage(errorText(error)); return; }
    if (next === flockCount) { setFlockMessage('Jumlah ayam tidak berubah.'); return; }
    setSavingFlock(true);
    setFlockMessage('Menyimpan…');
    try {
      await api.setFlock(coopId, next, flockCount);
      setFlockMessage('');
      notify(`Jumlah ayam diperbarui menjadi ${next} ekor.`);
    } catch (error) {
      setFlockMessage(errorText(error));
    }
    await reloadDashboard();
    setSavingFlock(false);
  };

  /** Catat ayam mati/afkir/tambahan; jumlah ayam ikut berubah di server. */
  const saveMutation = async (event: FormEvent) => {
    event.preventDefault();
    let count: number;
    try { count = parseCount(mutation.count, 'Jumlah', 100_000); } catch (error) { setMutationMessage(errorText(error)); return; }
    if (count < 1) { setMutationMessage('Jumlah minimal 1 ekor.'); return; }
    setSavingMutation(true);
    setMutationMessage('Menyimpan…');
    try {
      const { event: saved } = await api.addFlockEvent(coopId, { date: mutation.date, kind: mutation.kind, count, note: mutation.note, expected: flockCount });
      setMutation({ ...mutation, count: '', note: '' });
      setMutationMessage('');
      notify(`${count} ekor ${KIND_SHORT[saved.kind]} dicatat. Ayam sekarang ${saved.flockAfter} ekor.`);
      await load();
    } catch (error) {
      setMutationMessage(error instanceof ApiError && error.status === 409 ? `${error.message}` : errorText(error));
    }
    await reloadDashboard();
    setSavingMutation(false);
  };

  const exportPdf = async () => {
    setExporting(true);
    try {
      const { from, to } = monthRange(month);
      await downloadEggReport(dashboard.coop.name, month, (await api.eggs(coopId, from, to)).logs);
    } catch (error) {
      notify(`PDF gagal dibuat: ${errorText(error)}`);
    }
    setExporting(false);
  };

  const sharePdf = async () => {
    setExporting(true);
    try {
      const { from, to } = monthRange(month);
      const monthLogs = (await api.eggs(coopId, from, to)).logs;
      const report = await buildEggReport(dashboard.coop.name, month, monthLogs);
      const file = new File([report.blob], report.filename, { type: 'application/pdf' });
      await shareFile(file, `Laporan telur ${monthLabel(month)}`, eggMonthText(dashboard.coop.name, month, monthLogs), report.save, notify);
    } catch (error) {
      notify(`PDF gagal dibagikan: ${errorText(error)}`);
    }
    setExporting(false);
  };
  const monthText = async () => {
    const { from, to } = monthRange(month);
    return eggMonthText(dashboard.coop.name, month, (await api.eggs(coopId, from, to)).logs);
  };
  const savedToday = logs?.find((log) => log.date === draft.date && log.version === draft.version);

  const sum = summarize(logs ?? []);
  const editing = draft.version !== null;

  return <div className="page-stack egg-page">
    <div className="egg-top">
      <section className="surface-card egg-entry-card"><SectionHeading title={editing ? 'Ubah catatan harian' : 'Catatan harian'} detail="Telur yang dipanen dan pakan yang diberikan pada tanggal tersebut." />
        <form className="profile-form egg-form" onSubmit={save}>
          <div className="form-field"><label htmlFor="egg-date">Tanggal</label><input id="egg-date" type="date" max={today} value={draft.date} required onChange={(e) => { if (e.target.value) void pick(e.target.value); }} /></div>
          <div className="form-field"><label htmlFor="egg-count">Jumlah telur (butir)</label><input id="egg-count" type="number" inputMode="numeric" min={0} max={1000000} step={1} required value={draft.eggCount} placeholder="mis. 24" onChange={(e) => setDraft({ ...draft, eggCount: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="egg-feed">Pakan diberikan (kg, opsional)</label><input id="egg-feed" type="text" inputMode="decimal" value={draft.feedKg} placeholder="mis. 13,5" onChange={(e) => setDraft({ ...draft, feedKg: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="egg-kg">Berat telur (kg, opsional)</label><input id="egg-kg" type="text" inputMode="decimal" value={draft.eggKg} placeholder="mis. 5,8" onChange={(e) => setDraft({ ...draft, eggKg: e.target.value })} /></div>
          <div className="form-field form-field-full"><label htmlFor="egg-note">Catatan (opsional)</label><input id="egg-note" type="text" maxLength={200} value={draft.note} placeholder="mis. 2 telur retak" onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></div>
          <p className="form-message" role="status" aria-live="polite">{formMessage}</p>
          <div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan catatan'}</button>
            {editing && <button className="secondary-button" type="button" onClick={() => void pick(today)}>Catat hari ini</button>}
            {savedToday && <ShareMenu title={`Bagikan catatan ${dateLabel(savedToday.date)}`} getText={() => eggDayText(dashboard.coop.name, savedToday)} notify={notify} />}</div>
        </form>
      </section>
      <section className="surface-card egg-flock-card"><SectionHeading title="Populasi ayam" detail={`Sekarang ${flockCount.toLocaleString('id-ID')} ekor. Catat ayam mati, afkir, atau tambahan; jumlahnya ikut menyesuaikan.`} />
        <form className="profile-form egg-form" onSubmit={saveMutation}>
          <div className="form-field"><label htmlFor="mut-kind">Jenis</label><select id="mut-kind" value={mutation.kind} onChange={(e) => setMutation({ ...mutation, kind: e.target.value as FlockKind })}>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></div>
          <div className="form-field"><label htmlFor="mut-count">Jumlah (ekor)</label><input id="mut-count" type="number" inputMode="numeric" min={1} max={100000} step={1} required value={mutation.count} placeholder="mis. 2" onChange={(e) => setMutation({ ...mutation, count: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="mut-date">Tanggal</label><input id="mut-date" type="date" max={today} required value={mutation.date} onChange={(e) => e.target.value && setMutation({ ...mutation, date: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="mut-note">Keterangan</label><input id="mut-note" type="text" maxLength={200} value={mutation.note} placeholder="mis. lemas, dijual" onChange={(e) => setMutation({ ...mutation, note: e.target.value })} /></div>
          <p className="form-message" role="status" aria-live="polite">{mutationMessage}</p>
          <div className="form-actions"><button className="primary-button" type="submit" disabled={savingMutation}>{savingMutation ? 'Menyimpan…' : 'Catat'}</button></div>
        </form>
        {events.length > 0 && <ul className="flock-events">{events.slice(0, 5).map((e) => <li key={e.id}>
          <span className={`flock-kind is-${e.kind}`}>{e.kind === 'tambah' ? '+' : '−'}{e.count}</span>
          <span><strong>{KIND_SHORT[e.kind][0].toUpperCase() + KIND_SHORT[e.kind].slice(1)}{e.note ? ` · ${e.note}` : ''}</strong><small>{dateLabel(e.date)} · {e.createdBy ?? '—'} · sisa {e.flockAfter}</small></span>
        </li>)}</ul>}
        <details className="flock-fix"><summary>Koreksi jumlah ayam langsung</summary>
          <form className="profile-form egg-form egg-flock-form" onSubmit={saveFlock}>
            <div className="form-field form-field-full"><label htmlFor="flock-count">Ayam di kandang (ekor)</label><input id="flock-count" type="number" inputMode="numeric" min={0} max={100000} step={1} required value={flock} onChange={(e) => setFlock(e.target.value)} /></div>
            <p className="form-message" role="status" aria-live="polite">{flockMessage}</p>
            <div className="form-actions"><button className="secondary-button" type="submit" disabled={savingFlock}>{savingFlock ? 'Menyimpan…' : 'Simpan jumlah ayam'}</button></div>
          </form>
        </details>
      </section>
    </div>

    <section className="surface-card egg-history-card">
      <div className="egg-history-head"><SectionHeading title="Riwayat telur" detail={monthLabel(month)} />
        <div className="egg-history-tools">
          <label className="sr-only" htmlFor="egg-month">Bulan</label>
          <input id="egg-month" type="month" max={localMonth()} value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value); }} />
          <ShareMenu label="Bagikan rekap" title={`Bagikan rekap ${monthLabel(month)}`} getText={monthText} notify={notify} />
          <button className="secondary-button egg-export" type="button" onClick={() => void sharePdf()} disabled={exporting || !logs}><Icon name="share" />Bagikan PDF</button>
          <button className="secondary-button egg-export" type="button" onClick={() => void exportPdf()} disabled={exporting || !logs}><Icon name="download" />{exporting ? 'Membuat PDF…' : 'Export PDF'}</button>
        </div>
      </div>
      <div className="egg-stats">
        <div><small>Total telur</small><strong>{sum.total.toLocaleString('id-ID')}</strong><span>butir</span></div>
        <div><small>Rata-rata</small><strong>{sum.average == null ? '—' : sum.average.toLocaleString('id-ID', { maximumFractionDigits: 1 })}</strong><span>butir/hari</span></div>
        <div><small>Produksi</small><strong>{percent(sum.rate)}</strong><span>rata-rata harian</span></div>
        <div><small>Pakan</small><strong>{fmt(sum.feedPerBird)}</strong><span>{sum.feedKg == null ? 'g/ekor/hari' : `g/ekor/hari · total ${fmt(sum.feedKg, 1)} kg`}</span></div>
        <div><small>FCR</small><strong>{fmt(sum.fcr, 2)}</strong><span>kg pakan / kg telur</span></div>
      </div>
      {loadError && <p className="form-message" role="alert">{loadError}</p>}
      {!logs ? <Empty icon="info" title="Memuat catatan" detail="Mengambil catatan telur…" />
        : !logs.length ? <Empty icon="egg" title="Belum ada catatan" detail={`Belum ada catatan telur pada ${monthLabel(month)}.`} />
          : <div className="egg-table-wrap"><table className="egg-table">
            <thead><tr><th scope="col">Tanggal</th><th scope="col" className="is-num">Telur</th><th scope="col" className="is-num">Ayam</th><th scope="col" className="is-num">Produksi</th><th scope="col" className="is-num">Pakan</th><th scope="col">Catatan</th><th scope="col"><span className="sr-only">Aksi</span></th></tr></thead>
            <tbody>{logs.map((log) => <tr key={log.date} className={log.date === draft.date && editing ? 'is-editing' : undefined}>
              <td><strong>{shortDateLabel(log.date)}</strong><small>{log.updatedBy ?? '—'} · {when(log.updatedAt)}</small></td>
              <td className="is-num">{log.eggCount.toLocaleString('id-ID')}</td>
              <td className="is-num">{log.flockCount.toLocaleString('id-ID')}</td>
              <td className="is-num">{percent(layingRate(log))}</td>
              <td className="is-num">{log.feedKg == null ? '—' : <>{fmt(log.feedKg, 2)} kg<small>{fmt(feedPerBird(log))} g/ekor</small></>}</td>
              <td className="egg-note">{log.note || '—'}</td>
              <td className="egg-actions"><button className="icon-action" type="button" aria-label={`Ubah catatan ${dateLabel(log.date)}`} onClick={() => { void pick(log.date); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon name="edit" /></button>
                <button className="icon-action is-danger" type="button" aria-label={`Hapus catatan ${dateLabel(log.date)}`} onClick={() => void remove(log)}><Icon name="trash" /></button></td>
            </tr>)}</tbody>
          </table></div>}
    </section>
  </div>;
}
