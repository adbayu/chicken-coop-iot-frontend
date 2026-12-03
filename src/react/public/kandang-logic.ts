export function initKandang(): () => void {
  const controller = new AbortController();
  const cleanups: (() => void)[] = [() => controller.abort()];
  /** addEventListener yang otomatis dilepas saat komponen dibongkar. */
  const on = <E extends Event = PointerEvent>(target: EventTarget, type: string, listener: (event: E) => void, options: AddEventListenerOptions = {}) =>
    target.addEventListener(type, listener as EventListener, { ...options, signal: controller.signal });

  /* Kandang ayam interaktif.

     Logika:
     - Tombol lampu  -> lampu menyala, cahaya muncul, ayam bangun
     - Tombol musik  -> ayam senang (goyang), panel musik menyala
     - Malam hari    -> ayam tidur, zzz muncul
     - Musik + lampu -> ayam paling senang

     Semua state diturunkan dari 3 variabel: lampOn, musicOn, isNight. */

  const A = '/src/assets/kandang-ayam/clean';
  const IMG = {
    chickenMorning: `${A}/chicken-morning.png`,
    chickenAfternoon: `${A}/chicken-afternoon.png`,
    chickenHappy: `${A}/chicken-happy.png`,
    chickenSleep: `${A}/chicken-sleep.png`,
    lampOff: `${A}/lamp-off.png`,
    lampOn: `${A}/lamp-on.png`,
    panelIdle: `${A}/panel.png`,
    panelLamp: `${A}/panel-lamp.png`,
    panelMusic: `${A}/panel-music.png`,
    panelBoth: `${A}/panel-both.png`,
  };

  const NIGHT_START = 18;   // jam 18.00 -> malam
  const NIGHT_END = 6;      // jam 06.00 -> pagi

  /* Elemen berasal dari kerangka halaman (kandang-markup.ts); semuanya wajib ada. */
  const el = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  const stage = el('#stage');
  const lamp = el<HTMLImageElement>('#lamp');
  const lampGlow = el('#lamp-glow');
  const chickens = [el<HTMLImageElement>('#chicken-top'), el<HTMLImageElement>('#chicken-bottom')];
  const zzz = [el('#zzz-top'), el('#zzz-bottom')];
  const notes = [...document.querySelectorAll<HTMLElement>('.note')];
  const panelImg = el<HTMLImageElement>('#panel-img');
  const btnLamp = el('#btn-lamp');
  const btnMusic = el('#btn-music');
  const clock = el('#clock');
  const hint = el('#hint');
  const audio = el<HTMLAudioElement>('#music');

  const state = { lampOn: false, musicOn: false, isNight: false };

  /* ---------- waktu ---------- */

  function currentHour() {
    return new Date().getHours();
  }

  function isNightNow() {
    const h = currentHour();
    return h >= NIGHT_START || h < NIGHT_END;
  }

  function renderClock() {
    const d = new Date();
    clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  /* ---------- render ---------- */

  function chickenImage() {
    if (state.isNight) return IMG.chickenSleep;
    if (state.musicOn) return IMG.chickenHappy;
    if (state.lampOn) return IMG.chickenMorning;
    return IMG.chickenAfternoon;
  }

  function render() {
    const sleeping = state.isNight;

    // lampu
    lamp.src = state.lampOn ? IMG.lampOn : IMG.lampOff;
    lampGlow.classList.toggle('is-on', state.lampOn);

    // ayam
    const src = chickenImage();
    chickens.forEach((c) => {
      if (c.getAttribute('src') !== src) c.src = src;
      c.classList.toggle('is-sleeping', sleeping);
      c.classList.toggle('is-happy', !sleeping && state.musicOn);
    });

    // zzz hanya saat tidur
    zzz.forEach((z) => z.classList.toggle('is-on', sleeping));

    // not musik hanya saat musik nyala
    notes.forEach((n) => n.classList.toggle('is-on', state.musicOn && !sleeping));

    // panel: satu gambar, berganti sesuai kondisi (musik diprioritaskan)
    btnLamp.setAttribute('aria-pressed', String(state.lampOn));
    btnMusic.setAttribute('aria-pressed', String(state.musicOn));
    panelImg.src = state.musicOn && state.lampOn ? IMG.panelBoth
      : state.musicOn ? IMG.panelMusic
      : state.lampOn ? IMG.panelLamp
      : IMG.panelIdle;

    // panggung
    stage.classList.toggle('is-night', sleeping);

    // status
    const parts = [
      state.lampOn ? 'lampu nyala' : 'lampu mati',
      state.musicOn ? 'musik nyala' : 'musik mati',
    ];
    parts.push(sleeping ? 'ayam tidur' : state.musicOn ? 'ayam senang' : 'ayam santai');
    hint.textContent = parts.join(' · ');
  }

  /* ---------- aksi ---------- */

  function toggleLamp() {
    state.lampOn = !state.lampOn;
    render();
  }

  function toggleMusic() {
    state.musicOn = !state.musicOn;

    if (state.musicOn) {
      void audio.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        state.musicOn = false;
        render();
        hint.textContent += ' · Musik tidak dapat diputar';
      });
    } else {
      audio.pause();
    }
    render();
  }

  function syncNight() {
    const night = isNightNow();
    if (night !== state.isNight) {
      state.isNight = night;
      render();
    }
    renderClock();
  }

  /* ---------- init ---------- */

  state.isNight = isNightNow();
  render();
  renderClock();

  on(btnLamp, 'click', toggleLamp);
  on(btnMusic, 'click', toggleMusic);

  // cek pergantian jam tiap menit
  const timer = window.setInterval(syncNight, 60_000);
  cleanups.push(() => window.clearInterval(timer), () => audio.pause());

  // hormati preferensi kurangi gerak
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('reduce-motion');
  }

  return () => cleanups.forEach((stop) => stop());
}
