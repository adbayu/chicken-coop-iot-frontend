import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AdminData } from './AdminApp.tsx';
import { Empty, ErrorBox, Field, Icon } from './ui.tsx';

export type Modal =
  | { type: 'user'; id: string | null }
  | { type: 'coop'; id: string | null }
  | { type: 'members'; id: string }
  | { type: 'device'; id: string | null }
  | { type: 'key'; key: string };

interface Props {
  modal: Modal; data: AdminData; coopId: string;
  close: () => void; save: (open: Modal, form: FormData) => Promise<void>; notify: (text: string) => void;
}

export function ModalView({ modal, data, coopId, close, save, notify }: Props) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const keyInput = useRef<HTMLInputElement>(null);
  const { users, coops, devices } = data;

  useEffect(() => { dialog.current?.querySelector('input')?.focus(); }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await save(modal, form);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(keyInput.current!.value);
      notify('Kunci disalin.');
    } catch {
      keyInput.current?.select();
      notify('Tekan Ctrl+C untuk menyalin.');
    }
  };

  const content = () => {
    if (modal.type === 'key') {
      return {
        title: 'Kunci perangkat',
        body: <><p>Salin sekarang dan masukkan ke firmware ESP32. Kunci ini tidak akan ditampilkan lagi.</p><div className="form-grid"><Field label="API key"><input ref={keyInput} className="mono" id="api-key" readOnly value={modal.key} /></Field></div></>,
      };
    }
    if (modal.type === 'user') {
      const u = users.find((x) => x.id === modal.id);
      return {
        title: u ? 'Ubah pengguna' : 'Tambah pengguna',
        body: <div className="form-grid">
          <Field label="Nama lengkap"><input name="name" maxLength={80} required defaultValue={u?.name} /></Field>
          <Field label="Email"><input type="email" name="email" required defaultValue={u?.email} readOnly={Boolean(u)} /></Field>
          <Field label="Telepon"><input type="tel" name="phone" maxLength={30} defaultValue={u?.phone} /></Field>
          <Field label="Peran"><select name="role" defaultValue={u?.role ?? 'pengguna'}><option value="pengguna">Pengguna</option><option value="admin">Admin</option></select></Field>
          <Field label={u ? 'Kata sandi baru (kosongkan bila tetap)' : 'Kata sandi'}><input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={200} required={!u} /></Field>
        </div>,
      };
    }
    if (modal.type === 'coop') {
      const c = coops.find((x) => x.id === modal.id);
      return {
        title: c ? 'Ubah kandang' : 'Tambah kandang',
        body: <div className="form-grid">
          <Field label="Nama"><input name="name" maxLength={80} required defaultValue={c?.name} /></Field>
          <Field label="Lokasi"><input name="location" maxLength={120} defaultValue={c?.location} /></Field>
          <Field label="Jumlah ayam"><input type="number" name="flockCount" min={0} max={100000} step={1} required defaultValue={c?.flockCount ?? 0} /></Field>
          {c && <Field label="Status"><select name="status" defaultValue={c.status}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></Field>}
        </div>,
      };
    }
    if (modal.type === 'members') {
      const list = users.filter((u) => u.role === 'pengguna');
      return {
        title: `Anggota ${coops.find((c) => c.id === modal.id)?.name ?? 'Tanpa kandang'}`,
        body: list.length
          ? <div className="form-grid">{list.map((u) => <label key={u.id}><input type="checkbox" name="userIds" value={u.id} defaultChecked={u.coopIds.includes(modal.id)} /> {u.name} ({u.email})</label>)}</div>
          : <Empty title="Belum ada pengguna" detail="Daftarkan pengguna terlebih dahulu." icon="users" />,
      };
    }
    const d = devices.find((x) => x.id === modal.id);
    return {
      title: d ? 'Ubah perangkat' : 'Tambah perangkat ESP32',
      body: <div className="form-grid">
        <Field label="Nama"><input name="name" maxLength={80} required defaultValue={d?.name} /></Field>
        <Field label="Kandang"><select name="coopId" required defaultValue={d?.coopId ?? coopId}>{coops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>,
    };
  };

  const { title, body } = content();
  const isKey = modal.type === 'key';

  return <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mt" ref={dialog}>
      <div className="modal-head"><div><h2 id="mt">{title}</h2></div><button className="btn btn--icon btn--ghost" type="button" onClick={close} aria-label="Tutup dialog"><Icon name="x" /></button></div>
      <form onSubmit={submit}>
        {body}
        <ErrorBox text={error} />
        <div className="modal-actions">
          {isKey && <button className="btn" type="button" onClick={copy}>Salin</button>}
          <button className="btn" type="button" onClick={close}>{isKey ? 'Selesai' : 'Batal'}</button>
          {!isKey && <button className="btn btn--primary" type="submit" disabled={busy}>Simpan</button>}
        </div>
      </form>
    </div>
  </div>;
}
