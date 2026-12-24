// The forecast as the pages show it: the hours ahead and what they come to.

import { buildRibbon, rainHeadline, type RibbonHour } from './forecast-summary';
import type { ConditionKind, WeatherHour } from './weather';

export type ForecastView = {
  ribbon: RibbonHour[];
  headline: string;
  wet: boolean;
  temperature: number;
  kind: ConditionKind;
  high: number;
  low: number;
};

// Built once an hour by the component, not every frame: the window only moves
// on the hour. Null rather than a short window, as ./forecast-summary.ts does.
export function forecastView(hours: WeatherHour[] | null, now: Date): ForecastView | null {
  if (!hours?.length) return null;
  const at = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
  const ribbon = buildRibbon(hours, at);
  if (!ribbon.length) return null;
  const headline = rainHeadline(ribbon, at);
  const temperatures = ribbon.map(entry => entry.temperature);
  return {
    ribbon,
    headline: headline?.text ?? '',
    wet: headline?.wet ?? false,
    temperature: ribbon[0].temperature,
    kind: ribbon[0].kind,
    high: Math.max(...temperatures),
    low: Math.min(...temperatures),
  };
}
