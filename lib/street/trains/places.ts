// What stands where on the platform of Vangede, and the ways on foot between the trains and
// the town: for who builds it (lib/street/model/town/platform.ts) and for who walks there.
// `d` is along the line and `off` to the right of it, as in lib/street/town/rail.ts.
import { DECK, edgeAt, FLOOR, LIFT, PLATFORM, railAt, STAIRS, TUNNEL } from '../town/rail';

// The roof, and the row of posts it stands on. All that stands on the platform stands in
// its middle, and one walks past on either side.
export const ROOF = { from: 951.5, to: 1002.5, high: 3.5 } as const;
export const posts = [956, 965, 974, 983, 992, 1001] as const;
export const lamps = [840, 854, 868, 882, 896, 910, 924, 938] as const;
// Benches with a seat for three on either side of one back.
export const benches = [889, 917, 960.5, 978.5, 996.5] as const;
export const SEATS = [-0.7, 0, 0.7] as const;
export const SEAT = 0.42, BENCH = 1.15;
export const bins = [903, 931, 969.5] as const;
export const screenAt = 987.5, boards = [861, 947, 971] as const;
// Where one holds one's card to a post, on the way to the stairs.
export const checks = [{ d: 1003.4, off: 1.35 }, { d: 1003.4, off: -4.35 }] as const;

// What one cannot walk through: a middle, how far along the line it reaches, and how far
// across.
export type Block = readonly [d: number, off: number, long: number, wide: number];
export const blocks: readonly Block[] = [
  ...[...posts, ...lamps, ...bins].map((d): Block => [d, 0, 0.18, 0.18]),
  ...benches.map((d): Block => [d, 0, BENCH, 0.62]),
  ...checks.map(({ d, off }): Block => [d, off, 0.14, 0.14]),
  // The walls of the stairs.
  ...[-1, 1].map((side): Block => [(STAIRS.from + STAIRS.to) / 2 + 0.2, STAIRS.off + side * (STAIRS.half + 0.08), (STAIRS.to - STAIRS.from) / 2, 0.08]),
];

// How far from the edge one keeps while no train stands there.
export const LINE = 0.95;
// The way to the lift, between the wall of the stairs and the edge of the platform.
export const passage = (d: number) => (STAIRS.off + STAIRS.half + 0.16 + edgeAt(d)) / 2;

// The stairs: two flights with a landing between them. How high they are, over the sea.
const flight = (STAIRS.to - STAIRS.from - STAIRS.landing) / 2, foot = railAt(STAIRS.from) + DECK;
export const flights = [
  { from: STAIRS.from, to: STAIRS.from + flight, low: foot, high: (foot + FLOOR) / 2 },
  { from: STAIRS.to - flight, to: STAIRS.to, low: (foot + FLOOR) / 2, high: FLOOR },
] as const;
export function stairAt(d: number) {
  for (let i = 0; i < flights.length; i++) {
    const { from, to, low, high } = flights[i];
    if (d < to) return low + Math.max(0, Math.min(1, (d - from) / (to - from))) * (high - low);
  }
  return FLOOR;
}
// Who goes up keeps to the right, and so does who comes down.
export const UP = STAIRS.off + 0.85, DOWN = STAIRS.off - 0.85;
// Behind the wall at the top of the stairs, where nobody sees them any more: past the
// opening, and to the right or the left.
export const HALL = { in: STAIRS.to + 1.15, up: STAIRS.off + STAIRS.half + 1.6, down: STAIRS.off - STAIRS.half - 1.6, deep: 3.4, wide: 3.2, high: 2.7 } as const;
// In the lift, and where one waits for it.
export const CAGE = { d: LIFT.d + 0.8, off: LIFT.off, deep: 1.6, high: 2.12 } as const;

// How high one stands anywhere here, over the sea.
export function deckAt(d: number, off: number) {
  if (d > STAIRS.from && Math.abs(off - STAIRS.off) < STAIRS.half) return stairAt(d);
  if (d > TUNNEL.from + 1.7) return FLOOR;
  if (d > TUNNEL.from && Math.abs(off - LIFT.off) > LIFT.half) return FLOOR;
  return railAt(d) + DECK;
}
export const onPlatform = (d: number) => d >= PLATFORM.from && d <= TUNNEL.from;
