/* Animasi ayam di landing (dotLottie, canvas). Pemain + WASM dimuat malas saat mendekati layar,
   dan WASM disajikan dari origin sendiri (bukan CDN bawaan pustaka).
   Aset: "Chicken pecking loop" oleh Potato, LottieFiles, Lottie Simple License. */
import henUrl from './assets/lottie/hen.lottie?url';
import wasmUrl from '@lottiefiles/dotlottie-web/dotlottie-player.wasm?url';

export function mountHeroLottie(canvas: HTMLCanvasElement | null): void {
  if (!canvas || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    io.disconnect();
    void load(canvas);
  }, { rootMargin: '200px' });
  io.observe(canvas);
}

async function load(canvas: HTMLCanvasElement): Promise<void> {
  try {
    const { DotLottie } = await import('@lottiefiles/dotlottie-web');
    DotLottie.setWasmUrl(wasmUrl);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    new DotLottie({
      canvas,
      src: henUrl,
      loop: !still,
      autoplay: !still,
      renderConfig: { autoResize: true, freezeOnOffscreen: true },
    });
  } catch {
    canvas.remove(); // hiasan saja: halaman tetap utuh tanpa animasi
  }
}
