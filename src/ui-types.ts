import type { getDashboardModel, toChartSeries } from './state.ts';

export type PageId = 'login' | 'signup' | 'home' | 'monitor' | 'controls' | 'camera' | 'notifications' | 'profile';

/** Fungsi pembantu markup yang dilewatkan main.ts ke modul tampilan (juga ditiru di test). */
export interface RenderHelpers {
  escapeHTML: (value: unknown) => string;
  icon: (name: string, className?: string) => string;
  sectionHeading: (title: string, detail?: string, action?: string) => string;
  statePill: (label: string, tone?: string) => string;
  trendChart: (title: string, values: number[], labels: string[], unit: string, color: string) => string;
}

export type HomeDashboardModel = ReturnType<typeof getDashboardModel>;

export type MonitorDashboardModel = HomeDashboardModel & {
  temperature: ReturnType<typeof toChartSeries>;
  humidity: ReturnType<typeof toChartSeries>;
};
