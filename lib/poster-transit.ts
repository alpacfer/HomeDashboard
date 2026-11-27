// The poster's departures: each direction is a line on a transit map, its stops
// are the departures of the next hour at the clock time they leave, and the
// distance along the line is time. Pure; the drawing is
// components/poster-transit.tsx.

import type { Departure } from './transit';
import { copenhagenClock } from './copenhagen';

// Only the next hour. Further ahead the stops crowd the right edge and say
// nothing anybody standing in the hall needs.
export const POSTER_WINDOW_MIN = 60;

// Half the width of a clock-time label, in minutes of line. At the poster's
// 9.3 px a minute a time in 26 px type is about 72 px wide and the next
// departure's 32 px one about 92, plus a little air between neighbours. Two
// labels are both shown only if their half-widths fit between their stops.
export const LABEL_HALF_MIN = 4.3;
export const NEXT_LABEL_HALF_MIN = 5.4;

export type Stop = {
  id: string;
  minutes: number;
  label: string;
  next: boolean;
  // Whole minutes behind the timetable, 0 when on time or early.
  late: number;
  cancelled: boolean;
  // Whole minutes until it leaves, for "in 9 min" under the next stop.
  countdown: number;
  showLabel: boolean;
};

/**
 * The stops one direction shows: every departure still to come within the
 * window, placed at its expected time, the next one that is actually running
 * marked, and labels dropped where two would overprint.
 *
 * A cancelled departure stays on the line, as a red ring at the time it would
 * have left, because a gap in the timetable is news. It is never "next": a
 * countdown to a bus that is not coming is the one number that sends somebody
 * to the stop for nothing.
 */
export function routeStops(board: Departure[] | undefined, now: number, window = POSTER_WINDOW_MIN): Stop[] {
  const upcoming = (board ?? [])
    .filter(departure => departure.expected >= now && departure.expected - now <= window * 60_000)
    .sort((a, b) => a.expected - b.expected);
  const nextIndex = upcoming.findIndex(departure => !departure.cancelled);
  const stops: Stop[] = upcoming.map((departure, index) => ({
    id: departure.id,
    minutes: (departure.expected - now) / 60_000,
    label: copenhagenClock(departure.cancelled ? departure.scheduled : departure.expected),
    next: index === nextIndex,
    late: !departure.cancelled && departure.delay >= 1 ? departure.delay : 0,
    cancelled: departure.cancelled,
    countdown: Math.max(0, Math.ceil((departure.expected - now) / 60_000)),
    showLabel: false,
  }));
  // The next departure's label is placed first and always shown; the rest in
  // time order, each only if it clears every label already placed.
  const placed: Stop[] = [];
  const half = (stop: Stop) => stop.next ? NEXT_LABEL_HALF_MIN : LABEL_HALF_MIN;
  const place = (stop: Stop) => {
    if (placed.some(other => Math.abs(other.minutes - stop.minutes) < half(other) + half(stop))) return;
    stop.showLabel = true;
    placed.push(stop);
  };
  if (nextIndex >= 0) place(stops[nextIndex]);
  stops.forEach(stop => { if (!stop.next) place(stop); });
  return stops;
}

// Line A is shown for its rhythm only: a dot per train in the next hour, no
// clock times. A cancelled train is a red ring where it should have been.
export type Beat = { id: string; minutes: number; cancelled: boolean };

export function rhythm(board: Departure[] | undefined, now: number, window = POSTER_WINDOW_MIN): Beat[] {
  return (board ?? [])
    .filter(departure => departure.expected >= now && departure.expected - now <= window * 60_000)
    .sort((a, b) => a.expected - b.expected)
    .map(departure => ({ id: departure.id, minutes: (departure.expected - now) / 60_000, cancelled: departure.cancelled }));
}
