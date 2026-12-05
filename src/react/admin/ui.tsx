import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  grid: <><rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  lock: <><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  eye: <><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.9" /></>,
  users: <><circle cx="9" cy="8" r="3.4" /><path d="M2.6 20a6.4 6.4 0 0 1 12.8 0" /><path d="M16.2 5.3a3.4 3.4 0 0 1 0 6.4M17.8 20a6.4 6.4 0 0 0-1.9-4.6" /></>,
  coop: <><path d="m3.2 10.4 8.8-6.9 8.8 6.9" /><path d="M5.4 9.6V20.4h13.2V9.6M9.6 20.4v-5.6h4.8v5.6" /></>,
  sliders: <><path d="M4 7h6M14 7h6M4 17h8M16 17h4" /><circle cx="12" cy="7" r="2.2" /><circle cx="14" cy="17" r="2.2" /></>,
  camera: <><path d="M4 8h2.6l1.4-2h8l1.4 2H20a1 1 0 0 1 1 1v10H3V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.4" r="3.4" /></>,
  logs: <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v4h4M9 12.5h6M9 16h4" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.3 5.3l1.9 1.9M16.8 16.8l1.9 1.9M18.7 5.3l-1.9 1.9M7.2 16.8l-1.9 1.9" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  arrow: <path d="M5 12h13M12.5 6.5 19 12l-6.5 5.5" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11.2v5M12 7.9h.01" /></>,
  warn: <><path d="M12 3.2 2.8 19.8h18.4L12 3.2Z" /><path d="M12 9.6v4.2M12 17.1h.01" /></>,
  chip: <><rect x="7" y="7" width="10" height="10" rx="2.4" /><path d="M10 3.2v3.6M14 3.2v3.6M10 17.2v3.6M14 17.2v3.6M3.2 10h3.6M3.2 14h3.6M17.2 10h3.6M17.2 14h3.6" /></>,
  logout: <><path d="M10 20.5H5V3.5h5" /><path d="M15.5 15.8 20 12l-4.5-3.8M20 12H9.4" /></>,
  plus: <path d="M12 5.2v13.6M5.2 12h13.6" />,
  bell: <><path d="M18 15.6V10a6 6 0 1 0-12 0v5.6L4.4 18h15.2L18 15.6Z" /><path d="M10.4 21h3.2" /></>,
  sun: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.4 5.4l1.7 1.7M16.9 16.9l1.7 1.7M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7" /></>,
  water: <><path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z" /><path d="M9.4 15a2.6 2.6 0 0 0 2.6 2.6" /></>,
  light: <path d="M9.4 18.2h5.2M10.4 20.8h3.2M8.6 14.6a6.6 6.6 0 1 1 6.8 0c-.9.7-1.2 1.4-1.4 2.4h-4c-.2-1-.5-1.7-1.4-2.4Z" />,
  music: <><path d="M9.4 17.6V5.2l11-2v12" /><circle cx="6.6" cy="17.8" r="2.8" /><circle cx="17.6" cy="15.6" r="2.8" /></>,
  download: <><path d="M12 3.5v11.5M7.2 10.5 12 15.3l4.8-4.8" /><path d="M4 19.5h16" /></>,
  trash: <><path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5" /></>,
  egg: <path d="M12 3c-3.6 0-6.6 5.4-6.6 10a6.6 6.6 0 0 0 13.2 0C18.6 8.4 15.6 3 12 3Z" />,
  temp: <><path d="M10 13.6V5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0Z" /><path d="M12 11v5" /></>,
  humidity: <><path d="M12 3.2S6.4 10 6.4 13.8a5.6 5.6 0 0 0 11.2 0C17.6 10 12 3.2 12 3.2Z" /></>,
  wifi: <><path d="M2.8 9a14 14 0 0 1 18.4 0M5.8 12.4a9.6 9.6 0 0 1 12.4 0M8.9 15.8a5 5 0 0 1 6.2 0" /><path d="M12 19.2h.01" /></>,
  calendar: <><rect x="3.2" y="4.8" width="17.6" height="16" rx="3" /><path d="M8 2.8v4M16 2.8v4M3.2 10h17.6" /></>,
};

export function Icon({ name }: { name: string }) {
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name] ?? P.info}</svg>;
}

export function ErrorBox({ text }: { text: string }) {
  return text ? <div className="form-error" role="alert"><Icon name="warn" /><span>{text}</span></div> : null;
}

export function Empty({ title, detail, icon = 'info' }: { title: string; detail: string; icon?: string }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} /></span><strong>{title}</strong><p>{detail}</p></div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field field-full"><span className="label">{label}</span>{children}</label>;
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="card">{children}</section>;
}

export function CardHead({ title, detail, extra }: { title: string; detail?: string; extra?: ReactNode }) {
  return <div className="card-head"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{extra}</div>;
}
