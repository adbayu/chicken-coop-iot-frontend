/* Animasi ayam di landing (dotLottie, canvas). Pemain + WASM dimuat malas saat mendekati layar,
   dan WASM disajikan dari origin sendiri (bukan CDN bawaan pustaka).
   Aset: "Chicken pecking loop" oleh Potato, LottieFiles, Lottie Simple License. */
import henUrl from './assets/lottie/hen.lottie?url';
import wasmUrl from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';

export function mountHeroLottie(canvas: HTMLCanvasElement | null): () => void {
  if (!canvas || !('IntersectionObserver' in window)) return () => {};
  let player: { destroy: () => void } | undefined;
  let stopped = false;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    io.disconnect();
    void load(canvas);
  }, { rootMargin: '200px' });
  io.observe(canvas);

  async function load(target: HTMLCanvasElement): Promise<void> {
    try {
      const { DotLottie } = await import('@lottiefiles/dotlottie-web');
      if (stopped) return;
      DotLottie.setWasmUrl(wasmUrl);
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      player = new DotLottie({
        canvas: target,
        src: henUrl,
        loop: !still,
        autoplay: !still,
        renderConfig: { autoResize: true, freezeOnOffscreen: true },
      });
    } catch {
      target.hidden = true; // hiasan saja: halaman tetap utuh tanpa animasi
    }
  }

  return () => {
    stopped = true;
    io.disconnect();
    player?.destroy();
  };
}
