/** Titik masuk tunggal. Tiap area memuat CSS-nya sendiri; pindah antar-area memakai muat dokumen penuh (<a href>) agar CSS tidak bercampur. */
import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { areaFor, legacyTarget, PAGE_META } from './routes.ts';

const loaders: Record<keyof typeof PAGE_META, () => Promise<{ default: ComponentType }>> = {
  landing: () => import('./public/Landing.tsx'),
  user: () => import('./user/UserApp.tsx'),
  admin: () => import('./admin/AdminApp.tsx'),
  kandang: () => import('./public/Kandang.tsx'),
  eggs: () => import('./public/Eggs.tsx'),
};

const legacy = legacyTarget(window.location.pathname, window.location.hash);
if (legacy) {
  window.location.replace(legacy);
} else {
  const area = areaFor(window.location.pathname);
  const meta = PAGE_META[area];
  document.title = meta.title;
  if (meta.theme) document.documentElement.dataset.theme = meta.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', meta.themeColor);
  const { default: Area } = await loaders[area]();
  createRoot(document.getElementById('app')!).render(<StrictMode><Area /></StrictMode>);
}
