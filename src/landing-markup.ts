/**
 * Markup halaman landing.html — dipindah dari HTML ke JS.
 * Dirender oleh landing.html ke dalam <div id="app">.
 */
export const MARKUP = `<a class="skip" href="#main">Lewati ke konten</a>
    <div class="progress" aria-hidden="true"><i id="scroll-bar"></i></div>

    <header class="nav" id="nav">
      <div class="shell nav-in">
        <a class="brand" href="./landing.html" aria-label="Smart Poultry, ke beranda">
          <span class="brand-mark"><img src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="34" height="34" aria-hidden="true"></span>
          <b>Smart Poultry</b>
        </a>

        <nav class="nav-links" aria-label="Navigasi halaman">
          <a href="#demo">Demo</a>
          <a href="#fitur">Fitur</a>
          <a href="#cara">Cara kerja</a>
          <a href="#tanya">FAQ</a>
        </nav>

        <div class="nav-right">
          <div class="theme-switch" role="group" aria-label="Pratinjau tema">
            <button type="button" data-theme-set="siang" aria-pressed="false">Siang</button>
            <button type="button" data-theme-set="sore" aria-pressed="false">Sore</button>
            <button type="button" data-theme-set="malam" aria-pressed="true">Malam</button>
          </div>
          <a class="btn btn--ghost btn--sm" href="./index.html#/login">Masuk</a>
          <a class="btn btn--solid btn--sm" href="./index.html#/signup">Buat akun</a>
        </div>
      </div>
    </header>

    <main id="main">
      <!-- ============ HERO 3 KOLOM ============ -->
      <section class="hero">
        <div class="shell hero3">

          <!-- KIRI: game telur -->
          <div class="hero3-side hero3-left">
            <div class="mini-stage" id="mini-stage">
              <div class="mini-box" id="mini-box">
                <img class="mini-layer mini-coop-back" src="./src/assets/eggs/box-back-trim.webp" alt="" draggable="false">
                <div class="mini-eggs" id="mini-eggs"></div>
                <img class="mini-layer mini-coop-front" src="./src/assets/eggs/box-front-trim.webp" alt="" draggable="false">
              </div>
              <div class="mini-floor" id="mini-floor"></div>
            </div>
            <p class="side-label"><b>Ambil telur</b><span>Klik telurnya</span></p>
          </div>

          <!-- TENGAH: teks -->
          <div class="hero3-copy">
            <p class="kicker"><span class="kicker-dot" aria-hidden="true"></span>Prototipe front-end · data simulasi</p>
            <h1 class="hero-title">
              Kandang yang<br>
              <span class="hl">terkendali</span>,<br>
              dari mana saja.
            </h1>
            <p class="hero-lede">Enam hal yang menentukan kesehatan ayam petelur — suhu, kelembapan, pakan, air, cahaya, dan ketenangan — semuanya terbaca dan bisa kamu ubah dari satu layar.</p>
            <div class="hero-cta">
              <a class="btn btn--solid btn--lg" href="#demo">Coba demo interaktif</a>
              <a class="btn btn--ghost btn--lg" href="./index.html#/login">Masuk ke kandang</a>
            </div>
            <p class="hero-note"><span class="dot-live" aria-hidden="true"></span>Berjalan di browser · tanpa backend</p>
          </div>

          <!-- KANAN: kandang interaktif -->
          <div class="hero3-side hero3-right">
            <div class="mini-coop" id="mini-coop">
              <img class="mc-layer mc-chicken mc-top" id="mc-top" src="./src/assets/kandang-ayam/clean/chicken-morning.png" alt="" draggable="false">
              <img class="mc-layer mc-egg mc-egg-t1" src="./src/assets/eggs/egg-trim.webp" alt="" draggable="false">
              <img class="mc-layer mc-egg mc-egg-t2" src="./src/assets/eggs/egg-trim.webp" alt="" draggable="false">
              <img class="mc-layer mc-chicken mc-bottom" id="mc-bottom" src="./src/assets/kandang-ayam/clean/chicken-morning.png" alt="" draggable="false">
              <img class="mc-layer mc-egg mc-egg-b1" src="./src/assets/eggs/egg-trim.webp" alt="" draggable="false">
              <img class="mc-layer mc-egg mc-egg-b2" src="./src/assets/eggs/egg-trim.webp" alt="" draggable="false">
              <img class="mc-layer mc-note mc-n1" src="./src/assets/kandang-ayam/clean/note-1.png" alt="" aria-hidden="true" draggable="false">
              <img class="mc-layer mc-note mc-n2" src="./src/assets/kandang-ayam/clean/note-2.png" alt="" aria-hidden="true" draggable="false">
              <img class="mc-layer mc-note mc-n3" src="./src/assets/kandang-ayam/clean/note-3.png" alt="" aria-hidden="true" draggable="false">
              <img class="mc-layer mc-zzz mc-z1" src="./src/assets/kandang-ayam/clean/zzz.png" alt="" aria-hidden="true" draggable="false">
              <img class="mc-layer mc-zzz mc-z2" src="./src/assets/kandang-ayam/clean/zzz.png" alt="" aria-hidden="true" draggable="false">
              <img class="mc-layer mc-coop" src="./src/assets/kandang-ayam/clean/coop.png" alt="Kandang ayam" draggable="false">
              <img class="mc-layer mc-lamp" id="mc-lamp" src="./src/assets/kandang-ayam/clean/lamp-off.png" alt="" draggable="false">
              <div class="mc-glow" id="mc-glow" aria-hidden="true"></div>
              <div class="mc-panel" id="mc-panel">
                <img id="mc-panel-img" src="./src/assets/kandang-ayam/clean/panel.png" alt="" draggable="false">
                <button class="mc-hit mc-hit--music" id="mc-btn-music" type="button" aria-pressed="false" aria-label="Putar musik"></button>
                <button class="mc-hit mc-hit--lamp" id="mc-btn-lamp" type="button" aria-pressed="false" aria-label="Nyalakan lampu"></button>
              </div>
            </div>
            <p class="side-label"><b>Kandang</b><span>Nyalakan lampu / musik</span></p>
          </div>

        </div>
      </section>
      <!-- ============ TICKER ============ -->
      <div class="ticker" aria-hidden="true">
        <div class="ticker-track">
          <span>Suhu</span><b>·</b><span>Kelembapan</span><b>·</b><span>Pakan</span><b>·</b><span>Valve air</span><b>·</b><span>Lampu</span><b>·</b><span>Musik</span><b>·</b><span>Notifikasi</span><b>·</b><span>Log admin</span><b>·</b>
          <span>Suhu</span><b>·</b><span>Kelembapan</span><b>·</b><span>Pakan</span><b>·</b><span>Valve air</span><b>·</b><span>Lampu</span><b>·</b><span>Musik</span><b>·</b><span>Notifikasi</span><b>·</b><span>Log admin</span><b>·</b>
        </div>
      </div>

      <!-- ============ STATISTIK ============ -->
      <section class="stats">
        <div class="shell stats-in">
          <div class="stat">
            <b><span data-count="12">12</span></b>
            <span class="stat-l">Ekor tercatat</span>
            <span class="stat-s">2 kandang aktif</span>
          </div>
          <div class="stat">
            <b><span data-count="4">4</span><em>/6</em></b>
            <span class="stat-l">Perangkat online</span>
            <span class="stat-s">Sensor &amp; aktuator</span>
          </div>
          <div class="stat">
            <b><span data-count="3">3</span></b>
            <span class="stat-l">Kandang dikelola</span>
            <span class="stat-s">Satu dasbor</span>
          </div>
          <div class="stat">
            <b>24/7</b>
            <span class="stat-l">Pemantauan</span>
            <span class="stat-s">Tanpa henti</span>
          </div>
        </div>
      </section>

      <!-- ============ DEMO ============ -->
      <section class="sec" id="demo">
        <div class="shell">
          <header class="sec-head">
            <span class="kicker">Coba sendiri</span>
            <h2>Ubah satu tombol,<br>lihat reaksinya.</h2>
            <p>Tiga aktuator di bawah memengaruhi suhu dan kelembapan kandang. Angka dan grafik ikut bergerak — persis seperti di panel pengguna.</p>
          </header>

          <div class="console">
            <div class="console-bar">
              <span class="pb-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="pb-title">simulasi · kandang-utama</span>
              <span class="pb-live"><i aria-hidden="true"></i>LIVE</span>
            </div>

            <div class="console-body">
              <div class="console-left">
                <div class="ro-grid">
                  <div class="ro">
                    <span class="ro-k">Suhu</span>
                    <b class="ro-v"><span id="demo-temp">28.4</span><small>°C</small></b>
                    <span class="ro-s" id="demo-temp-state">Dalam batas</span>
                  </div>
                  <div class="ro">
                    <span class="ro-k">Kelembapan</span>
                    <b class="ro-v"><span id="demo-hum">67</span><small>%</small></b>
                    <span class="ro-s">Ambang 55–75%</span>
                  </div>
                </div>

                <div class="acts">
                  <button class="act" type="button" data-demo-toggle="valve" aria-pressed="false">
                    <span class="act-top">
                      <span class="act-ico" aria-hidden="true"><span class="lottie" data-lottie="droplet" data-lottie-mode="state" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 6-10 6-10Z"/></svg></span></span></span>
                      <span class="act-sw" aria-hidden="true"><i></i></span>
                    </span>
                    <b class="act-n">Valve air</b>
                    <span class="act-s" data-demo-label="valve">Tertutup</span>
                  </button>

                  <button class="act" type="button" data-demo-toggle="lamp" aria-pressed="false">
                    <span class="act-top">
                      <span class="act-ico" aria-hidden="true"><span class="lottie" data-lottie="bulb" data-lottie-mode="state" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z"/></svg></span></span></span>
                      <span class="act-sw" aria-hidden="true"><i></i></span>
                    </span>
                    <b class="act-n">Lampu kandang</b>
                    <span class="act-s" data-demo-label="lamp">Mati</span>
                  </button>

                  <button class="act" type="button" data-demo-toggle="music" aria-pressed="false">
                    <span class="act-top">
                      <span class="act-ico" aria-hidden="true"><span class="lottie" data-lottie="music" data-lottie-mode="state" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg></span></span></span>
                      <span class="act-sw" aria-hidden="true"><i></i></span>
                    </span>
                    <b class="act-n">Musik klasik</b>
                    <span class="act-s" data-demo-label="music">Mati</span>
                  </button>
                </div>

                <div class="console-foot">
                  <button class="btn btn--ghost btn--sm" type="button" id="demo-reset">Atur ulang</button>
                  <span class="console-note" id="demo-note" role="status" aria-live="polite">Mode simulasi — tidak ada perangkat nyata.</span>
                </div>
              </div>

              <div class="console-right">
                <div class="ch-head">
                  <div>
                    <b>Tren 30 menit</b>
                    <small><span id="chart-points">6</span> titik terakhir</small>
                  </div>
                  <div class="ch-legend">
                    <span><i class="lg lg--t" aria-hidden="true"></i>Suhu</span>
                    <span><i class="lg lg--h" aria-hidden="true"></i>Kelembapan</span>
                  </div>
                </div>

                <svg class="chart" id="chart" viewBox="0 0 520 200" preserveAspectRatio="none" role="img" aria-label="Grafik tren suhu dan kelembapan kandang">
                  <defs>
                    <linearGradient id="gradTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style="stop-color: var(--ds-data-temp)" stop-opacity=".28"/>
                      <stop offset="100%" style="stop-color: var(--ds-data-temp)" stop-opacity="0"/>
                    </linearGradient>
                  </defs>
                  <g class="chart-grid" aria-hidden="true">
                    <line x1="0" y1="40" x2="520" y2="40"/>
                    <line x1="0" y1="100" x2="520" y2="100"/>
                    <line x1="0" y1="160" x2="520" y2="160"/>
                  </g>
                  <path id="chart-temp-area" fill="url(#gradTemp)"/>
                  <path id="chart-temp-line" fill="none" stroke="var(--ds-data-temp)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
                  <path id="chart-hum-line" fill="none" stroke="var(--ds-data-humidity)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="5 4"/>
                  <g id="chart-dots"></g>
                </svg>

                <div class="ch-axis" aria-hidden="true">
                  <span>30 mnt lalu</span><span>20 mnt</span><span>10 mnt</span><span>Sekarang</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ FITUR (bento) ============ -->
      <section class="sec sec--raised" id="fitur">
        <div class="shell">
          <header class="sec-head">
            <span class="kicker">Yang bisa dipantau</span>
            <h2>Enam hal<br>yang penting.</h2>
            <p>Setiap bagian kandang punya sensor atau aktuatornya sendiri — semuanya bermuara di satu layar.</p>
          </header>

          <div class="bento">
            <article data-lottie-host class="cell cell--wide cell--hero">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="thermo" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0Z"/></svg></span></span></span>
                <span class="cell-tag">Sensor</span>
              </div>
              <h3>Suhu &amp; kelembapan</h3>
              <p>Pembacaan udara kandang dengan penanda otomatis saat keluar dari ambang yang kamu atur.</p>
              <div class="cell-gauge" aria-hidden="true">
                <span class="cg-bar"><i style="width:58%"></i></span>
                <span class="cg-meta"><b>28.4 °C</b><small>24–32 °C</small></span>
              </div>
            </article>

            <article data-lottie-host class="cell">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="feed" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h16l-1.5 12h-13L4 8Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/></svg></span></span></span>
                <span class="cell-tag">Sensor</span>
              </div>
              <h3>Ketersediaan pakan</h3>
              <p>Status tempat pakan dan levelnya, plus notifikasi saat menipis.</p>
            </article>

            <article data-lottie-host class="cell">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="droplet" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 10a6 6 0 0 1-12 0c0-3.5 6-10 6-10Z"/></svg></span></span></span>
                <span class="cell-tag">Aktuator</span>
              </div>
              <h3>Valve air minum</h3>
              <p>Buka atau tutup aliran air langsung dari ponsel, tanpa masuk kandang.</p>
            </article>

            <article data-lottie-host class="cell">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="bulb" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z"/></svg></span></span></span>
                <span class="cell-tag">Aktuator</span>
              </div>
              <h3>Lampu kandang</h3>
              <p>Mode tetap merah + warm white, dengan jadwal nyala dan padam.</p>
            </article>

            <article data-lottie-host class="cell">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="music" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg></span></span></span>
                <span class="cell-tag">Aktuator</span>
              </div>
              <h3>Musik klasik</h3>
              <p>Putar musik untuk menenangkan ayam, lengkap dengan pengatur volume.</p>
            </article>

            <article data-lottie-host class="cell cell--wide">
              <div class="cell-top">
                <span class="cell-ico" aria-hidden="true"><span class="lottie" data-lottie="camera" data-lottie-mode="hover" data-lottie-active="false"><span class="lottie-fallback"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="2.5"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg></span></span></span>
                <span class="cell-tag cell-tag--soon">Segera</span>
              </div>
              <h3>Kamera kandang</h3>
              <p>Pratinjau area kandang langsung dari dasbor. Stream masih dalam pengembangan.</p>
              <div class="cell-strip" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
            </article>
          </div>
        </div>
      </section>

      <!-- ============ CARA KERJA ============ -->
      <section class="sec" id="cara">
        <div class="shell">
          <header class="sec-head sec-head--center">
            <span class="kicker">Cara kerja</span>
            <h2>Dari sensor<br>ke keputusan.</h2>
          </header>

          <ol class="steps">
            <li class="step">
              <span class="step-n" aria-hidden="true">01</span>
              <h3>Sensor membaca</h3>
              <p>ESP menempel di kandang dan mengirim suhu, kelembapan, serta level pakan secara berkala.</p>
            </li>
            <li class="step">
              <span class="step-n" aria-hidden="true">02</span>
              <h3>Ambang menilai</h3>
              <p>Setiap pembacaan dibandingkan dengan ambang yang kamu tentukan. Keluar batas, langsung jadi alert.</p>
            </li>
            <li class="step">
              <span class="step-n" aria-hidden="true">03</span>
              <h3>Kamu memutuskan</h3>
              <p>Buka valve, nyalakan lampu, atau putar musik — satu ketukan, tanpa masuk kandang.</p>
            </li>
          </ol>
        </div>
      </section>

      <!-- ============ SHOWCASE ============ -->
      <section class="sec sec--raised">
        <div class="shell showcase">
          <div class="showcase-copy">
            <span class="kicker">Dibuat untuk kandang nyata</span>
            <h2>Terbaca dari jauh,<br>sekali lirik.</h2>
            <p>Angka besar, warna status yang jelas, dan navigasi bawah untuk ibu jari. Tidak perlu zoom, tidak perlu scroll dua kali.</p>
            <ul class="checks">
              <li>Navigasi bawah di ponsel, sidebar di layar lebar</li>
              <li>Tema otomatis mengikuti jam: siang, sore, malam</li>
              <li>Notifikasi bisa ditandai satu per satu atau sekaligus</li>
            </ul>
            <a class="btn btn--solid" href="./index.html#/home">Coba panel pengguna →</a>
          </div>

          <div class="showcase-visual">
            <figure class="device">
              <span class="device-notch" aria-hidden="true"></span>
              <img src="./src/assets/stitch/coop-home.jpg" alt="Tampilan panel pengguna Smart Poultry di ponsel" width="1200" height="900" loading="lazy">
            </figure>
            <span class="device-chip"><span class="dot-live" aria-hidden="true"></span>Panel pengguna</span>
          </div>
        </div>
      </section>

      <!-- ============ PERBANDINGAN ============ -->
      <section class="sec">
        <div class="shell">
          <header class="sec-head sec-head--center">
            <span class="kicker">Kenapa Smart Poultry</span>
            <h2>Dari catatan kertas<br>ke satu layar.</h2>
            <p>Kandang yang dipantau manual kehilangan detail. Di sini semua tercatat, dan bisa dibuka dari mana saja.</p>
          </header>

          <div class="versus">
            <article class="vs vs--old">
              <span class="vs-tag">Cara lama</span>
              <h3>Catatan manual</h3>
              <ul class="vs-list">
                <li><span class="vs-x" aria-hidden="true"></span>Cek suhu harus masuk kandang</li>
                <li><span class="vs-x" aria-hidden="true"></span>Pakan habis baru ketahuan</li>
                <li><span class="vs-x" aria-hidden="true"></span>Riwayat hilang atau tidak tercatat</li>
                <li><span class="vs-x" aria-hidden="true"></span>Tidak ada peringatan dini</li>
              </ul>
              <p class="vs-foot">Data hilang begitu buku catatan selesai dipakai.</p>
            </article>

            <div class="vs-arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M12.5 5.5 19 12l-6.5 6.5"/></svg>
            </div>

            <article class="vs vs--new">
              <span class="vs-tag vs-tag--on">Smart Poultry</span>
              <h3>Satu layar</h3>
              <ul class="vs-list">
                <li><span class="vs-check" aria-hidden="true"></span>Suhu &amp; kelembapan terbaca langsung</li>
                <li><span class="vs-check" aria-hidden="true"></span>Notifikasi saat pakan menipis</li>
                <li><span class="vs-check" aria-hidden="true"></span>Setiap perubahan masuk log</li>
                <li><span class="vs-check" aria-hidden="true"></span>Ambang otomatis menjaga kandang</li>
              </ul>
              <a class="btn btn--gold btn--sm" href="./index.html#/signup">Coba sekarang</a>
            </article>
          </div>
        </div>
      </section>

      <!-- ============ FAQ ============ -->
      <section class="sec sec--raised" id="tanya">
        <div class="shell faq-wrap">
          <header class="sec-head">
            <span class="kicker">Pertanyaan</span>
            <h2>Yang sering<br>ditanyakan.</h2>
          </header>

          <div class="faq" id="faq">
            <details class="q" open>
              <summary>
                <span>Apakah ini sudah tersambung ke perangkat asli?</span>
                <span class="q-ico" aria-hidden="true"></span>
              </summary>
              <p>Belum. Ini prototipe front-end: seluruh angka di halaman ini adalah simulasi, dan data akun disimpan di penyimpanan lokal browser, bukan server.</p>
            </details>

            <details class="q">
              <summary>
                <span>Apa yang terjadi kalau suhu keluar dari ambang?</span>
                <span class="q-ico" aria-hidden="true"></span>
              </summary>
              <p>Pembacaan ditandai, status berubah warna, dan sebuah alert muncul di halaman Notifikasi. Kamu bisa mengubah ambangnya kapan saja di panel Aturan.</p>
            </details>

            <details class="q">
              <summary>
                <span>Bisakah dipakai di lebih dari satu kandang?</span>
                <span class="q-ico" aria-hidden="true"></span>
              </summary>
              <p>Bisa. Setiap kandang punya perangkat, ambang, dan log sendiri. Dasbor menampilkan ringkasan seluruh kandang dalam satu layar.</p>
            </details>

            <details class="q">
              <summary>
                <span>Apakah tema gelap bisa dimatikan?</span>
                <span class="q-ico" aria-hidden="true"></span>
              </summary>
              <p>Bisa. Tema mengikuti jam secara otomatis — siang, sore, malam — dan masih bisa diganti manual lewat tombol di kanan atas.</p>
            </details>
          </div>
        </div>
      </section>

      <!-- ============ CTA ============ -->
      <section class="cta">
        <div class="cta-glow" aria-hidden="true"></div>
        <div class="shell cta-in">
          <img class="cta-logo" src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="68" height="68" aria-hidden="true">
          <h2>Siap mencoba<br>kandangnya?</h2>
          <p>Masuk dengan akun demo, atau daftarkan akun pengguna sendiri.</p>
          <div class="cta-acts">
            <a class="btn btn--gold btn--lg" href="./index.html#/login">Masuk sekarang</a>
            <a class="btn btn--ghost btn--lg" href="./index.html#/signup">Buat akun</a>
          </div>
          <p class="cta-note">Gratis · data tersimpan di browser · tanpa kartu</p>
        </div>
      </section>
    </main>

    <footer class="foot">
      <div class="shell foot-in">
        <a class="brand" href="./landing.html" aria-label="Smart Poultry, ke beranda">
          <span class="brand-mark"><img src="./src/assets/logo-smart-poultry-mark-256.png" alt="" width="30" height="30" aria-hidden="true"></span>
          <b>Smart Poultry</b>
        </a>
        <nav class="foot-links" aria-label="Navigasi footer">
          <a href="./index.html#/login">Masuk</a>
          <a href="./index.html#/signup">Buat akun</a>
          <a href="./admin.html">Panel admin</a>
        </nav>
        <p class="foot-note">Belum tersambung ke backend, kamera, sensor, atau ESP. Bukan autentikasi produksi.</p>
      </div>
    </footer>`;
