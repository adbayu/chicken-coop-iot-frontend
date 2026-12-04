import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.ts';
import { APP_VERSION } from '../../version.ts';
import { Icon, TimeThemeControls, type TimeTheme } from './ui.tsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props { time: TimeTheme; onSignedIn: () => Promise<void> }

function Arrow({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={back ? 2.4 : 2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? 'M19 12H5M11.5 5.5 5 12l6.5 6.5' : 'M5 12h13M12.5 5.5 19 12l-6.5 6.5'} /></svg>;
}

function Stage({ time, eyebrow, headline, lede, facts, kicker, title, intro, children }: {
  time: TimeTheme; eyebrow: string; headline: string; lede: string; facts: [string, string][];
  kicker: string; title: string; intro: string; children: ReactNode;
}) {
  return <main className="auth-screen">
    <section className="auth-brand">
      <div className="auth-brand-top">
        <a className="auth-brand-link" href="/" aria-label="Smart Poultry, ke beranda">
          <span className="auth-brand-mark"><img src="/src/assets/logo-smart-poultry-mark-256.png" alt="" width="40" height="40" aria-hidden="true" /></span>
          <span className="auth-brand-word"><b>Smart Poultry</b><small>Monitoring kandang</small></span>
        </a>
        <div className="auth-brand-tools"><TimeThemeControls time={time} /></div>
      </div>
      <div className="auth-brand-copy">
        <p className="auth-eyebrow">{eyebrow}</p>
        <h1>{headline}</h1>
        <p className="auth-lede">{lede}</p>
        <ul className="auth-facts">{facts.map(([value, label]) => <li key={value}><b>{value}</b><span>{label}</span></li>)}</ul>
      </div>
    </section>
    <section className="auth-panel">
      <div className="auth-card">
        <p className="auth-back"><a href="/"><Arrow back /><span>Kembali ke beranda</span></a></p>
        <header className="auth-card-head">
          <span className="auth-mark"><Icon name="user" /></span>
          <p className="auth-kicker">{kicker}</p>
          <h2>{title}</h2>
          <p className="auth-intro">{intro}</p>
        </header>
        {children}
      </div>
    </section>
  </main>;
}

function Field({ id, label, icon, password = false, ...input }: { id: string; label: ReactNode; icon: string; password?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-input-wrap">
      <span className="auth-input-icon" aria-hidden="true"><Icon name={icon} /></span>
      <input id={id} {...input} {...(password && { type: shown ? 'text' : 'password' })} />
      {password && <button className={`auth-reveal${shown ? ' is-on' : ''}`} type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={shown}><Icon name="eye" /></button>}
    </div>
  </div>;
}

type Value = (name: string) => string;

/** Validasi, anti kirim ganda, dan pesan hasil untuk kedua formulir. */
function useAuthForm(check: (value: Value) => [string, string] | null, send: (value: Value) => Promise<unknown>) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
    const value: Value = (name) => input(name)?.value ?? '';
    const invalid = check(value);
    if (invalid) {
      setMessage(invalid[0]);
      input(invalid[1])?.focus();
      return;
    }
    setBusy(true);
    setMessage('Memproses…');
    try {
      await send(value);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };
  return { message, busy, submit };
}

export function Login({ time, onSignedIn }: Props) {
  const { message, busy, submit } = useAuthForm(
    (value) => (!EMAIL.test(value('email').trim()) ? ['Masukkan alamat email yang benar.', 'email'] : value('password').length < 8 ? ['Kata sandi minimal 8 karakter.', 'password'] : null),
    async (value) => { await api.login(value('email').trim().toLowerCase(), value('password')); await onSignedIn(); },
  );
  return <Stage time={time} eyebrow="Monitoring kandang" headline="Pantau kandang ayam dari satu layar." lede="Suhu, kelembapan, pompa air, lampu, dan musik kandang — terbaca dalam sekali lihat."
    facts={[['SHT30', 'sensor udara'], ['ESP32', 'perangkat kandang'], ['24/7', 'pemantauan']]} kicker="Akun pengguna" title="Masuk" intro="Masukkan email dan kata sandi akun pengguna.">
    <form id="login-form" noValidate onSubmit={submit} aria-busy={busy}>
      <Field id="login-email" label="Email" icon="user" name="email" type="email" autoComplete="username" required placeholder="nama@email.com" />
      <Field id="login-password" label="Kata sandi" icon="lock" password name="password" autoComplete="current-password" minLength={8} required placeholder="Masukkan kata sandi" />
      <p className="form-message" role="status" aria-live="polite">{message}</p>
      <button className="auth-submit" type="submit" disabled={busy}>Masuk ke kandang <Arrow /></button>
    </form>
    <p className="auth-switch">Belum punya akun? <Link to="/signup">Buat akun</Link></p>
    <p className="auth-switch">Pengelola kandang? <a href="/admin">Masuk panel admin</a></p>
    <p className="app-version">Smart Poultry {APP_VERSION}</p>
  </Stage>;
}

export function Signup({ time, onSignedIn }: Props) {
  const { message, busy, submit } = useAuthForm(
    (value) => (!value('name').trim() ? ['Masukkan nama pengguna.', 'name']
      : !EMAIL.test(value('email').trim()) ? ['Masukkan email yang benar.', 'email']
        : value('password').length < 8 ? ['Kata sandi minimal 8 karakter.', 'password']
          : value('password') !== value('confirmPassword') ? ['Kata sandi belum sama.', 'confirmPassword'] : null),
    async (value) => {
      await api.register({ name: value('name').trim(), email: value('email').trim().toLowerCase(), phone: value('phone').trim(), password: value('password') });
      await onSignedIn();
    },
  );
  return <Stage time={time} eyebrow="Akun pengguna" headline="Buat akun kandang." lede="Daftarkan profil pengguna untuk membuka halaman pemantauan dan kontrol kandang."
    facts={[['Gratis', 'tanpa kartu'], ['Server', 'data tersimpan'], ['Aman', 'kata sandi di-hash']]} kicker="Pendaftaran pengguna" title="Buat akun" intro="Lengkapi informasi akun pengguna.">
    <form id="signup-form" noValidate onSubmit={submit} aria-busy={busy}>
      <Field id="signup-name" label="Nama" icon="user" name="name" type="text" maxLength={80} autoComplete="name" required placeholder="Nama pengguna" />
      <Field id="signup-email" label="Email" icon="mail" name="email" type="email" autoComplete="email" required placeholder="nama@email.com" />
      <Field id="signup-phone" label={<>Nomor telepon <em>opsional</em></>} icon="phone" name="phone" type="tel" maxLength={30} autoComplete="tel" placeholder="08xx xxxx xxxx" />
      <Field id="signup-password" label="Kata sandi" icon="lock" password name="password" autoComplete="new-password" minLength={8} required placeholder="Minimal 8 karakter" />
      <Field id="signup-confirm" label="Ulangi kata sandi" icon="lock" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required placeholder="Ulangi kata sandi" />
      <p className="form-message" role="status" aria-live="polite">{message}</p>
      <button className="auth-submit" type="submit" disabled={busy}>Buat akun pengguna <Arrow /></button>
    </form>
    <p className="auth-switch">Sudah punya akun? <Link to="/login">Masuk</Link></p>
  </Stage>;
}
