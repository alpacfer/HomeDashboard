// The week: a column in the water for each day, crossed from top to top. What
// is on a column's top is in `standOn`, and each way from one to the next is
// an entry of WAYS.

import { WET_KINDS, type DayFact } from '@/lib/level/facts';
import { choose } from './numbers';
import { climb, CLIMB_RISE, ground, jump, run, spring, timed } from './pieces';
import { BASE } from './sizes';
import type { Level } from './state';

export type WeekProp =
  | { kind: 'day'; x: number; top: number; day: DayFact; hot: boolean }
  // The week: what is on a column's top; a rope bridge between two columns
  // at `y`; a sea serpent whose back is the arc from `x` to `x + w`; a whale
  // in the water between two columns, its spout under her from `x0` to `x1`;
  // the weekend's bunting; and the hang-glider parked on the warmest column,
  // flown to `land`.
  | { kind: 'summit'; x: number; top: number; what: 'parasol' | 'snowcap' | 'waterfall' | 'picnic' | 'lighthouse' }
  | { kind: 'rope'; x: number; w: number; y: number }
  | { kind: 'serpent'; x: number; w: number; y0: number; y1: number; h: number }
  | { kind: 'whale'; x: number; x0: number; x1: number }
  | { kind: 'bunting'; x: number; w: number; y: number; top0: number; top1: number }
  | { kind: 'glider'; x: number; y: number; land: number };

export const COLUMN_WIDTH = 46;
const COLUMN_PITCH = 56;
// The pitch of two columns with room between them for a bridge, a serpent or a whale.
const WIDE_PITCH = 84;
// The ways from one column to the next, by name, so a wish can ask for one:
// to a top about as high, and up to a much higher one.
export const CROSSINGS = ['hop', 'rope', 'serpent'] as const;
export const TALLER = ['ledge', 'whale'] as const;
export const PARASOL_TALL = 22;
const SNOW_SLIDE = 12, SNOW_PACE = 1.4;
const WHALE_PACE = 0.7, WHALE_LIFT = 8;
const GLIDE_PACE = 1.3;
// The glider climbs this far over the warmest top in its first GLIDE_RISE
// pixels, and she lets go of it GLIDE_DROP pixels short of where she lands.
export const GLIDE_UP = 14, GLIDE_RISE = 26, GLIDE_DROP = 56;
export const SERPENT_EDGE = 22;
const WEEKEND = ['SAT', 'SUN'];

// The week as it is laid out: the days, how high each one's top is, where each
// column stands and how she goes on from it, which day is the warmest and
// whether a hang-glider is parked there, and where the far bank begins.
type Week = { days: DayFact[]; tops: number[]; centres: number[]; ways: Way[]; hottest: number; glider: boolean; end: number };
type Way = 'hop' | 'rope' | 'serpent' | 'ledge' | 'whale' | 'glide';

// Hopped onto and hopped off, which is what a parasol or a snow cap needs. Off
// the last column she hops to the bank.
const hopped = (week: Week, i: number) => week.ways[i - 1] === 'hop' && (i === week.days.length - 1 || week.ways[i] === 'hop');
const hasParasol = (week: Week, i: number) => week.days[i].kind === 'clear' && hopped(week, i) && !(week.glider && i === week.hottest);
const isCapped = (week: Week, i: number) => week.days[i].kind === 'snow' && hopped(week, i);
// Where her feet are on column `i`.
const footing = (week: Week, i: number) => hasParasol(week, i) ? week.tops[i] - PARASOL_TALL : week.tops[i];

// ---------- laying it out ----------

// How she gets from each column to the next.
function waysOver(l: Level, tops: number[], glideFrom: number) {
  const ways: Way[] = [];
  for (let i = 0; i < tops.length - 1; i++) {
    const rise = tops[i] - tops[i + 1];
    ways.push(i >= glideFrom ? 'glide'
      : rise >= CLIMB_RISE ? choose(l, 'taller', TALLER)
      : Math.abs(rise) <= 1 ? choose(l, 'crossing', CROSSINGS, [1, 1.5, 1])
      : choose(l, 'crossing', ['hop', 'serpent'], [2, 1]));
  }
  return ways;
}

// Seven columns standing in the water, one a day, each as tall as the day is
// warm and with the day written down its face: the name, the weather, the
// high and the low. She crosses the week from top to top. Each column rises
// out of the water as she comes (see weekSink), and its top follows its day's
// weather: a parasol bounced off on a clear day, a snow cap slid across, a
// waterfall off a wet one. The weekend has a picnic and bunting, and the
// warmest day a lighthouse. Between two columns she hops; or crosses a rope
// bridge between two days alike, or a sea serpent's back; up to a much warmer
// day she climbs, or a whale's spout lifts her; and from the warmest day, now
// and then, she takes a hang-glider over the rest of the week.
export function genWeek(l: Level, days: DayFact[]) {
  const x = l.genX, first = x + 86, n = days.length;
  const highs = days.map(day => day.high);
  const coolest = Math.min(...highs), warmest = Math.max(...highs);
  const scale = Math.min(3, 24 / Math.max(1, warmest - coolest));
  const tops = highs.map(high => Math.round(BASE - 50 - (high - coolest) * scale));
  const hottest = highs.indexOf(warmest);
  const glider = hottest <= n - 3 && choose(l, 'glider', ['glider', 'grounded'], [1, 2]) === 'glider';
  const ways = waysOver(l, tops, glider ? hottest : n);
  const centres = [first];
  for (let i = 0; i < n - 1; i++) centres.push(centres[i] + (['rope', 'serpent', 'whale'].includes(ways[i]) ? WIDE_PITCH : COLUMN_PITCH));
  const end = centres[n - 1] + 34;
  const week: Week = { days, tops, centres, ways, hottest, glider, end };
  ground(l, x, 56, BASE, 'stone');
  spring(l, x + 34, BASE);
  l.jumps.push(jump(x + 34, first - 16, Math.max(16, Math.round((BASE - tops[0]) * 0.36) + 6)));
  for (let i = 0; i < n; i++) {
    standOn(l, week, i);
    // Under the glider she does not touch the columns.
    if (ways[i - 1] === 'glide') continue;
    if (i === n - 1) l.jumps.push(jump(centres[i] + (isCapped(week, i) ? SNOW_SLIDE : 0), centres[i] + 54, Math.round((BASE - tops[i]) * 0.45) + 2));
    else WAYS[ways[i]](l, week, i);
  }
  bunting(l, week);
  ground(l, end, 50, BASE, 'stone');
  const length = end + 50 - x;
  l.genX += length;
  run(l, length);
}

// Column `i`, with its day written on it, and what is on its top.
function standOn(l: Level, week: Week, i: number) {
  const day = week.days[i], cx = week.centres[i], top = week.tops[i], hot = i === week.hottest;
  ground(l, cx - COLUMN_WIDTH / 2, COLUMN_WIDTH, top, 'column');
  l.props.push({ kind: 'day', x: cx, top, day, hot });
  const wet = WET_KINDS.includes(day.kind), snow = day.kind === 'snow';
  if (wet) l.props.push({ kind: 'summit', x: cx, top, what: 'waterfall' });
  if (snow) l.props.push({ kind: 'summit', x: cx, top, what: 'snowcap' });
  if (WEEKEND.includes(day.label) && !wet && !snow) l.props.push({ kind: 'summit', x: cx, top, what: 'picnic' });
  if (hot) l.props.push({ kind: 'summit', x: cx, top, what: 'lighthouse' });
  if (hasParasol(week, i)) {
    l.props.push({ kind: 'summit', x: cx, top, what: 'parasol' });
    ground(l, cx - 3, 6, top - PARASOL_TALL, 'grass', { hidden: true });
  }
  if (isCapped(week, i)) l.genT += timed(l, cx - SNOW_SLIDE, cx + SNOW_SLIDE, SNOW_PACE, 'slide');
}

// The way off column `i` to the next one.
const WAYS: Record<Way, (l: Level, week: Week, i: number) => void> = {
  hop: (l, week, i) => {
    const from = footing(week, i), to = footing(week, i + 1), leave = isCapped(week, i) ? SNOW_SLIDE : 0, land = isCapped(week, i + 1) ? SNOW_SLIDE : 0;
    // An arc from one height to another has to clear the corner it leaves or the
    // corner it reaches, whichever is the higher.
    l.jumps.push(jump(week.centres[i] + leave, week.centres[i + 1] - land, Math.max(14, Math.round(Math.abs(from - to) * 0.5) + 8)));
  },
  ledge: (l, { centres }, i) => { l.genT += climb(l, centres[i], centres[i + 1] - COLUMN_WIDTH / 2); },
  rope: (l, { centres, tops }, i) => {
    const from = centres[i] + COLUMN_WIDTH / 2, w = centres[i + 1] - COLUMN_WIDTH / 2 - from;
    ground(l, from, w, tops[i], 'wood', { hidden: true });
    l.props.push({ kind: 'rope', x: from, w, y: tops[i] });
  },
  serpent: (l, { centres, tops }, i) => {
    const from = centres[i] + SERPENT_EDGE, to = centres[i + 1] - SERPENT_EDGE, h = Math.max(10, Math.round(Math.abs(tops[i] - tops[i + 1]) * 0.5) + 6);
    l.jumps.push(jump(from, to, h, 'arch'));
    l.props.push({ kind: 'serpent', x: from, w: to - from, y0: tops[i], y1: tops[i + 1], h });
  },
  whale: (l, { centres }, i) => {
    const from = centres[i] + 20, to = centres[i + 1] - 10;
    l.jumps.push(jump(from, to, WHALE_LIFT, 'lift'));
    l.props.push({ kind: 'whale', x: Math.round((centres[i] + COLUMN_WIDTH / 2 + centres[i + 1] - COLUMN_WIDTH / 2) / 2), x0: from, x1: to });
    l.genT += timed(l, from, to, WHALE_PACE, 'lift');
  },
  // Over the rest of the week, to the bank.
  glide: (l, { centres, tops, end }, i) => {
    const from = centres[i], to = end + 46;
    l.props.push({ kind: 'glider', x: from, y: tops[i], land: to });
    l.jumps.push(jump(from, to, GLIDE_UP, 'glide'));
    l.genT += timed(l, from, to, GLIDE_PACE, 'glide');
  },
};

// The weekend's bunting, strung between its two columns, unless the glider is over them.
function bunting(l: Level, { days, tops, centres, hottest, glider }: Week) {
  const saturday = days.findIndex(day => day.label === 'SAT');
  if (saturday >= 0 && days[saturday + 1]?.label === 'SUN' && !(glider && saturday + 1 > hottest)) {
    l.props.push({ kind: 'bunting', x: centres[saturday], w: centres[saturday + 1] - centres[saturday], y: Math.min(tops[saturday], tops[saturday + 1]) - 50, top0: tops[saturday], top1: tops[saturday + 1] });
  }
}

// ---------- where a column is now ----------

// How far a column of the week is still down in the water: all the way until
// she is WEEK_NEAR + WEEK_SPAN short of it, and up by the time she is WEEK_NEAR
// short, well before any move onto it begins.
export const WEEK_NEAR = 96, WEEK_SPAN = 70, WEEK_SINK = 96;
export function weekSink(l: Level, cx: number) {
  return Math.round(Math.max(0, Math.min(1, (cx - COLUMN_WIDTH / 2 - l.x - WEEK_NEAR) / WEEK_SPAN)) * WEEK_SINK);
}
