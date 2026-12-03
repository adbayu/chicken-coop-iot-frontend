/** Kerangka semua halaman. Dulu lima berkas .html; sekarang dibuat dari data ini saat dev dan build. */
interface Page {
  htmlAttrs: string;
  themeColor?: string;
  description?: string;
  title: string;
  font?: boolean;
  styles: string[];
  script: string;
  announcer?: boolean;
}

const dark = 'data-theme="malam"';

export const PAGES: Record<string, Page> = {
  landing: {
    htmlAttrs: dark,
    themeColor: '#071410',
    description: 'Smart Poultry — pantau dan kendalikan suhu, kelembapan, pakan, air, lampu, dan musik kandang ayam petelur dari satu layar.',
    title: 'Smart Poultry — Kandang ayam terkendali',
    font: true,
    styles: ['tokens.css', 'landing.css', 'lottie.css'],
    script: 'landing-page.ts',
  },
  index: {
    htmlAttrs: '',
    themeColor: '#006B35',
    description: 'Smart Poultry: monitoring dan kontrol kandang ayam.',
    title: 'Smart Poultry',
    font: true,
    styles: ['tokens.css', 'styles.css', 'user-mobile.css', 'user-theme.css', 'lottie.css'],
    script: 'main.ts',
    announcer: true,
  },
  admin: {
    htmlAttrs: 'data-theme="light"',
    themeColor: '#006B35',
    description: 'Panel admin monitoring dan kontrol kandang ayam.',
    title: 'Panel Admin — Monitoring Kandang',
    styles: ['admin/styles.css'],
    script: 'admin/main.ts',
    announcer: true,
  },
  kandang: {
    htmlAttrs: dark,
    title: 'Kandang Interaktif — Smart Poultry',
    font: true,
    styles: ['tokens.css', 'kandang.css'],
    script: 'kandang-page.ts',
  },
  eggs: {
    htmlAttrs: dark,
    title: 'Ambil Telur — Smart Poultry',
    font: true,
    styles: ['tokens.css', 'eggs.css'],
    script: 'eggs-page.ts',
  },
};

const FONT_LINKS = [
  '<link rel="preconnect" href="https://fonts.googleapis.com">',
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
  '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">',
];

export function renderPage(name: string): string {
  const page = PAGES[name];
  if (!page) throw new Error(`halaman tidak dikenal: ${name}`);
  const head = [
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    page.themeColor && `<meta name="theme-color" content="${page.themeColor}">`,
    page.description && `<meta name="description" content="${page.description}">`,
    ...(page.font ? FONT_LINKS : []),
    `<title>${page.title}</title>`,
    ...page.styles.map((file) => `<link rel="stylesheet" href="./src/${file}">`),
  ];
  const body = [
    '<div id="app"></div>',
    page.announcer && '<div id="live-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>',
    `<script type="module" src="./src/${page.script}"></script>`,
  ];
  const lines = (items: (string | false | undefined)[]) => items.filter(Boolean).map((l) => `    ${l}`).join('\n');
  return `<!doctype html>
<html lang="id"${page.htmlAttrs && ` ${page.htmlAttrs}`}>
  <head>
${lines(head)}
  </head>
  <body>
${lines(body)}
  </body>
</html>
`;
}
