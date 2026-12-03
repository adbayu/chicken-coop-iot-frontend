import type { MonitorDashboardModel, RenderHelpers } from './ui-types.ts';

export function renderMonitorDashboard(model: MonitorDashboardModel, helpers: Pick<RenderHelpers, 'escapeHTML' | 'icon' | 'sectionHeading' | 'statePill' | 'trendChart'>): string {
  const { escapeHTML, icon, sectionHeading, statePill, trendChart } = helpers;
  const tone = (label: string) => (label === 'Menyala' ? 'active' : 'neutral');
  const chart = (title: string, series: MonitorDashboardModel['temperature'], unit: string, color: string) => (series.values.length
    ? trendChart(title, series.values, series.labels, unit, color)
    : `<article class="trend-card"><div class="trend-card-head"><div><h3>${title}</h3><p>Belum ada pembacaan dalam 30 menit terakhir.</p></div><span class="trend-unit">${unit}</span></div></article>`);

  return `<div class="page-stack monitor-dashboard">
    <section class="environment-masthead monitor-environment" aria-label="Ringkasan sensor kandang">
      <div class="environment-main">
        <div class="environment-temperature"><span class="environment-kicker">${icon('activity')} Suhu kandang</span><div class="environment-reading"><strong>${model.temperatureC}</strong><small>°C</small></div><p>${escapeHTML(model.coopName)}</p></div>
        <div class="environment-divider" aria-hidden="true"></div>
        <div class="environment-humidity"><span class="environment-humidity-icon">${icon('water')}</span><div><small>Kelembapan</small><strong>${model.humidityPercent}%</strong><small>Udara kandang</small></div></div>
      </div>
      <div class="environment-statuses">
        <div class="environment-status"><span class="module-icon">${icon('activity')}</span><div><small>Koneksi</small>${statePill(model.connectionLabel, model.online ? 'active' : 'neutral')}</div></div>
        <div class="environment-status"><span class="module-icon">${icon('water')}</span><div><small>Pompa air</small>${statePill(model.pumpLabel, tone(model.pumpLabel))}</div></div>
      </div>
    </section>

    <section class="monitor-trend-section">${sectionHeading('Tren lingkungan kandang', 'Pembacaan sensor selama 30 menit terakhir.')}
      <div class="trend-grid">${chart('Suhu udara', model.temperature, '°C', 'var(--ds-data-temp)')}${chart('Kelembapan udara', model.humidity, '%', 'var(--ds-data-humidity)')}</div>
    </section>

    <section class="surface-card monitor-summary">${sectionHeading('Perangkat kandang', 'Status terakhir yang dilaporkan perangkat.')}
      <div class="device-status-list monitor-device-list">
        <div class="device-status-row"><span class="module-icon">${icon('light')}</span><div><strong>Lampu kandang</strong><small>Relay lampu</small></div>${statePill(model.lightingLabel, tone(model.lightingLabel))}</div>
        <div class="device-status-row"><span class="module-icon">${icon('music')}</span><div><strong>Musik kandang</strong><small>Volume ${model.musicVolume === null ? '—' : `${model.musicVolume}%`}</small></div>${statePill(model.musicLabel, tone(model.musicLabel))}</div>
      </div>
    </section>
  </div>`;
}
