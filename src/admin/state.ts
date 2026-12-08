import { FEATURES } from '../features.ts';
/** Fungsi murni panel admin. Semua data berasal dari backend (src/api.ts); tidak ada data bawaan. */
import type { Device, User } from '../api.ts';

export type AdminPage = 'dashboard' | 'riwayat' | 'users' | 'coops' | 'control' | 'eggs' | 'notifications' | 'rules' | 'cameras' | 'logs' | 'device-logs' | 'settings';
export type ThemeName = 'aurora' | 'sore' | 'night';
export type ThemeChoice = 'auto' | ThemeName;

const PAGES = new Set<string>(['dashboard', 'riwayat', 'users', 'coops', 'control', 'eggs', 'notifications', 'rules', ...(FEATURES.camera ? ['cameras'] : []), 'logs', 'device-logs', 'settings']);

export function normalizeAdminPage(page: string | null | undefined): AdminPage {
  return page && PAGES.has(page) ? (page as AdminPage) : 'dashboard';
}

export function resolveTheme(choice: ThemeChoice, date = new Date()): ThemeName {
  if (choice !== 'auto') return choice;
  const hour = date.getHours();
  return hour >= 6 && hour < 17 ? 'aurora' : hour >= 17 && hour < 20 ? 'sore' : 'night';
}

export function filterUsers(users: User[], search: string, role: string): User[] {
  const query = search.trim().toLowerCase();
  return users.filter((u) => (role === 'all' || u.role === role)
    && (!query || u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query)));
}

export function summarize(users: User[], devices: Device[]) {
  return {
    totalUsers: users.length,
    activeUsers: users.filter((u) => u.active).length,
    totalDevices: devices.length,
    onlineDevices: devices.filter((d) => d.status === 'online').length,
  };
}

export function parseFlockCount(value: string): number {
  const count = value.trim() === '' ? NaN : Number(value);
  if (!Number.isInteger(count) || count < 0 || count > 100_000) throw new Error('Jumlah ayam harus bilangan bulat 0 sampai 100000.');
  return count;
}
