import { useEffect } from 'react';
import { initKandang } from './kandang-logic.ts';
import '../../tokens.css';
import '../../kandang.css';

export default function Kandang() {
  useEffect(() => initKandang(), []);

  return <>
    <header className="bar">
      <a className="back" href="/">← Kembali</a>
      <div className="title">
        <b>Kandang Interaktif</b>
        <span>Coba nyalakan lampu atau musiknya</span>
      </div>
      <div className="clock" id="clock">--:--</div>
    </header>

    <main className="stage-wrap">
      <div className="stage" id="stage">

        {/* kandang + ayam + lampu */}
        <div className="coop" id="coop">
          {/* ayam + telur + efek, semuanya di belakang kandang */}
          <img className="layer chicken chicken--top" id="chicken-top"
               src="/src/assets/kandang-ayam/clean/chicken-morning.png" alt="" draggable={false} />
          <img className="layer egg egg--top-1" src="/src/assets/eggs/egg-trim.webp" alt="" draggable={false} />
          <img className="layer egg egg--top-2" src="/src/assets/eggs/egg-trim.webp" alt="" draggable={false} />

          <img className="layer chicken chicken--bottom" id="chicken-bottom"
               src="/src/assets/kandang-ayam/clean/chicken-morning.png" alt="" draggable={false} />
          <img className="layer egg egg--bottom-1" src="/src/assets/eggs/egg-trim.webp" alt="" draggable={false} />
          <img className="layer egg egg--bottom-2" src="/src/assets/eggs/egg-trim.webp" alt="" draggable={false} />

          {/* not musik: muncul saat musik nyala */}
          <img className="layer note note--1" src="/src/assets/kandang-ayam/clean/note-1.png" alt="" aria-hidden="true" draggable={false} />
          <img className="layer note note--2" src="/src/assets/kandang-ayam/clean/note-2.png" alt="" aria-hidden="true" draggable={false} />
          <img className="layer note note--3" src="/src/assets/kandang-ayam/clean/note-3.png" alt="" aria-hidden="true" draggable={false} />
          <img className="layer note note--4" src="/src/assets/kandang-ayam/clean/note-4.png" alt="" aria-hidden="true" draggable={false} />
          <img className="layer note note--5" src="/src/assets/kandang-ayam/clean/note-5.png" alt="" aria-hidden="true" draggable={false} />

          {/* zzz: muncul saat tidur */}
          <img className="layer zzz zzz--top" id="zzz-top" src="/src/assets/kandang-ayam/clean/zzz.png" alt="" aria-hidden="true" draggable={false} />
          <img className="layer zzz zzz--bottom" id="zzz-bottom" src="/src/assets/kandang-ayam/clean/zzz.png" alt="" aria-hidden="true" draggable={false} />

          <img className="layer coop-bg" src="/src/assets/kandang-ayam/clean/coop.png" alt="Kandang ayam" draggable={false} />

          {/* lampu di depan kandang */}
          <img className="layer lamp" id="lamp"
               src="/src/assets/kandang-ayam/clean/lamp-off.png" alt="" draggable={false} />
          <div className="lamp-glow" id="lamp-glow" aria-hidden="true"></div>

          {/* panel tombol: menempel di tiang kiri kandang */}
          <div className="panel" id="panel">
            <img className="panel-img" id="panel-img" src="/src/assets/kandang-ayam/clean/panel.png" alt="" draggable={false} />
            <button className="panel-hit panel-hit--music" id="btn-music" type="button" aria-pressed="false" aria-label="Putar musik"></button>
            <button className="panel-hit panel-hit--lamp" id="btn-lamp" type="button" aria-pressed="false" aria-label="Nyalakan lampu"></button>
          </div>
        </div>

        <p className="hint" id="hint">Lampu mati · musik mati · ayam sedang santai</p>
      </div>
    </main>

    <audio id="music" loop preload="none">
      <source src="/src/assets/kandang-ayam/clean/coop-music.ogg" type="audio/ogg" />
    </audio>
  </>;
}
