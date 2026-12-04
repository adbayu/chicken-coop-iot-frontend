import { useState, type FormEvent } from 'react';
import { api, type User } from '../../api.ts';
import { Icon } from './ui.tsx';
import { APP_VERSION } from '../../version.ts';

interface Props { booting: boolean; me: User | null; bootError: string; onSignedIn: (user: User) => void; onExit: () => void }

/** Layar sebelum panel: memeriksa sesi, masuk, atau penolakan akun non-admin. */
export function Gate({ booting, me, bootError, onSignedIn, onExit }: Props) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      onSignedIn((await api.login(String(data.get('email')).trim(), String(data.get('password')))).user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
    setBusy(false);
  };

  const title = booting ? 'Memeriksa sesi' : me ? 'Akses khusus admin' : 'Masuk';

  return <main className="auth-screen">
    <section className="auth-brand">
      <div className="auth-brand-top">
        <a className="auth-brand-link" href="/" aria-label="Smart Poultry, ke beranda">
          <span className="auth-brand-mark"><img src="/src/assets/logo-smart-poultry-mark-256.png" alt="" width="40" height="40" /></span>
          <span className="auth-brand-word"><b>Smart Poultry</b><small>Monitoring kandang</small></span>
        </a>
      </div>
      <div className="auth-brand-copy">
        <p className="auth-eyebrow">Monitoring kandang</p>
        <h1>Kelola kandang ayam dari satu layar.</h1>
        <p className="auth-lede">Kelola akun, pantau sensor, dan kendalikan perangkat kandang.</p>
        <ul className="auth-facts">
          <li><b>SHT30</b><span>sensor udara</span></li>
          <li><b>ESP32</b><span>perangkat kandang</span></li>
          <li><b>24/7</b><span>pemantauan</span></li>
        </ul>
      </div>
    </section>
    <section className="auth-panel" aria-labelledby="gate-heading">
      <div className={`auth-card${me ? ' auth-status' : ''}`}>
        <p className="auth-back"><a href="/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11.5 5.5 5 12l6.5 6.5" /></svg><span>Kembali ke beranda</span></a></p>
        <header className="auth-card-head" role={booting ? 'status' : undefined}>
          <span className="auth-mark"><Icon name="user" /></span>
          <p className="auth-kicker">Akun admin</p>
          <h2 id="gate-heading">{title}</h2>
          <p className="auth-intro">{booting ? 'Panel admin sedang dimuat.' : me ? <>Akun <strong>{me.email}</strong> tidak punya akses ke panel admin.</> : 'Masukkan email dan kata sandi akun admin.'}</p>
        </header>
        {!booting && me && <>
          <button className="auth-submit" type="button" onClick={onExit}>Ganti akun <Icon name="arrow" /></button>
          <p className="auth-switch">Lanjutkan sebagai pengguna <a href="/app">Panel pengguna</a></p>
        </>}
        {!booting && !me && <>
          <form onSubmit={submit}>
            <div className="auth-field">
              <label htmlFor="admin-login-email">Email</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon"><Icon name="user" /></span>
                <input id="admin-login-email" type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="nama@email.com" />
              </div>
            </div>
            <div className="auth-field">
              <label htmlFor="admin-login-password">Kata sandi</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon"><Icon name="lock" /></span>
                <input id="admin-login-password" type={shown ? 'text' : 'password'} name="password" autoComplete="current-password" required placeholder="Masukkan kata sandi" />
                <button className={`auth-reveal${shown ? ' is-on' : ''}`} type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={shown}><Icon name="eye" /></button>
              </div>
            </div>
            <p className="auth-message" role="status" aria-live="polite">{message || bootError}</p>
            <button className="auth-submit" type="submit" disabled={busy}>Masuk ke panel admin <Icon name="arrow" /></button>
          </form>
          <p className="auth-switch">Memakai akun pengguna? <a href="/login">Masuk sebagai pengguna</a></p>
          <p className="app-version">Smart Poultry {APP_VERSION}</p>
        </>}
      </div>
    </section>
  </main>;
}
