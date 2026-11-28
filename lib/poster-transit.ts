// The poster's departures: each direction is a line on a transit map, its stops
// are the departures of the next hour at the clock time they leave, and the
// distance along the line is time. This works out where every mark and every
// word goes, in the poster's own 1280 x 720 units, so that none of them lands
// on another. Pure; the drawing is components/poster-transit.tsx.

import type { Departure } from './transit';
import { copenhagenClock } from './copenhagen';

// Only the next hour. Further ahead the stops crowd the right edge and say
// nothing anybody standing in the hall needs.
export const POSTER_WINDOW_MIN = 60;

// The line's geometry. Minute 0 sits just right of the line's badge; minute 60
// ends 96 units short of the edge, so the last clock time never touches it.
export const LINE = {
  badgeX: 548,
  badgeWidth: 48,
  // Where the bar starts: the badge's right edge. Nothing may be written left
  // of it.
  barX: 596,
  x0: 626,
  pxPerMin: 9.3,
  end: 1280,
  // The destination is set flush right against this.
  labelRight: 1250,
} as const;

// The marks: the next departure is a filled dot, every other one a ring whose
// stroke adds to its radius. Two marks keep this much paper between them.
export const DOT_R = 16;
export const RING_R = 10;
const RING_OUTER = RING_R + 2.5;
export const MARK_GAP = 4;

// Text widths, measured in Chrome at the poster's sizes in Space Grotesk 700
// and rounded up a little: a clock time in 26 px is 72.2 wide and the next
// departure's in 32 px is 88.9 (tabular figures, so every time is the same);
// the countdown and the destination are estimated per character, which
// over-reads short strings slightly and never under-reads. `npm run audit`
// measures the real boxes on the crowded board and fails if any two touch.
const TIME_W = 74;
const NEXT_TIME_W = 90;
export const countdownWidth = (text: string) => text.length * 10.5 + 14;
export const destinationWidth = (text: string) => text.length * 15.8;
// Air between two labels, and between a label and the badge or the edge.
const LABEL_AIR = 8;
const EDGE_AIR = 10;

export type Stop = {
  id: string;
  minutes: number;
  // Where the mark is drawn. Its time, unless it had to step aside for a
  // bus bunched against it.
  x: number;
  label: string;
  // Where its clock time is centred: over the mark, unless that would run the
  // time into the badge or off the edge.
  labelX: number;
  next: boolean;
  // Whole minutes behind the timetable, 0 when on time or early.
  late: number;
  cancelled: boolean;
  // Whole minutes until it leaves.
  countdown: number;
  showLabel: boolean;
};

// What the next departure says above its dot, and where.
export type Countdown = { text: string; x: number; late: boolean };

export type Direction = { stops: Stop[]; countdown: Countdown | null };

const at = (minutes: number) => LINE.x0 + minutes * LINE.pxPerMin;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/**
 * Spread marks along the line so no two overlap, moving each as little as
 * possible from its time. Bunched buses are a real state (a late bus caught by
 * the next one is the commonest), and drawing one ring over another hides that
 * there are two. Each pair needs `gaps[i]` between centres; within those, the
 * positions are the least-squares fit to where the marks want to be, which is
 * isotonic regression once every gap is subtracted out. A cluster stays
 * centred on its times rather than being pushed to the right, and nothing goes
 * left of `low` or right of `high`.
 */
export function spread(wanted: number[], gaps: number[], low: number, high: number): number[] {
  if (!wanted.length) return [];
  const offset = wanted.map((_, index) => gaps.slice(0, index).reduce((sum, gap) => sum + gap, 0));
  // Pool adjacent violators: blocks of equal shifted position, each at the
  // mean of its members' targets.
  const blocks: { sum: number; count: number }[] = [];
  wanted.forEach((value, index) => {
    blocks.push({ sum: value - offset[index], count: 1 });
    while (blocks.length > 1) {
      const last = blocks[blocks.length - 1];
      const before = blocks[blocks.length - 2];
      if (before.sum / before.count <= last.sum / last.count) break;
      blocks.pop();
      before.sum += last.sum;
      before.count += last.count;
    }
  });
  const shifted = blocks.flatMap(block => Array(block.count).fill(block.sum / block.count) as number[]);
  const top = high - offset[offset.length - 1];
  return shifted.map((value, index) => clamp(value, low, top) + offset[index]);
}

const upcoming = (board: Departure[] | undefined, now: number, window: number) => (board ?? [])
  .filter(departure => departure.expected >= now && departure.expected - now <= window * 60_000)
  .sort((a, b) => a.expected - b.expected);

/**
 * One direction's stops and the next departure's countdown: every departure
 * still to come within the window, placed at its expected time, the next one
 * that is actually running marked, and labels dropped where two would
 * overprint.
 *
 * A cancelled departure stays on the line, as a red ring at the time it would
 * have left, because a gap in the timetable is news. It is never "next": a
 * countdown to a bus that is not coming is the one number that sends somebody
 * to the stop for nothing.
 *
 * `destination` is the words set flush right above the line. The countdown
 * shares that band, so a next bus most of an hour away has its countdown moved
 * left until it clears them.
 */
export function routeStops(board: Departure[] | undefined, now: number, destination = '', window = POSTER_WINDOW_MIN): Direction {
  const departures = upcoming(board, now, window);
  const nextIndex = departures.findIndex(departure => !departure.cancelled);
  const radius = (index: number) => index === nextIndex ? DOT_R : RING_OUTER;
  const xs = spread(
    departures.map(departure => at((departure.expected - now) / 60_000)),
    departures.slice(1).map((_, index) => radius(index) + radius(index + 1) + MARK_GAP),
    LINE.x0,
    LINE.end - RING_OUTER - EDGE_AIR,
  );

  const stops: Stop[] = departures.map((departure, index) => {
    const next = index === nextIndex;
    const half = (next ? NEXT_TIME_W : TIME_W) / 2;
    return {
      id: departure.id,
      minutes: (departure.expected - now) / 60_000,
      x: xs[index],
      label: copenhagenClock(departure.cancelled ? departure.scheduled : departure.expected),
      labelX: clamp(xs[index], LINE.barX + EDGE_AIR + half, LINE.end - EDGE_AIR - half),
      next,
      late: !departure.cancelled && departure.delay >= 1 ? departure.delay : 0,
      cancelled: departure.cancelled,
      countdown: Math.max(0, Math.ceil((departure.expected - now) / 60_000)),
      showLabel: false,
    };
  });

  // The next departure's label is placed first and always shown; the rest in
  // time order, each only if it clears every label already placed.
  const placed: Stop[] = [];
  const half = (stop: Stop) => (stop.next ? NEXT_TIME_W : TIME_W) / 2 + LABEL_AIR / 2;
  const place = (stop: Stop) => {
    if (placed.some(other => Math.abs(other.labelX - stop.labelX) < half(other) + half(stop))) return;
    stop.showLabel = true;
    placed.push(stop);
  };
  if (nextIndex >= 0) place(stops[nextIndex]);
  stops.forEach(stop => { if (!stop.next) place(stop); });

  const nextStop = nextIndex >= 0 ? stops[nextIndex] : null;
  return { stops, countdown: nextStop ? countdownFor(nextStop, destination) : null };
}

// "in 9 min" over the next dot, "+2 min" in red when it is late, and
// "leaving" in the minute it is due: real departures fall on the minute, so
// "in 0 min" would otherwise stand under every bus for the whole of its last
// minute. Centred on the dot, unless that runs it into the badge on the left
// or the destination on the right.
function countdownFor(stop: Stop, destination: string): Countdown {
  const text = stop.late ? '+' + stop.late + ' min' : stop.countdown === 0 ? 'leaving' : 'in ' + stop.countdown + ' min';
  const half = countdownWidth(text) / 2;
  const right = destination ? LINE.labelRight - destinationWidth(destination) - 2 * EDGE_AIR : LINE.end - EDGE_AIR;
  return { text, x: clamp(stop.x, LINE.barX + EDGE_AIR + half, right - half), late: stop.late > 0 };
}

// Line A is shown for its rhythm only: a ring per train in the next hour, no
// clock times. A cancelled train is a red ring where it should have been.
// Bunched trains are spread like bunched buses.
export type Beat = { id: string; minutes: number; x: number; cancelled: boolean };

export function rhythm(board: Departure[] | undefined, now: number, window = POSTER_WINDOW_MIN): Beat[] {
  const departures = upcoming(board, now, window);
  const xs = spread(
    departures.map(departure => at((departure.expected - now) / 60_000)),
    departures.slice(1).map(() => 2 * RING_OUTER + MARK_GAP),
    LINE.x0,
    LINE.end - RING_OUTER - EDGE_AIR,
  );
  return departures.map((departure, index) => ({ id: departure.id, minutes: (departure.expected - now) / 60_000, x: xs[index], cancelled: departure.cancelled }));
}
