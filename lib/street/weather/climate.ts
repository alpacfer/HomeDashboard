// How wet and how white the street is, from one forecast to the next.
import type { ForecastView } from '@/lib/data/forecast-view';
import { clamp } from './colour';

// These are visual coverage fractions, not observed snow depths. Keep only
// two numbers between forecasts. A cold pavement retains snow, a warm one
// thaws into water which then evaporates. No timer or history buffer.
export class GroundWeather {
  private at?: number;
  private cover = 0;
  private wet = 0;

  update(view: ForecastView | null, seconds: number) {
    const kind = view?.kind ?? 'partly',
      hour = view?.ribbon[0];
    const mm = hour?.millimetres ?? 0;
    const rain =
      kind === 'heavy-rain'
        ? 1
        : kind === 'rain'
          ? 0.45 + 0.32 * clamp(mm / 4)
          : kind === 'drizzle'
            ? 0.18
            : kind === 'sleet'
              ? 0.4
              : 0;
    const snow = kind === 'snow' ? 0.5 + 0.5 * clamp(mm / 2) : kind === 'sleet' ? 0.33 : 0;
    const temperature = view?.temperature ?? 8,
      wind = Math.min(16, hour?.windSpeed ?? 2);
    const bearing = ((hour?.windFrom ?? 255) * Math.PI) / 180;
    // Frozen frames have no simulation clock. Read the current hour afresh
    // so a past shower cannot stay on screen forever in reduced motion.
    const first = !view || seconds === 0 || this.at === undefined || seconds < this.at;
    const elapsed = first ? 0 : seconds - (this.at ?? seconds);
    this.at = view ? seconds : undefined;
    const load = snow * clamp(1.05 - 0.13 * Math.max(0, temperature));
    const melt = Math.min(this.cover, elapsed * (Math.max(0, temperature) * 0.00016 + rain * 0.001));
    const packed = Math.min(load * 1.45, this.cover + elapsed * load * 0.0009);
    this.cover = first ? load : clamp(Math.max(load * 0.6, Math.max(this.cover, packed) - melt));
    const drying = (0.00025 + Math.max(0, temperature) * 0.00004 + wind * 0.00002) * (kind === 'clear' ? 1.5 : 1);
    const filling = Math.min(rain * 1.5, this.wet + elapsed * rain * 0.0012);
    this.wet = first
      ? rain
      : clamp(Math.max(rain * 0.68, Math.max(this.wet, filling) + melt - (rain ? 0 : elapsed * drying)));
    return {
      kind,
      rain,
      snow,
      cover: this.cover,
      wet: this.wet,
      seconds,
      wx: -Math.sin(bearing) * wind,
      wz: Math.cos(bearing) * wind,
    };
  }
}
export type Climate = ReturnType<GroundWeather['update']>;
