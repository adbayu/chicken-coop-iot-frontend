import { useEffect } from 'react';
import { initEggs } from './eggs-logic.ts';
import '../../tokens.css';
import '../../eggs.css';

export default function Eggs() {
  useEffect(() => initEggs(), []);

  return <>
    <header className="bar">
      <a className="back" href="/">← Kembali</a>
      <div className="title">
        <b>Ambil Telur</b>
        <span>Klik telur di dalam box untuk mengambilnya</span>
      </div>
      <div className="counter">
        <span className="c-label">Di box</span>
        <b id="count-in">9</b>
        <span className="c-sep">·</span>
        <span className="c-label">Terambil</span>
        <b id="count-taken">0</b>
      </div>
    </header>

    <main className="stage-wrap">
      <div className="stage" id="stage" role="application" aria-label="Area interaktif kandang telur">

        {/* dataran / meja */}
        <div className="ground" aria-hidden="true"></div>

        {/* BOX: 3 lapisan — belakang, telur, pinggir depan */}
        <div className="box" id="box">
          <img className="box-layer box-back" src="/src/assets/eggs/box-back-trim.webp" alt="" draggable={false} aria-hidden="true" />
          <div className="box-eggs" id="box-eggs"></div>
          <img className="box-layer box-front" src="/src/assets/eggs/box-front-trim.webp" alt="Box berisi telur" draggable={false} />
        </div>

        {/* telur di dataran */}
        <div className="floor-eggs" id="floor-eggs"></div>

        {/* telur yang sedang digenggam (mengikuti kursor) */}
        <img className="held-egg" id="held-egg" src="/src/assets/eggs/egg.webp" alt="" draggable={false} aria-hidden="true" />

        {/* petunjuk */}
        <p className="hint" id="hint">Arahkan kursor ke box, lalu klik telur untuk mengambilnya.</p>
      </div>
    </main>

    {/* aset tersembunyi untuk preload */}
    <div className="preload" aria-hidden="true">
      <img src="/src/assets/eggs/egg-trim.webp" alt="" />
      <img src="/src/assets/eggs/cracked-trim.webp" alt="" />
      <img src="/src/assets/eggs/box-back-trim.webp" alt="" />
      <img src="/src/assets/eggs/box-front-trim.webp" alt="" />
      <img src="/src/assets/eggs/hand.webp" alt="" />
      <img src="/src/assets/eggs/hand gripping transparent.webp" alt="" />
    </div>
  </>;
}
