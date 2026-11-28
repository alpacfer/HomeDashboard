// A synthetic departure board, for `?transit=demo`.
//
// Delays and cancellations are the states the panel exists to mark and the
// states a live feed almost never shows on demand: waiting for Movia to cancel
// a 184 is not a way to check that the marking still works. This is the same
// answer lib/precipitation-demo.ts gives for the forecast map — a deterministic
// stand-in that makes no request — except that it is only ever built inside the
// route handler, so it never reaches the browser bundle.
//
// It is not a fallback. Nothing reaches for it unless the URL asks.

import { boardKey, LINES, type Departure, type TransitData } from './transit';

type Sketch = {
  minutes: number;
  delay?: number;
  cancelled?: boolean;
  scheduled?: boolean;
  track?: [now: string, planned: string];
  alert?: { severity: 'severe' | 'warning' | 'info'; text: string };
};

// One case per mark the panel can draw, spread so that each board shows a
// different one and a single capture covers the lot.
const SCRIPT: Record<string, Sketch[]> = {
  '184:north': [{ minutes: 4 }, { minutes: 19, delay: 3 }, { minutes: 39, scheduled: true }],
  '184:south': [{ minutes: 2, cancelled: true }, { minutes: 12 }, { minutes: 31, delay: 12 }],
  '150S:north': [{ minutes: 3, delay: -2 }, { minutes: 11 }, { minutes: 22, scheduled: true }],
  '150S:south': [{ minutes: 6, alert: { severity: 'warning', text: 'Omkørsel ved Ryparken' } }, { minutes: 14 }, { minutes: 26 }],
  // Half-hourly and undisturbed: every mark is already spoken for above, and a
  // board with nothing wrong is a state the capture needs too.
  '164:west': [{ minutes: 8 }, { minutes: 38 }, { minutes: 68, scheduled: true }],
  'A:north': [{ minutes: 5, track: ['2', '1'] }, { minutes: 15, alert: { severity: 'severe', text: 'Sporarbejde: tog aflyst mod Hillerød' } }, { minutes: 25 }],
};

// For `?transit=crowded`: the boards that make the poster's lines collide with
// themselves. Every case here once drew one thing over another; each board
// holds two of them so one capture covers the lot.
const CROWDED: Record<string, Sketch[]> = {
  // A bus at the stop now, whose countdown and time sit against the badge;
  // then a late bus caught up by the next one, two stops on one spot.
  '150S:south': [{ minutes: 0.2 }, { minutes: 9, delay: 4 }, { minutes: 9.4 }, { minutes: 21 }],
  // A cancellation just before the bus that replaces it, both at the badge;
  // then three buses in a convoy.
  '150S:north': [{ minutes: 0.6, cancelled: true }, { minutes: 1.4 }, { minutes: 24 }, { minutes: 25 }, { minutes: 26.5 }],
  // The next bus is nearly an hour away, so its countdown runs into the
  // destination; a cancellation on the same spot as a running bus before it.
  '184:south': [{ minutes: 33, cancelled: true }, { minutes: 33.5, cancelled: true }, { minutes: 51 }, { minutes: 58 }],
  // A late bus leaving now, its "+N min" against the badge, another right
  // behind it, and a pair at the far end of the hour.
  '184:north': [{ minutes: 1, delay: 6 }, { minutes: 2.2 }, { minutes: 57 }, { minutes: 59.6 }],
  '164:west': [{ minutes: 8 }],
  // Trains bunched, one of them cancelled, and one leaving now.
  'A:north': [{ minutes: 0.1 }, { minutes: 1 }, { minutes: 10 }, { minutes: 10.5, cancelled: true }, { minutes: 11 }, { minutes: 59.8 }],
};

export function demoTransitData(now: number, scenario: 'demo' | 'crowded' = 'demo'): TransitData {
  const boards: Record<string, Departure[]> = {};
  const script = scenario === 'crowded' ? CROWDED : SCRIPT;
  for (const line of LINES) for (const direction of line.directions) {
    const key = boardKey(line.id, direction.key);
    boards[key] = (script[key] ?? []).map((sketch, index) => {
      const delay = sketch.delay ?? 0;
      const expected = now + sketch.minutes * 60000;
      return {
        id: key + '-demo-' + index,
        scheduled: expected - delay * 60000,
        expected,
        cancelled: sketch.cancelled === true,
        realtime: sketch.scheduled !== true,
        delay,
        track: sketch.track?.[0] ?? null,
        scheduledTrack: sketch.track?.[1] ?? null,
        alerts: sketch.alert ? [sketch.alert] : [],
      };
    });
  }
  return { status: 'ready', generatedAt: now, boards };
}
