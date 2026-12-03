/** Interaksi landing: nav, tema, FAQ, reveal, mini game telur, dan mini kandang. */
import { hydrateLottie } from '../../lottie.ts';
import { mountHeroLottie } from '../../hero-lottie.ts';

export function initLanding(): () => void {
  const controller = new AbortController();
  const cleanups: (() => void)[] = [() => controller.abort()];
  /** addEventListener yang otomatis dilepas saat komponen dibongkar. */
  const on = <E extends Event = PointerEvent>(target: EventTarget, type: string, listener: (event: E) => void, options: AddEventListenerOptions = {}) =>
    target.addEventListener(type, listener as EventListener, { ...options, signal: controller.signal });

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const REVEAL_SELECTOR = [
    '.sec-head', '.cell', '.step', '.vs', 
    '.showcase-copy', '.showcase-visual', '.hero-copy', 
    '.faq', '.cta-in > *',
  ].join(', ');

  /* ---------- nav + progress ---------- */

  function initScrollUI() {
    const nav = document.querySelector('#nav');
    const bar = document.querySelector<HTMLElement>('#scroll-bar');
    let ticking = false;

    const update = () => {
      if (nav) nav.classList.toggle('is-stuck', window.scrollY > 24);
      if (bar) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const pct = max > 0 ? Math.min((window.scrollY / max) * 100, 100) : 0;
        bar.style.width = `${pct}%`;
      }
      ticking = false;
    };

    update();
    on(window, 'scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }, { passive: true });
    on(window, 'resize', update, { passive: true });
  }

  /* ---------- tema ---------- */

  const THEME_KEY = 'smart-poultry-landing-theme';

  function initTheme() {
    const buttons = [...document.querySelectorAll<HTMLElement>('[data-theme-set]')];
    if (!buttons.length) return;

    const apply = (theme: string) => {
      document.documentElement.dataset.theme = theme;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === theme)));
      try { localStorage.setItem(THEME_KEY, theme); } catch { /* diblokir */ }
    };

    buttons.forEach((b) => on(b, 'click', () => apply(b.dataset.themeSet ?? '')));

    let saved: string | null = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch { /* abaikan */ }
    if (saved === 'siang' || saved === 'sore' || saved === 'malam') apply(saved);
  }

  /* ---------- FAQ: satu terbuka pada satu waktu ---------- */

  function initFaq() {
    const items = [...document.querySelectorAll<HTMLDetailsElement>('#faq .q')];
    if (!items.length) return;

    items.forEach((item) => {
      on(item, 'toggle', () => {
        if (!item.open) return;
        // event 'toggle' async: tutup yang lain pada tick berikutnya agar
        // tidak bertabrakan dengan perubahan state milik browser.
        queueMicrotask(() => {
          items.forEach((other) => { if (other !== item) other.open = false; });
        });
      });
    });
  }

  /* ---------- reveal ---------- */

  function revealAll(targets: Element[]): void {
    targets.forEach((el) => {
      el.classList.remove('reveal');
      el.classList.add('is-revealed');
    });
  }

  function initReveal() {
    const targets = [...document.querySelectorAll(REVEAL_SELECTOR)];
    if (!targets.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealAll(targets);
      return;
    }

    let observer: IntersectionObserver;
    try {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.1 });
    } catch {
      revealAll(targets);
      return;
    }

    targets.forEach((el) => el.classList.add('reveal'));
    targets.forEach((el) => observer.observe(el));
    cleanups.push(() => observer.disconnect());

    const fallback = window.setTimeout(() => {
      targets.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          el.classList.add('is-revealed');
          observer.unobserve(el);
        }
      });
    }, 2500);
    cleanups.push(() => window.clearTimeout(fallback));
  }

  /* ---------- nav aktif ---------- */

  function initActiveNav() {
    const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    if (!links.length || !('IntersectionObserver' in window)) return;

    const map = new Map();
    links.forEach((link) => {
      const href = link.getAttribute('href');
      const section = href ? document.querySelector(href) : null;
      if (section) map.set(section, link);
    });
    if (!map.size) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((l) => l.removeAttribute('aria-current'));
        map.get(entry.target)?.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -45% 0px' });

    map.forEach((_, section) => observer.observe(section));
    cleanups.push(() => observer.disconnect());
  }

  initScrollUI();
  initTheme();
  initFaq();
  initReveal();
  initActiveNav();
  hydrateLottie();

  /* ---------- mini game telur (hero kiri) ---------- */

  const MINI = {
    egg: '/src/assets/eggs/egg-trim.webp',
    cracked: '/src/assets/eggs/cracked-trim.webp',
    hand: '/src/assets/eggs/hand.webp',
    grip: '/src/assets/eggs/hand gripping transparent.webp',
  };

  /* 9 telur: 3 baris, sedikit bertumpuk */
  const MINI_LAYOUT = [
    { x: 24, y: 66, s: 1.00 }, { x: 44, y: 63, s: .93 }, { x: 64, y: 66, s: 1.06 },
    { x: 34, y: 48, s: .90 }, { x: 54, y: 45, s: 1.02 }, { x: 74, y: 48, s: .95 },
    { x: 28, y: 31, s: .88 }, { x: 48, y: 29, s: .97 }, { x: 66, y: 32, s: .91 },
  ];

  const GROUND = 0.82;        // garis dataran (porsi tinggi panggung)
  const CRACK_AT = 0.30;      // jarak jatuh yang membuat telur pecah

  function initMiniEggGame() {
    const stage = document.querySelector<HTMLElement>('#mini-stage');
    const wrap = document.querySelector<HTMLElement>('#mini-eggs');
    const floor = document.querySelector<HTMLElement>('#mini-floor');
    if (!stage || !wrap || !floor) return;

    // kursor + telur yang dipegang
    const cursor = document.createElement('div');
    cursor.className = 'mini-cursor';
    cursor.innerHTML = '<img alt="" draggable="false">';
    stage.appendChild(cursor);
    const cursorImg = cursor.querySelector('img')!;

    const held = document.createElement('img');
    held.className = 'mini-held';
    held.src = MINI.egg;
    held.alt = '';
    held.draggable = false;
    stage.appendChild(held);
    cleanups.push(() => { cursor.remove(); held.remove(); wrap.innerHTML = ''; floor.innerHTML = ''; });

    const st: { holding: { slot: Element } | null; px: number; py: number } = { holding: null, px: 0.5, py: 0.5 };
    let remaining = 0;

    const setCursor = (src: string) => {
      if (cursorImg.getAttribute('src') !== src) cursorImg.src = src;
    };

    const rel = (ev: MouseEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
    };

    const eggAt = (ev: MouseEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const slot = el?.closest('.mini-egg');
      return slot && !slot.classList.contains('is-gone') ? slot : null;
    };

    const spawn = () => {
      wrap.innerHTML = '';
      remaining = MINI_LAYOUT.length;
      MINI_LAYOUT.forEach((p, i) => {
        const el = document.createElement('div');
        el.className = 'mini-egg';
        el.style.left = `${p.x}%`;
        el.style.top = `${p.y}%`;
        el.style.zIndex = String(10 + i);
        el.style.setProperty('--s', String(p.s));
        el.innerHTML = `<img src="${MINI.egg}" alt="Telur ${i + 1}" draggable="false">`;
        wrap.appendChild(el);
      });
    };

    const drop = (x: number, y: number) => {
      const landY = Math.max(y, GROUND);
      // pecah bila jatuh dari ketinggian: jarak titik lepas -> dataran
      const broke = landY - y > CRACK_AT;

      // selalu mulai sebagai telur utuh; pecah hanya SETELAH mendarat
      const fe = document.createElement('div');
      fe.className = 'mini-floor-egg';
      fe.style.left = `${Math.min(94, Math.max(6, x * 100))}%`;
      fe.style.setProperty('--from', `${y * 100}%`);
      fe.style.setProperty('--to', `${landY * 100}%`);
      fe.style.top = `${landY * 100}%`;
      fe.style.setProperty('--rot', `${Math.random() * 16 - 8}deg`);

      const img = document.createElement('img');
      img.src = MINI.egg;
      img.alt = '';
      img.draggable = false;
      fe.appendChild(img);
      floor.appendChild(fe);

      if (!broke) return;

      // setelah animasi jatuh selesai, baru berubah jadi telur pecah
      on(fe, 'animationend', () => {
        fe.classList.add('is-cracked');
        img.src = MINI.cracked;
      }, { once: true });
    };

    on(stage, 'pointermove', (ev) => {
      const p = rel(ev);
      st.px = p.x; st.py = p.y;

      const r = stage.getBoundingClientRect();
      cursor.style.transform = `translate(${ev.clientX - r.left}px, ${ev.clientY - r.top}px) translate(-28%, -18%)`;
      cursor.classList.add('is-visible');

      if (st.holding) {
        held.style.left = `${p.x * 100}%`;
        held.style.top = `${p.y * 100}%`;
        setCursor(MINI.grip);
        return;
      }

      const over = eggAt(ev);
      document.querySelectorAll('.mini-egg.is-hot').forEach((e) => e.classList.remove('is-hot'));
      if (over) over.classList.add('is-hot');
      setCursor(over ? MINI.grip : MINI.hand);
    });

    on(stage, 'pointerleave', () => {
      cursor.classList.remove('is-visible');
      document.querySelectorAll('.mini-egg.is-hot').forEach((e) => e.classList.remove('is-hot'));
    });

    on(stage, 'pointerdown', (ev) => {
      const p = rel(ev);
      st.px = p.x; st.py = p.y;

      const slot = eggAt(ev);
      if (!slot) {
        setCursor(MINI.grip);
        return;
      }

      slot.classList.add('is-gone');
      remaining -= 1;

      st.holding = { slot };
      held.style.left = `${p.x * 100}%`;
      held.style.top = `${p.y * 100}%`;
      held.classList.add('is-visible');
      setCursor(MINI.grip);
    });

    on(window, 'pointerup', (ev) => {
      if (!st.holding) return;
      const p = rel(ev);
      st.holding = null;
      held.classList.remove('is-visible');
      drop(p.x, p.y);
      setCursor(MINI.hand);

      if (remaining <= 0) {
        window.setTimeout(() => { spawn(); floor.innerHTML = ''; }, 900);
      }
    });

    spawn();
  }

  /* ---------- mini kandang (hero kanan) ---------- */

  const MC = {
    base: '/src/assets/kandang-ayam/clean',
    morning: 'chicken-morning.png',
    afternoon: 'chicken-afternoon.png',
    happy: 'chicken-happy.png',
    sleep: 'chicken-sleep.png',
    lampOn: 'lamp-on.png',
    lampOff: 'lamp-off.png',
    panel: 'panel.png',
    panelLamp: 'panel-lamp.png',
    panelMusic: 'panel-music.png',
    panelBoth: 'panel-both.png',
  };

  function initMiniCoop() {
    const root = document.querySelector<HTMLElement>('#mini-coop');
    if (!root) return;

    const lamp = root.querySelector<HTMLImageElement>('#mc-lamp')!;
    const glow = root.querySelector<HTMLElement>('#mc-glow')!;
    const panelImg = root.querySelector<HTMLImageElement>('#mc-panel-img')!;
    const btnLamp = root.querySelector<HTMLElement>('#mc-btn-lamp')!;
    const btnMusic = root.querySelector<HTMLElement>('#mc-btn-music')!;
    const chickens = [root.querySelector<HTMLImageElement>('#mc-top')!, root.querySelector<HTMLImageElement>('#mc-bottom')!];
    const notes = [...root.querySelectorAll<HTMLElement>('.mc-note')];
    const zzz = [...root.querySelectorAll<HTMLElement>('.mc-zzz')];

    const st = { lamp: false, music: false };

    const hour = new Date().getHours();
    const night = hour >= 18 || hour < 6;

    const render = () => {
      lamp.src = `${MC.base}/${st.lamp ? MC.lampOn : MC.lampOff}`;
      glow.classList.toggle('is-on', st.lamp);

      const chick = night ? MC.sleep : st.music ? MC.happy : st.lamp ? MC.morning : MC.afternoon;
      chickens.forEach((c) => {
        const src = `${MC.base}/${chick}`;
        if (c.getAttribute('src') !== src) c.src = src;
        c.classList.toggle('is-happy', !night && st.music);
      });

      notes.forEach((n) => n.classList.toggle('is-on', st.music && !night));
      zzz.forEach((z) => z.classList.toggle('is-on', night));

      panelImg.src = `${MC.base}/${st.music && st.lamp ? MC.panelBoth : st.music ? MC.panelMusic : st.lamp ? MC.panelLamp : MC.panel}`;
      btnLamp.setAttribute('aria-pressed', String(st.lamp));
      btnMusic.setAttribute('aria-pressed', String(st.music));
    };

    on(btnLamp, 'click', () => { st.lamp = !st.lamp; render(); });
    on(btnMusic, 'click', () => { st.music = !st.music; render(); });
    render();
  }

  initMiniEggGame();
  initMiniCoop();

  cleanups.push(mountHeroLottie(document.querySelector<HTMLCanvasElement>('#cta-hen')));

  return () => cleanups.forEach((stop) => stop());
}
