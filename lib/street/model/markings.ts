// Paint on the road: the crossings, stop bars and blue lanes at a junction, and
// the cycle tracks with their stencils and arrows. The dashes and edge lines of
// a road are drawn with it, in ./roads.

import { Model, solid, texture, type Point } from '@/lib/street/render';
import { EAST, SKEW, STOPS, WEST_BEND, type Junction, zebra, cycleLane, bridgeLane, trackWidth } from '@/lib/street/traffic';
import { PI, turn, white, asphalt, crossing, paving } from './materials';

export function markings(m: Model, j: Junction) {
  const { x, z, side, north, reach, arms, slope } = j;
  // The road through the junction, from the lane by the motorway to the kerb.
  const inner = -1.8, outer = 5.3, left = side === 1 ? -outer : inner, wide = outer - inner;
  const blue = 0x519cbd;
  const point = (arm: number, u: number, v: number, h: number): Point => {
    const p = zebra(j, arm, u, v);
    return [p.x, h, p.z];
  };
  const strip = (arm: number, u: number, v: number, length: number, width: number, colour: number, h = 0.245, tex = solid) =>
    m.face(
      [
        point(arm, u, v, h),
        point(arm, u + length, v, h),
        point(arm, u + length, v + width, h),
        point(arm, u, v + width, h),
      ],
      colour,
      tex,
    );
  // Continue the service road through the deck. The sheared edges follow
  // the skew of the bridge instead of leaving rectangular seams.
  strip(1, left, arms[0] - arms[1] - 1.6, wide, arms[1] - arms[0] + 3.2, 0x777078, 0.19, crossing);
  for (const arm of [-1, 1]) {
    for (let i = 0; i < 8; i++) strip(arm, left + 0.1 + i * 0.885, -1.4, 0.46, 2.8, white);
  }
  // Only the incoming carriageway needs a stop bar.
  strip(-side, left, -side * 2.35 - 0.16, wide, 0.32, white);
  const span = 2 * reach;
  const n = Math.round(span / 0.88);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.25) * span) / n - reach;
    // Not over the refuge, which lies along the deck.
    if (!north && Math.abs(u + 0.23) < 0.72) continue;
    strip(0, u, -1.1, 0.46, 2.2, white);
  }
  strip(0, side > 0 ? 0.92 : -reach, -side * 2.05 - 0.14, reach - 0.92, 0.28, white);
  const track = x - side * 6.22;
  const centre = z - side * 6.22 * slope;
  const from = arms[0] + 1.3, to = arms[1] - 1.3;
  m.floor(track - trackWidth / 2, 0.237, centre + from, trackWidth, to - from, blue, asphalt);
  for (let u = from + 0.3; u < to - 0.3; u += 1.35)
    m.floor(track + side * 0.86 - 0.06, 0.24, centre + u, 0.12, 0.43, white);
}

// The bicycle of the road signs, which is on the road as well: two wheels, the two
// triangles between them, a saddle and a bar. In metres, 1.9 across and 1.56 up, from the
// middle, and drawn thickly, because it is mostly seen from a long way off.
const REAR: Point = [0.5, -0.27, 0], FRONT: Point = [-0.5, -0.27, 0], WHEEL = 0.36;
const CRANK: Point = [0.07, -0.27, 0], SEAT: Point = [0.2, 0.25, 0], HEAD: Point = [-0.32, 0.25, 0];
const tubes: [Point, Point, number][] = [
  [REAR, CRANK, 0.042], [REAR, SEAT, 0.042], [CRANK, SEAT, 0.042], [SEAT, HEAD, 0.042], [CRANK, HEAD, 0.042],
  [FRONT, [-0.265, 0.45, 0], 0.045], [SEAT, [0.235, 0.39, 0], 0.042],
  // The saddle, and the bar with its grip.
  [[0.1, 0.42, 0], [0.36, 0.42, 0], 0.056], [[-0.265, 0.47, 0], [-0.46, 0.5, 0], 0.048], [[-0.46, 0.5, 0], [-0.52, 0.42, 0], 0.044],
];
export const cycleStencil = texture(1, (x, y) => {
  const u = ((x - 63.5) / 128) * 1.9, v = ((63.5 - y) / 128) * 1.56;
  for (const [wx, wy] of [REAR, FRONT]) if (Math.abs(Math.hypot(u - wx, v - wy) - WHEEL) < 0.046) return 16;
  for (const [[ax, ay], [bx, by], wide] of tubes) {
    const dx = bx - ax, dy = by - ay, along = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(u - ax - along * dx, v - ay - along * dy) < wide) return 16;
  }
  return 0;
});
// It stands upright to those who come riding along +x, and is drawn out that way, because
// they see it from low down.
function cycleMark(p: Model, h = 0.221) {
  p.face([[0.98, h, -0.76], [0.98, h, 0.76], [-0.98, h, 0.76], [-0.98, h, -0.76]], white, cycleStencil, 1, true);
}
export function cycleTracks(m: Model) {
  for (const side of [1, -1]) {
    const stop = side === 1 ? STOPS.south : STOPS.north;
    const centre = side === 1 ? 0 : EAST;
    m.floor(centre - side * 7 - 3, 0.106, stop.z - 10, 6, 20, 0xbdb7a5, paving);
    const path = (a: number, b: number) => {
      const x = cycleLane(a, side),
        u = cycleLane(b, side);
      for (const [w, y, colour] of [
        [1.05, 0.132, 0xccc6b5],
        [trackWidth / 2, 0.139, 0x665f61],
      ]) {
        m.face(
          [
            [x - w, y, a],
            [u - w, y, b],
            [u + w, y, b],
            [x + w, y, a],
          ],
          colour,
          asphalt,
        );
      }
    };
    path(-270, stop.z - 18);
    for (let z = stop.z - 18; z < stop.z + 18; z += 2) path(z, z + 2);
    path(stop.z + 18, 270);
    for (const z of [-138, -65, -29, 24, 47, 114]) {
      if (Math.abs(z - centre * SKEW) > 21) cycleMark(m.at(cycleLane(z, side), 0, z, side * turn), 0.143);
    }
    // Raised tracks along the main bridge. Keep one continuous curve
    // through the bend at the western signal.
    const cuts = [-270, ...[-6, -4, -2, 0, 2, 4, 6].map((d) => WEST_BEND + d), -21, -14, -7, -6, -4, -2, 0, 2, 4, 6, 14, 280];
    for (let i = 1; i < cuts.length; i++) {
      const a = bridgeLane(cuts[i - 1], side),
        b = bridgeLane(cuts[i], side);
      const v = (p: typeof a, w: number): Point => [p.x - w * Math.sin(p.angle), 0.204, p.z + w * Math.cos(p.angle)];
      m.face([v(a, -0.88), v(b, -0.88), v(b, 0.88), v(a, 0.88)], 0x56545c, asphalt);
    }
    for (const distance of [-66, -30, 20, 32, 74, 112]) {
      const p = bridgeLane(distance, side);
      const line = m.at(p.x, 0, p.z, p.angle + (side < 0 ? PI : 0));
      cycleMark(line.at(-2.04, 0, 0));
      line.floor(-0.75, 0.215, -0.065, 1.08, 0.13, white);
      line.face(
        [
          [0.26, 0.215, -0.34],
          [0.86, 0.215, 0],
          [0.26, 0.215, 0.34],
        ],
        white,
      );
    }
  }
}
