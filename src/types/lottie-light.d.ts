// build light (SVG saja) tidak membawa tipe sendiri; tipenya sama dengan paket utama.
declare module 'lottie-web/build/player/lottie_light' {
  import lottie from 'lottie-web';
  export default lottie;
}
