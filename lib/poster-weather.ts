// The poster's weather: which composition the big disc wears, the hourly
// stations line along the bottom, the week's lollipops beside it, and the tag
// that says the one thing worth knowing. Pure, so every number the poster
// draws can be tested without a renderer. The drawing itself is
// components/poster-weather.tsx; the colours are app/poster.css.

import { isDaylight, type ConditionKind } from './weather';
import type { RibbonHour } from './forecast-summary';
import type { ForecastDay } from './daily-forecast';
import { COPENHAGEN, copenhagenHour } from './copenhagen';

// What the big disc is painted in, and what is laid over it. The disc never
// moves, so the composition never reflows; the weather changes its colour and
// its layers. Every tone is a class in app/poster.css, so day and night can
// share a layer and differ only in fill.
export type DiscTone = 'sun' | 'pale' | 'cloud' | 'grey' | 'dark' | 'snow' | 'night' | 'night-cloud' | 'night-snow';
export type HeroLayer = 'dome' | 'domes' | 'domes-dark' | 'dome-dark' | 'dome-darker' | 'dome-pale'
  | 'dots' | 'drops' | 'drops-heavy' | 'drops-few' | 'diamonds' | 'diamonds-few' | 'fog' | 'moon' | 'stars';
export type HeroSpec = { disc: DiscTone; ink: 'ink' | 'cream'; layers: HeroLayer[] };

const DAY: Record<ConditionKind, HeroSpec> = {
  clear: { disc: 'sun', ink: 'ink', layers: [] },
  partly: { disc: 'sun', ink: 'ink', layers: ['dome'] },
  cloudy: { disc: 'pale', ink: 'ink', layers: ['domes'] },
  overcast: { disc: 'cloud', ink: 'ink', layers: ['domes-dark'] },
  fog: { disc: 'pale', ink: 'ink', layers: ['fog'] },
  drizzle: { disc: 'grey', ink: 'ink', layers: ['dome-dark', 'dots'] },
  rain: { disc: 'grey', ink: 'ink', layers: ['dome-dark', 'drops'] },
  'heavy-rain': { disc: 'dark', ink: 'ink', layers: ['dome-darker', 'drops-heavy'] },
  sleet: { disc: 'grey', ink: 'ink', layers: ['dome-dark', 'drops-few', 'diamonds-few'] },
  snow: { disc: 'snow', ink: 'ink', layers: ['dome-pale', 'diamonds'] },
};

// At night the sun is gone, so the clear sky is a blue disc with a half moon,
// and anything cloudier is the same disc dimmed. The moon is only drawn where
// it could be seen.
const NIGHT: Record<ConditionKind, HeroSpec> = {
  clear: { disc: 'night', ink: 'cream', layers: ['moon', 'stars'] },
  partly: { disc: 'night', ink: 'cream', layers: ['moon', 'dome'] },
  cloudy: { disc: 'night-cloud', ink: 'cream', layers: ['domes'] },
  overcast: { disc: 'night-cloud', ink: 'cream', layers: ['domes-dark'] },
  fog: { disc: 'night-cloud', ink: 'cream', layers: ['fog'] },
  drizzle: { disc: 'night-cloud', ink: 'cream', layers: ['dome', 'dots'] },
  rain: { disc: 'night-cloud', ink: 'cream', layers: ['dome', 'drops'] },
  'heavy-rain': { disc: 'night-cloud', ink: 'cream', layers: ['dome-dark', 'drops-heavy'] },
  sleet: { disc: 'night-cloud', ink: 'cream', layers: ['dome', 'drops-few', 'diamonds-few'] },
  snow: { disc: 'night-snow', ink: 'cream', layers: ['diamonds'] },
};

export function heroSpec(kind: ConditionKind | null, night: boolean): HeroSpec {
  // No forecast yet, or none at all: a quiet grey disc, so the clock still has
  // its ground and nothing pretends to know the sky.
  if (!kind) return { disc: night ? 'night-cloud' : 'pale', ink: night ? 'cream' : 'ink', layers: [] };
  return (night ? NIGHT : DAY)[kind];
}

/**
 * A raindrop: a square turned 45 degrees with three corners rounded off, which
 * is a circle with two tangents meeting at its tip. The tangents leave the
 * circle at 45 degrees, so the point runs into the curve with no corner.
 *
 * The first drop was a triangle laid on a circle at its centre line, and the
 * triangle's sides met the circle at an angle you could see.
 */
export function teardropPath(cx: number, cy: number, r: number): string {
  const t = r * Math.SQRT1_2;
  const tip = cy - r * Math.SQRT2;
  const f = (n: number) => Number(n.toFixed(2));
  return `M${f(cx)} ${f(tip)} L${f(cx + t)} ${f(cy - t)} A${f(r)} ${f(r)} 0 1 1 ${f(cx - t)} ${f(cy - t)} Z`;
}

/**
 * The headline on its tilted tag, in at most two lines.
 *
 * The words are rainHeadline's (lib/forecast-summary.ts), so the poster and the
 * old card cannot disagree about when it rains. Broken at word boundaries,
 * filling the first line greedily; whatever does not fit goes on the second,
 * even past the limit, because a clipped headline is worse than a long one.
 */
export const TAG_LINE_CHARS = 17;

export function tagLines(text: string, limit = TAG_LINE_CHARS): string[] {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const first: string[] = [];
  while (words.length && [...first, words[0]].join(' ').length <= limit) first.push(words.shift() as string);
  // A single word longer than the limit still has to go somewhere.
  if (!first.length) first.push(words.shift() as string);
  return words.length ? [first.join(' '), words.join(' ')] : [first.join(' ')];
}

// The hourly forecast, drawn as a fourth transit line: one stop per hour, the
// temperature inside the stop, the line rising with it. Eight hours, because
// the week shares the footer.
export const STATION_HOURS = 8;

export type Station = {
  timestamp: number;
  label: string;
  temperature: number;
  // 0 at the coldest hour on screen, 1 at the warmest; the poster scales it.
  rise: number;
  kind: ConditionKind;
  night: boolean;
  // The icon is drawn only where the weather changes, so a steady afternoon
  // reads as a gap rather than eight copies of the same cloud.
  icon: boolean;
};

export function stations(ribbon: RibbonHour[], count = STATION_HOURS): Station[] {
  const window = ribbon.slice(0, count);
  if (!window.length) return [];
  const temperatures = window.map(entry => Math.round(entry.temperature));
  const low = Math.min(...temperatures);
  const span = Math.max(...temperatures) - low;
  return window.map((entry, index) => {
    // Half past, so an hour that straddles sunset is judged by most of it.
    const night = !isDaylight(entry.timestamp + 1_800_000);
    const previous = index > 0 ? window[index - 1] : null;
    const previousNight = previous ? !isDaylight(previous.timestamp + 1_800_000) : null;
    return {
      timestamp: entry.timestamp,
      label: index === 0 ? 'NOW' : String(copenhagenHour(entry.timestamp)).padStart(2, '0') + ':00',
      temperature: temperatures[index],
      // A flat day sits mid-height rather than on the floor.
      rise: span === 0 ? 0.5 : (temperatures[index] - low) / span,
      kind: entry.kind,
      night,
      icon: !previous || previous.kind !== entry.kind || previousNight !== night,
    };
  });
}

// The week as lollipops: each day's shape floats at its high on one scale
// shared by the whole week, and a stick hangs down to its low.
export type Lollipop = { date: string; label: string; kind: ConditionKind; high: number; low: number; top: number; bottom: number };

export function lollipops(days: ForecastDay[]): Lollipop[] {
  if (!days.length) return [];
  const highs = days.map(day => Math.round(day.high));
  const lows = days.map(day => Math.round(day.low));
  const floor = Math.min(...lows);
  const span = Math.max(1, Math.max(...highs) - floor);
  return days.map((day, index) => ({
    date: day.date,
    label: day.label.slice(0, 3).toUpperCase(),
    kind: day.kind,
    high: highs[index],
    low: lows[index],
    // Fractions of the shared scale, 1 at the week's warmest high.
    top: (highs[index] - floor) / span,
    bottom: (lows[index] - floor) / span,
  }));
}

// "FRIDAY 27 NOVEMBER" under the clock. Built from parts, so the order and the
// absence of a comma do not depend on how a browser's locale data happens to
// join them.
const longDate = new Intl.DateTimeFormat('en-GB', { timeZone: COPENHAGEN, weekday: 'long', day: 'numeric', month: 'long' });

export function posterDate(at: Date | number): string {
  const parts = Object.fromEntries(longDate.formatToParts(at).map(part => [part.type, part.value]));
  return (parts.weekday + ' ' + parts.day + ' ' + parts.month).toUpperCase();
}
