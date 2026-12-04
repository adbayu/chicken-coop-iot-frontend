/** Peta URL bersih (tanpa .html). */
export const PAGE_META = {
  landing: { title: 'Smart Poultry — Kandang ayam terkendali', theme: 'malam', themeColor: '#071410' },
  user: { title: 'Smart Poultry', theme: '', themeColor: '#006B35' },
  admin: { title: 'Panel Admin — Monitoring Kandang', theme: 'light', themeColor: '#006B35' },
  kandang: { title: 'Kandang Interaktif — Smart Poultry', theme: 'malam', themeColor: '#071410' },
  eggs: { title: 'Ambil Telur — Smart Poultry', theme: 'malam', themeColor: '#071410' },
} as const;

export function areaFor(path: string): keyof typeof PAGE_META {
  const first = path.split('/')[1] ?? '';
  if (first === 'app' || first === 'login' || first === 'signup') return 'user';
  if (first === 'admin') return 'admin';
  if (first === 'kandang') return 'kandang';
  if (first === 'telur') return 'eggs';
  return 'landing';
}

/** Alamat lama (*.html + #/rute) ke alamat baru; null bila alamat sudah baru. */
export function legacyTarget(path: string, hash: string): string | null {
  const file = /^\/(index|landing|admin|kandang|eggs)\.html$/.exec(path)?.[1];
  if (!file) return null;
  const route = /^#\/([a-z]+)$/.exec(hash)?.[1];
  if (file === 'index') {
    if (route === 'login' || route === 'signup') return `/${route}`;
    return route && route !== 'home' ? `/app/${route}` : route ? '/app' : '/login';
  }
  if (file === 'admin') return route && route !== 'dashboard' ? `/admin/${route}` : '/admin';
  return { landing: '/', kandang: '/kandang', eggs: '/telur' }[file as 'landing' | 'kandang' | 'eggs'];
}
