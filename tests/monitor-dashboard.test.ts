import test from 'node:test';
import assert from 'node:assert/strict';
import type { MonitorDashboardModel, RenderHelpers } from '../src/ui-types.ts';

const series = { values: [27.6, 28.4], labels: ['08:00', '08:30'] };
const model: MonitorDashboardModel = {
  displayName: 'Rani',
  coopName: 'Kandang A',
  connectionLabel: 'Perangkat online',
  online: true,
  flockCount: '12',
  temperatureC: '28.4',
  humidityPercent: '67',
  pumpLabel: 'Mati',
  lightingLabel: 'Menyala',
  musicLabel: 'Mati',
  musicVolume: 45,
  temperature: series,
  humidity: series,
};

const helpers: RenderHelpers = {
  escapeHTML: (value) => String(value).replace(/[&<>"']/g, (character) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<string, string>)[character]!),
  icon: (name) => `<svg data-icon="${name}"></svg>`,
  sectionHeading: (title, detail, action = '') => `<header><h2>${title}</h2><p>${detail}</p>${action}</header>`,
  statePill: (label, tone) => `<span class="pill ${tone}">${label}</span>`,
  trendChart: (title, values, labels, unit) => `<article class="trend-card" data-title="${title}"><h3>${title}</h3><p>${values.length} points, ${labels[0]}-${labels.at(-1)} ${unit}</p></article>`,
};

test('monitor dashboard groups existing readings and omits out-of-scope telemetry', async () => {
  const module = await import('../src/monitor-dashboard.ts').catch(() => null);
  assert.equal(typeof module?.renderMonitorDashboard, 'function', 'monitor dashboard renderer must be available');

  const html = module!.renderMonitorDashboard(model, helpers);
  assert.match(html, /class="environment-masthead monitor-environment"/);
  assert.match(html, /28\.4/);
  assert.match(html, /67%/);
  assert.match(html, /Perangkat online/);
  assert.doesNotMatch(html, /pakan|valve/i);
  assert.match(html, /data-title="Suhu udara"/);
  assert.match(html, /data-title="Kelembapan udara"/);
  assert.match(html, /Lampu kandang/);
  assert.match(html, /Musik kandang/);
  assert.doesNotMatch(html, /Berat|Debit|YOLO|Riwayat|history/i);
  assert.doesNotMatch(html, /class="monitor-grid"/);
});
