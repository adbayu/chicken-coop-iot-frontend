/** Satu kerangka HTML untuk aplikasi React; tidak ada berkas .html di sumber. */
export function renderPage(): string {
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#006B35">
    <meta name="description" content="Smart Poultry — pantau suhu dan kelembapan serta kendalikan pompa air, lampu, dan musik kandang ayam petelur.">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <title>Smart Poultry</title>
  </head>
  <body>
    <div id="app"></div>
    <div id="live-announcer" class="sr-only" aria-live="polite" aria-atomic="true"></div>
    <script type="module" src="/src/react/main.tsx"></script>
  </body>
</html>
`;
}
