// The colour of the sky and of the haze under each condition.
import type { ConditionKind } from '@/lib/data/weather';
import type { Light } from '@/lib/shared/light';
import { mix } from './colour';

// Amount of direct sunlight, distance where haze starts, metres to full
// haze, sky opacity. Only the current hour drives this, never the headline
// about rain later in the day.
const air: Record<ConditionKind, number[]> = {
  clear: [1, 36, 238, 0],
  partly: [0.82, 24, 185, 0.13],
  cloudy: [0.34, 18, 162, 0.55],
  overcast: [0, 14, 145, 0.9],
  fog: [0, 1, 55, 1],
  drizzle: [0, 12, 126, 0.86],
  rain: [0, 9, 112, 0.95],
  'heavy-rain': [0, 5, 84, 1],
  sleet: [0, 8, 90, 0.98],
  snow: [0, 6, 97, 1],
};

export function atmosphere(kind: ConditionKind, light: Light) {
  const [sun, start, range, cloud] = air[kind];
  const night = light === 'night',
    winter = kind === 'snow' || kind === 'sleet',
    fog = kind === 'fog';
  const low = night
    ? [70, 73, 118]
    : light === 'day'
      ? [255, 227, 181]
      : light === 'dawn'
        ? [255, 190, 154]
        : [255, 161, 103];
  const high = night
    ? [13, 21, 59]
    : light === 'day'
      ? [53, 142, 209]
      : light === 'dawn'
        ? [95, 131, 192]
        : [137, 92, 155];
  const haze = night
    ? fog
      ? [83, 94, 124]
      : winter
        ? [79, 97, 132]
        : [51, 62, 90]
    : fog
      ? [195, 206, 214]
      : winter
        ? [205, 220, 236]
        : kind === 'heavy-rain'
          ? [128, 150, 175]
          : [170, 190, 209];
  const ceiling = night
    ? [22, 32, 55]
    : fog
      ? [156, 176, 194]
      : winter
        ? [136, 159, 189]
        : kind === 'heavy-rain'
          ? [47, 63, 92]
          : [80, 103, 133];
  const top = high.map((v, i) => mix(v, ceiling[i], cloud));
  const horizon = low.map((v, i) => mix(v, haze[i], cloud));
  const base = night ? [0.32, 0.4, 0.65] : light === 'day' ? [1.1, 1.02, 0.92] : [1.12, 0.8, 0.67];
  const muted = winter
    ? [0.83, 0.89, 1]
    : fog
      ? [0.81, 0.86, 0.92]
      : kind === 'heavy-rain'
        ? [0.54, 0.63, 0.79]
        : [0.7, 0.78, 0.9];
  const tint = night ? base : base.map((v, i) => mix(v, muted[i], cloud));
  return { kind, night, sun, start, hazeRate: 31 / range, cloud, top, horizon, tint };
}
export type Air = ReturnType<typeof atmosphere>;
