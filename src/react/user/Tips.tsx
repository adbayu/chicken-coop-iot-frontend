import { useState } from 'react';
import { AGE_GROUPS, CARE_TIPS, SICK_ACTIONS, SICK_SIGNS, tempAdvice, type AgeGroup } from '../../tips.ts';
import { Icon, SectionHeading } from './ui.tsx';

const AGE_KEY = 'smart-poultry-age-group-v1';

function readAge(): string {
  try {
    const saved = window.localStorage.getItem(AGE_KEY);
    if (saved && AGE_GROUPS.some((g) => g.id === saved)) return saved;
  } catch { /* mode privat */ }
  return AGE_GROUPS[0].id;
}
function writeAge(id: string) { try { window.localStorage.setItem(AGE_KEY, id); } catch { /* mode privat */ } }

const tempRange = (g: AgeGroup) => `${g.tempMin}–${g.tempMax}°C`;
const humRange = (g: AgeGroup) => `${g.humMin}–${g.humMax}%`;

const STATUS_LABEL = { pas: 'Pas', dingin: 'Dingin', panas: 'Panas', unknown: 'Belum ada data' } as const;
const STATUS_ICON = { pas: 'heart', dingin: 'thermometer', panas: 'sun', unknown: 'info' } as const;

const SIGN_ICON: Record<string, string> = {
  'Lesu dan menyendiri': 'user',
  'Nafsu makan dan minum turun': 'water',
  'Bulu kusam dan mengembang': 'feather',
  'Mata berair atau bengkak': 'eye',
  'Napas ngorok atau mangap': 'activity',
  'Kotoran encer atau berwarna': 'droplet',
  'Jengger pucat atau kebiruan': 'heart',
  'Telur turun mendadak': 'egg',
};

/** Halaman statis: panduan suhu menurut umur, tanda ayam sakit, dan tips harian. */
export function Tips({ tempC, online }: { tempC: number | null; online: boolean }) {
  const [ageId, setAgeId] = useState(readAge);
  const group = AGE_GROUPS.find((g) => g.id === ageId) ?? AGE_GROUPS[0];
  const advice = tempAdvice(group.id, tempC);
  const pick = (id: string) => { setAgeId(id); writeAge(id); };

  return <div className="page-stack tips-page">
    <section className="surface-card tips-temp">
      <SectionHeading title="Suhu yang pas" detail="Pilih umur ayam Anda." />
      <div className="tips-age-chips" role="group" aria-label="Umur ayam">
        {AGE_GROUPS.map((g) => <button key={g.id} type="button" className={`tips-age-chip${g.id === group.id ? ' is-active' : ''}`} aria-pressed={g.id === group.id} onClick={() => pick(g.id)}>{g.label}</button>)}
      </div>
      <div className="tips-ideal">
        <span className="tips-ideal-icon"><Icon name="thermometer" /></span>
        <div className="tips-ideal-copy">
          <small>Suhu pas · {group.label}</small>
          <strong>{tempRange(group)} · kelembapan {humRange(group)}</strong>
          <p>{group.note}</p>
        </div>
      </div>
      <div className={`tips-now is-${advice.status}`} aria-live="polite">
        <div className="tips-now-head">
          <span>Suhu kandang sekarang</span>
          <strong>{tempC == null ? '—' : `${tempC.toFixed(1)}°C`}</strong>
          <span className="tips-now-badge"><Icon name={STATUS_ICON[advice.status]} />{STATUS_LABEL[advice.status]}</span>
        </div>
        <p>{advice.text}</p>
        {tempC != null && !online && <p className="tips-now-stale">Perangkat sedang offline. Ini suhu terakhir yang terbaca.</p>}
      </div>
      <table className="tips-table">
        <caption>Suhu pas untuk semua umur</caption>
        <thead><tr><th scope="col">Umur</th><th scope="col">Suhu</th><th scope="col">Lembap</th></tr></thead>
        <tbody>
          {AGE_GROUPS.map((g) => <tr key={g.id} className={g.id === group.id ? 'is-active' : undefined}>
            <th scope="row">{g.label}</th><td>{tempRange(g)}</td><td>{humRange(g)}</td>
          </tr>)}
        </tbody>
      </table>
    </section>

    <section className="surface-card tips-sick">
      <SectionHeading title="Ciri ayam kurang sehat" detail="Perhatikan ayam setiap hari. Bila ada tanda ini, segera bertindak." />
      <ul className="tips-sign-list">
        {SICK_SIGNS.map((s) => <li key={s.title} className="tips-sign">
          <span className="tips-sign-icon"><Icon name={SIGN_ICON[s.title] ?? 'alert'} /></span>
          <span className="tips-sign-copy"><strong>{s.title}</strong><small>{s.detail}</small></span>
        </li>)}
      </ul>
      <h3 className="tips-subtitle">Yang harus dilakukan</h3>
      <ol className="tips-action-list">
        {SICK_ACTIONS.map((a, i) => <li key={a}><span className="tips-action-num" aria-hidden="true">{i + 1}</span><span>{a}</span></li>)}
      </ol>
    </section>

    <section className="surface-card tips-care">
      <SectionHeading title="Tips harian" detail="Ketuk judul untuk membaca." />
      <div className="tips-care-list">
        {CARE_TIPS.map((t) => <details key={t.title} className="tips-care-item">
          <summary><Icon name="leaf" /><span>{t.title}</span></summary>
          <p>{t.detail}</p>
        </details>)}
      </div>
    </section>
  </div>;
}
