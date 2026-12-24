// The light outside, which every page paints by: night, dawn, day or dusk.

import { solarElevation } from '@/lib/data/weather';
import { copenhagenHour } from './copenhagen';

export const LIGHTS = ['night', 'dawn', 'day', 'dusk'] as const;
export type Light = (typeof LIGHTS)[number];

// Civil twilight either side of the horizon is dawn or dusk, by the half of
// the day it falls in. Computed, like lib/data/weather.ts's isDaylight, rather than
// asked of a provider.
export function lightAt(timestamp: number): Light {
  const elevation = solarElevation(timestamp);
  if (elevation > 6) return 'day';
  if (elevation < -6) return 'night';
  return copenhagenHour(timestamp) < 12 ? 'dawn' : 'dusk';
}
