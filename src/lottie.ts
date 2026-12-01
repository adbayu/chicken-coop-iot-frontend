/* Animasi Lottie (lottie-web light, SVG). Dipakai landing dan panel pengguna.

   Pakai: render `lottieSlot(...)` di markup, lalu panggil `hydrateLottie(root)` setelah
   markup dipasang. Ikon SVG biasa yang diberikan sebagai `fallback` tetap tampil sampai
   animasi siap, atau selamanya bila pustaka/JSON gagal dimuat.

   Mode:
   - "state": berputar terus saat data-lottie-active="true", diam di frame 0 bila false
              (mis. valve terbuka, lampu menyala). Ubah dengan setLottieActive().
   - "hover": diputar sekali saat kartu induk ([data-lottie-host]) di-hover/fokus
              dan saat pertama terlihat di layar.
   prefers-reduced-motion: tidak diputar, hanya frame 0 (pose diam). */

import type { AnimationItem } from 'lottie-web';

type AnimationData = Record<string, unknown>;
type Slot = HTMLElement & { _lottie?: AnimationItem };
export type LottieMode = 'state' | 'hover';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pustaka dan tiap JSON dimuat malas (chunk terpisah), hanya bila halaman memakainya. */
const loadPlayer = () => import('lottie-web/build/player/lottie_light').then((m) => m.default);
const animationFiles = import.meta.glob<AnimationData>('./assets/lottie/*.json', { import: 'default' });

function loadData(name: string): Promise<AnimationData> {
  const load = animationFiles[`./assets/lottie/${name}.json`];
  if (!load) return Promise.reject(new Error(`animasi tidak ditemukan: ${name}`));
  return load();
}

/** Animasi yang sedang hidup beserta wadahnya, untuk dibersihkan saat DOM diganti. */
const live = new Map<AnimationItem, HTMLElement>();

export interface LottieSlotOptions {
  mode?: LottieMode;
  active?: boolean;
  /** Markup ikon SVG cadangan. */
  fallback?: string;
}

export function lottieSlot(name: string, { mode = 'state', active = false, fallback = '' }: LottieSlotOptions = {}): string {
  return `<span class="lottie" data-lottie="${name}" data-lottie-mode="${mode}" data-lottie-active="${active}" aria-hidden="true"><span class="lottie-fallback">${fallback}</span></span>`;
}

export function setLottieActive(el: Element | null | undefined, active: boolean): void {
  if (!(el instanceof HTMLElement)) return;
  el.dataset.lottieActive = String(active);
  const anim = (el as Slot)._lottie;
  if (!anim) return;
  if (active && !reduceMotion()) anim.play(); else anim.goToAndStop(0, true);
}

function wire(anim: AnimationItem, el: Slot): void {
  if (reduceMotion()) { anim.goToAndStop(0, true); return; }
  if (el.dataset.lottieMode === 'hover') {
    anim.goToAndStop(0, true);
    const replay = () => anim.goToAndPlay(0, true);
    const host = el.closest('[data-lottie-host]') ?? el;
    host.addEventListener('pointerenter', replay);
    host.addEventListener('focusin', replay);
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) { replay(); io.disconnect(); }
      }, { threshold: 0.6 });
      io.observe(el);
    }
  } else if (el.dataset.lottieActive === 'true') {
    anim.play();
  } else {
    anim.goToAndStop(0, true);
  }
}

export async function hydrateLottie(root: ParentNode = document): Promise<void> {
  // render ulang mengganti DOM: bebaskan animasi yang wadahnya sudah lepas
  for (const [anim, container] of live) {
    if (!container.isConnected) { anim.destroy(); live.delete(anim); }
  }
  const nodes = [...root.querySelectorAll<Slot>('[data-lottie]:not([data-lottie-ready])')];
  if (!nodes.length) return;

  let lottie: Awaited<ReturnType<typeof loadPlayer>>;
  let datas: AnimationData[];
  try {
    lottie = await loadPlayer();
    datas = await Promise.all(nodes.map((el) => loadData(el.dataset.lottie ?? '')));
  } catch {
    return; // ikon fallback tetap tampil
  }

  nodes.forEach((el, index) => {
    if (!el.isConnected || el.dataset.lottieReady !== undefined) return;
    el.dataset.lottieReady = '';
    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop: el.dataset.lottieMode !== 'hover',
      autoplay: false,
      animationData: structuredClone(datas[index]),
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
    });
    el._lottie = anim;
    live.set(anim, el);
    el.querySelector('.lottie-fallback')?.remove();
    wire(anim, el);
  });
}
