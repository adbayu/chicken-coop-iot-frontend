import type { getHomeDashboardModel } from './state.ts';

/** Fungsi pembantu markup yang dilewatkan main.ts ke modul tampilan (juga ditiru di test). */
export interface RenderHelpers {
  escapeHTML: (value: unknown) => string;
  icon: (name: string, className?: string) => string;
  sectionHeading: (title: string, detail?: string, action?: string) => string;
  statePill: (label: string, tone?: string) => string;
  trendChart: (title: string, values: number[], labels: string[], unit: string, color: string) => string;
}

export type HomeDashboardModel = ReturnType<typeof getHomeDashboardModel>;

/** Subset yang dipakai tampilan monitor: pembacaan sensor + deret grafik. */
export type MonitorDashboardModel = Pick<
  HomeDashboardModel,
  'temperatureC' | 'humidityPercent' | 'feedLabel' | 'valveLabel' | 'lightingLabel' | 'musicLabel' | 'musicVolume'
> & {
  temperatureSeries: number[];
  humiditySeries: number[];
  chartLabels: string[];
};
