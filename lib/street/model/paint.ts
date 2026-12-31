// The lines, arrows and words of the two roads across Lyngbyvej, where the picture from the
// air has them: the bridges with a lane of its own for whoever turns left, the hatching in
// front of the lights in Ellegårdsvej, and Kongelysvej, which has next to nothing.
// `at` is the chainage of `roadPose` and `d` how far to the right of the middle, both in metres.

import { type Model, type Point } from '@/lib/street/render';
import { LEVEL } from '@/lib/street/plan/paving';
import { CIRCLE, CROSS, EAST, JOIN, NORTH_BENDS, WEST_BEND, roadHalf, roadPose } from '@/lib/street/traffic';
import { PI, letters, white } from './materials';

const h = LEVEL.deckLine, blue = 0x3f6fb0;
// Where a lane is, and the line between two of them.
const INNER = 1.84, OUTER = 5.3, BETWEEN = 3.55;
// Along the bridge at the square, which lies askew: metres to the east of the western road.
const along = (x: number) => x / Math.cos(CROSS);

export type Way = 'ahead' | 'left' | 'right' | 'aheadLeft' | 'aheadRight';
// An arrow for those who drive along +x, five metres long.
export function laneArrow(p: Model, way: Way) {
  const head = (points: [number, number][]) => p.face(points.map(([x, z]): Point => [x, h, z]), white);
  const hand = way === 'aheadRight' || way === 'right' ? 1 : -1, bent = way === 'left' || way === 'right', turns = bent ? 1.1 : -0.3;
  p.floor(-2.3, h, -0.09, bent ? 3.5 : 3.3, 0.18, white);
  if (!bent) head([[1, -0.36], [2.4, 0], [1, 0.36]]);
  if (way === 'ahead') return;
  p.floor(turns - 0.12, h, hand < 0 ? -0.55 : 0.09, 0.24, 0.46, white);
  head([[turns - 0.6, hand * 0.55], [turns, hand * 1.15], [turns + 0.6, hand * 0.55]]);
}

// A word that those who drive along +x can read.
export const laneWord = (p: Model, text: string) => p.face([[1.1, h, -0.95], [1.1, h, 0.95], [-1.1, h, 0.95], [-1.1, h, -0.95]], white, letters(text), 1, true);

// A brush for one of the two roads.
function brush(m: Model, north: boolean) {
  const place = (at: number, d: number) => {
    const p = roadPose(at, d, north);
    return m.at(p.x, 0, p.z, p.angle);
  };
  // Dashes `long` metres long, or one line without a gap, along a road that bends.
  const line = (from: number, to: number, d: number, long: number, gap: number, wide = 0.12) => {
    for (let at = from; at < to - 0.2; at += long + gap) {
      const length = Math.min(long, to - at);
      place(at + length / 2, d).floor(-length / 2, h, -wide / 2, length, wide, white);
    }
  };
  // Where to wait, from one side of a lane to the other.
  const stop = (at: number, from: number, to: number) => place(at, (from + to) / 2).floor(-0.15, h, -Math.abs(to - from) / 2, 0.3, Math.abs(to - from), white);
  // `side` is 1 for those who drive east and -1 for those who drive west.
  const arrow = (at: number, side: number, lane: number, way: Way) => laneArrow(place(at, side * lane).at(0, 0, 0, side > 0 ? 0 : PI), way);
  const word = (text: string, at: number, side: number, lane: number) => laneWord(place(at, side * lane).at(0, 0, 0, side > 0 ? 0 : PI), text);
  return { place, line, stop, arrow, word };
}

// The drop painted round a post in the middle of the road, from its blunt end to its point.
function drop(p: Model) {
  const shape: [number, number][] = [[-2.6, -0.5], [-2.9, 0], [-2.6, 0.5], [-1.2, 0.72], [3, 0], [-1.2, -0.72]];
  shape.forEach(([x, z], i) => {
    const [u, v] = shape[(i + 1) % shape.length], long = Math.hypot(u - x, v - z);
    p.at(x, 0, z, Math.atan2(v - z, u - x)).floor(0, h, -0.06, long, 0.12, white);
  });
}

// Kildegårds Plads, between the two halves of Lyngbyvej.
function square(m: Model) {
  const { place, line, stop, arrow } = brush(m, false), first = along(2.6), last = along(EAST - 2.6);
  for (const [at, turned] of [[along(5), 0], [along(EAST - 5), PI]]) drop(place(at, 0).at(0, 0, 0, turned));
  // Whoever turns left waits a little further back than the others.
  const left = [along(9.2), along(EAST - 8.6)];
  stop(first, -BETWEEN, -7.1);
  stop(left[0], -0.2, -BETWEEN);
  stop(last, BETWEEN, 7.1);
  stop(left[1], 0.2, BETWEEN);
  line(left[0], left[1], 0, 3, 0);
  line(left[0], along(18), -BETWEEN, 3, 0);
  line(along(18), last, -BETWEEN, 2.6, 2.8);
  line(first, along(21), BETWEEN, 2.6, 2.8);
  line(along(21), left[1], BETWEEN, 3, 0);
  for (const x of [12.6, 19.4]) arrow(along(x), -1, INNER, 'left');
  for (const x of [20.6, 27.6]) arrow(along(x), 1, INNER, 'left');
}

// The bridge in the north has two lanes each way, and everyone is told where theirs goes.
function northBridge(m: Model) {
  const { line, stop, arrow } = brush(m, true), side = 5.1, between = 2.75;
  stop(4.8, -between, -side);
  stop(7.7, -0.1, -between);
  stop(32, 0.1, between);
  stop(34.7, between, side);
  line(7.7, 32, 0, 3, 0);
  line(4.8, 17.3, -between, 3, 0);
  line(19.2, 34, -between, 2, 2.2);
  line(8.8, 18.6, between, 2.4, 1.3);
  line(20.6, 34.7, between, 3, 0);
  for (const x of [8, 13, 21.4]) arrow(x, -1, 3.95, 'aheadRight');
  for (const x of [11.4, 16.5, 24.8]) arrow(x, -1, 1.45, 'left');
  for (const x of [13.5, 21.8]) arrow(x, 1, 1.45, 'aheadLeft');
  for (const x of [16.6, 24.8, 31.4]) arrow(x, 1, 3.95, 'ahead');
}

// A street without any lines at its edges: dashes down the middle, one line without a gap
// before the light, and a bay for the disabled in front of the flats.
function kongelysvej(m: Model) {
  const { place, line } = brush(m, true), bay = place(-51.5, 3.55);
  line(CIRCLE.at + 14, -26, 0, 2.6, 5);
  line(-26, -15.2, 0, 2.7, 0);
  for (const u of [-3, 2.9]) bay.floor(u, h, -1.05, 0.1, 2, white);
  bay.floor(-3, h, -1.05, 6, 0.1, white);
  bay.floor(-0.45, h, -0.6, 0.9, 1.1, blue);
  bay.floor(-0.2, h + 0.003, -0.35, 0.4, 0.6, white);
  // Where Gentoftegade begins, on the other side of the motorway.
  line(NORTH_BENDS[1], 190, 0, 2.6, 5);
}

// One lane each way with dashes between them. In front of the lights there are two, with a
// ladder of white bars where they part, and one of them is for the bus as well.
const LADDER = { from: -43.5, to: -26, half: 0.62 }, LIGHTS = -16.4;
function ellegardsvej(m: Model) {
  const { place, line, arrow, word } = brush(m, false), { from, to, half } = LADDER;
  line(JOIN, from - 1, 0, 3.2, 6);
  const wide = (at: number) => half * Math.min(1, (at - from) / 9, (to - at) / 5);
  for (let at = from; at < to - 0.1; at += 3.5) for (const side of [-1, 1]) {
    const next = Math.min(at + 3.5, to), a = roadPose(at, side * (wide(at) + 0.06)), b = roadPose(next, side * (wide(next) + 0.06));
    m.at(a.x, 0, a.z, Math.atan2(b.z - a.z, b.x - a.x)).floor(0, h, -0.06, Math.hypot(b.x - a.x, b.z - a.z), 0.12, white);
  }
  for (let at = from + 5; at < to - 1; at += 1.5) place(at, 0).floor(-0.2, h, -wide(at), 0.4, 2 * wide(at), white);
  for (const d of [-0.12, 0.12]) line(to, LIGHTS, d, 3, 0);
  line(-46, -29, BETWEEN, 1.8, 2.2);
  line(-29, LIGHTS, BETWEEN, 3, 0);
  line(-37, LIGHTS, -BETWEEN, 1.8, 2.2);
  for (const at of [-39, -28.6, -24]) arrow(at, 1, OUTER, 'aheadRight');
  for (const at of [-34, -20.2]) word('BUS', at, 1, OUTER);
  word('BUS', -33.4, -1, OUTER);
  for (const at of [-31, -22]) arrow(at, 1, INNER, 'left');
  // The edge of the road, along the track.
  for (const side of [-1, 1]) for (let at = JOIN; at < LIGHTS; at += 4) {
    const end = Math.min(at + 4, LIGHTS), a = roadPose(at, side * (roadHalf(at) - 0.18)), b = roadPose(end, side * (roadHalf(end) - 0.18));
    m.at(a.x, 0, a.z, Math.atan2(b.z - a.z, b.x - a.x)).floor(0, h, -0.06, Math.hypot(b.x - a.x, b.z - a.z), 0.12, white);
  }
  // The corner of the bays along the south side, which begin before the bend.
  line(-90, -72.5, roadHalf(-80) - 2.15, 3, 0);
  if (WEST_BEND > -72.5) place(-72.5, roadHalf(-72.5) - 1.15).floor(-0.06, h, -1, 0.12, 2, white);
}

// The road on beyond the lights on the other side, two lanes each way.
function kildegardsvej(m: Model) {
  const { line } = brush(m, false), from = along(EAST) + 19;
  for (const d of [-0.12, 0.12]) line(from, 280, d, 40, 0);
  for (const side of [-1, 1]) {
    line(from, 280, side * BETWEEN, 3.32, 3.68, 0.13);
    line(from, 280, side * (roadHalf(80) - 0.24), 40, 0);
  }
}

export function lanePaint(m: Model) {
  square(m);
  ellegardsvej(m);
  kildegardsvej(m);
  northBridge(m);
  kongelysvej(m);
}
