/** Teks ringkas untuk dibagikan ke WhatsApp/Telegram/dll. Murni, tanpa DOM. */
import type { EggLog } from './api.ts';
import { dateLabel, layingRate, monthLabel, percent, summarize } from './egg-report.ts';

const stamp = (now: Date) => now.toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const n = (value: number) => value.toLocaleString('id-ID');

export interface StatusInfo {
  coopName: string; connectionLabel: string; flockCount: string; temperatureC: string; humidityPercent: string;
  pumpLabel: string; lightingLabel: string; musicLabel: string;
}

export function coopStatusText(m: StatusInfo, now = new Date()) {
  return [
    `🐔 *${m.coopName || 'Kandang'}* — kondisi ${stamp(now)}`,
    `🌡️ Suhu: ${m.temperatureC === '—' ? '—' : `${m.temperatureC}°C`}`,
    `💧 Kelembapan: ${m.humidityPercent === '—' ? '—' : `${m.humidityPercent}%`}`,
    `💡 Lampu: ${m.lightingLabel}`,
    `🚿 Pompa air: ${m.pumpLabel}`,
    `🎵 Musik: ${m.musicLabel}`,
    `🐓 Jumlah ayam: ${m.flockCount} ekor`,
    `📶 ${m.connectionLabel}`,
    '',
    '_Dikirim dari Smart Poultry_',
  ].join('\n');
}

export function eggDayText(coopName: string, log: EggLog) {
  return [
    `🥚 *Telur ${dateLabel(log.date)}* — ${coopName || 'Kandang'}`,
    `Jumlah: *${n(log.eggCount)} butir* dari ${n(log.flockCount)} ekor ayam (produksi ${percent(layingRate(log))})`,
    ...(log.note ? [`Catatan: ${log.note}`] : []),
    `Dicatat oleh ${log.updatedBy ?? '—'}`,
    '',
    '_Dikirim dari Smart Poultry_',
  ].join('\n');
}

/** Ringkasan bulan + 7 catatan terakhir (biar pesan tetap pendek). */
export function eggMonthText(coopName: string, month: string, logs: EggLog[]) {
  const sum = summarize(logs);
  const recent = [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  return [
    `🥚 *Rekap telur ${monthLabel(month)}* — ${coopName || 'Kandang'}`,
    `Total: *${n(sum.total)} butir* dalam ${sum.days} hari tercatat`,
    `Rata-rata: ${sum.average == null ? '—' : sum.average.toLocaleString('id-ID', { maximumFractionDigits: 1 })} butir/hari · produksi ${percent(sum.rate)}`,
    ...(recent.length ? ['', 'Catatan terakhir:', ...recent.map((log) => `• ${dateLabel(log.date)}: ${n(log.eggCount)} butir (${percent(layingRate(log))})`)] : []),
    '',
    '_Dikirim dari Smart Poultry_',
  ].join('\n');
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
/** Telegram mewajibkan parameter url; pakai alamat aplikasi. */
export const telegramUrl = (text: string, url: string) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
