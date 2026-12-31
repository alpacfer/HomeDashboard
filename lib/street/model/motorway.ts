// The ground under everything, and the motorway in its cut: a wall of steel sheets on either
// side with the heads of its anchors in rows, a kerb of concrete down the middle, the lamps that
// hang from a wire over that, and the two pipes that cross it north of the square. As it is in
// pictures from the road of May 2026.
import { EDGE } from '@/lib/street/land';
import { type Model, type Point, solid, texture } from '@/lib/street/render';
import { BED, VERGE } from '@/lib/street/plan/paving';
import { CROSS, CUT, EAST, MOTORWAY_LANES, SKEW, junctionAt } from '@/lib/street/traffic';
import { PI, white, metal, lamp, asphalt, lawn } from './materials';
import { type Actor, obstacle } from './actor';
import { aside } from './details/aside';

const road = 0x777078, steel = 0x3f4c49, concrete = 0xb7b2a8;
// How high what carries the bridges reaches: a little way under the road.
const UNDER = -0.02;
// Sheets with a deep fold every half metre, and an anchor in each fifth fold, in two rows.
const sheets = texture(3.2, (x, y) => {
  const fold = x % 21, near = Math.hypot(((x + 11) % 63) - 31, y - 26);
  if (near < 4) return 24;
  if (near < 7) return 9;
  return fold < 5 ? 9 : fold < 8 ? 18 : fold > 17 ? 12 : 14.5;
});
sheets.coarse = texture(3.2, (x) => (x % 42 < 10 ? 12 : 15)).pixels;

// The stretches beside the cut between the ends of the bridges, at one side of
// it. An end is as wide as the crossings that land on it.
export function openings(side: number): [number, number][] {
  const ends = [true, false].flatMap((north) => {
    const { z, arms, slope } = junctionAt(side, north), land = z + side * 2.3 * slope;
    return [land + arms[0] - 1.9, land + arms[1] + 1.9];
  });
  return [[-250, ends[0]], [ends[1], ends[2]], [ends[3], 250]];
}
// Where the road of a bridge goes over a wall of the cut: from and to.
export function crossed(side: number, north: boolean): [number, number] {
  const { z } = junctionAt(side, north), wall = side > 0 ? CUT.west : CUT.east;
  const edge = north ? 7.3 : 10.6 / Math.cos(CROSS), middle = z + (wall - (side > 0 ? 0 : EAST)) * (north ? 0 : SKEW);
  return [middle - edge, middle + edge];
}
// One of the two walls, seen from the road: `x` is where it stands.
function wall(m: Model, side: number, x: number) {
  const { floor } = CUT, face = (from: number, to: number, y: number, h: number, tex = sheets) =>
    m.at(x, y, side > 0 ? to : from, side > 0 ? -PI / 2 : PI / 2).wall(0, 0, 0, to - from, h, steel, tex);
  // Up to the bridges, and higher only beside them: it would come through the road.
  face(-250, 250, floor, UNDER - floor);
  const north = crossed(side, true), south = crossed(side, false), pieces = [[-250, north[0]], [north[1], south[0]], [south[1], 250]] as const;
  for (const [from, to] of pieces) {
    face(from, to, UNDER, 0.12 - UNDER, solid as typeof sheets);
    m.box(x - 0.16, 0.05, from, 0.32, 0.1, to - from, 0x35403e);
    // A rail on posts along the top, so that nobody falls, and what grows over the edge.
    m.box(x - 0.04, 1, from, 0.08, 0.09, to - from, 0x5b6873);
    aside(m, 0.1, 0.9, (p) => { for (let z = from + 0.6; z < to; z += 2.4) if (Math.abs(z + 20) < 130) p.box(x - 0.05, 0.1, z, 0.1, 0.95, 0.12, 0x6c7883); });
    for (let z = from + 3, i = 0; z < to - 4; z += 6.5, i++) {
      const long = 1.6 + ((i * 7) % 5) * 0.8, deep = 0.35 + ((i * 3) % 4) * 0.28;
      if (i % 4 !== 2) aside(m, 0.55, long, (p) => p.box(x - (side > 0 ? 0.2 : 0.35), 0.1 - deep, z, 0.55, deep + 0.35, long, [0x5f7a3a, 0x6d8440, 0x54702f][i % 3], lawn));
    }
  }
  // Two rails of steel stop the cars before they get to it.
  const inside = x + side * 0.75;
  for (const y of [0.42, 0.72]) m.box(inside - 0.05, floor + y, -250, 0.1, 0.2, 500, 0x9aa19f);
  m.floor(Math.min(x, x + side * 3), floor + 0.012, -250, 3, 500, 0xa39c93, asphalt);
}

export function motorwayCut(m: Model, night: boolean, assets?: Actor[]) {
  const { west, east, middle, floor } = CUT;
  // The yard of the corner block lies lower than this, and has its own floor.
  m.floor(EDGE, 0, -400, -41.4 - EDGE, 800, 0x8a974b, lawn);
  m.floor(-41.4, 0, -400, 41.4 + VERGE, 400 - 51.2, 0x8a974b, lawn);
  m.floor(-20.6, 0, -51.2, 20.6 + VERGE, 13.3, 0x8a974b, lawn);
  m.floor(-41.4, 0, -37.9, 41.4 + VERGE, 437.9, 0x8a974b, lawn);
  m.floor(BED, 0, -400, 400, 800, 0x8a974b, lawn);
  m.floor(west, floor, -400, east - west, 800, road, asphalt);
  wall(m, 1, west);
  wall(m, -1, east);
  for (const [from, to] of openings(1)) {
    // A strip of grass, and a crash barrier along the road.
    m.floor(VERGE, 0.12, from, west - VERGE, to - from, 0x6f8743, lawn);
    obstacle(assets, m.at(VERGE + 0.6, 0, (from + to) / 2), 0.36, to - from);
    barrier(m, VERGE - 0.12, from, to);
  }
  for (const [from, to] of openings(-1)) {
    m.floor(east, 0.12, from, BED - east, to - from, 0x7a8b45, lawn);
    m.box(BED - 0.16, 0, from, 0.16, 0.17, to - from, 0xb9b3a4);
    obstacle(assets, m.at((east + BED - 0.5) / 2, 0, (from + to) / 2), BED - 0.5 - east, to - from);
  }
  // The middle: a low wall of concrete on either side of a strip where weeds grow.
  m.box(middle - 1.2, floor, -250, 2.4, 0.2, 500, 0x8f8a6a, lawn);
  for (const x of [-1.3, 1]) m.box(middle + x, floor, -250, 0.3, 0.85, 500, concrete);
  lamps(m, night);
  const [first, second] = MOTORWAY_LANES, apart = second - first;
  for (const side of [-1, 1]) {
    for (const u of [first + apart / 2, second + apart / 2])
      for (let z = -180; z <= 180; z += 15) m.floor(middle + side * u, floor + 0.02, z, 0.16, 5, white);
    for (const [u, wide] of [[first - apart / 2 + 0.25, 0.18], [MOTORWAY_LANES[2] + apart / 2, 0.3]]) m.floor(middle + side * u, floor + 0.02, -250, wide, 500, white);
  }
  pipes(m);
}

// Tall masts in the middle, with a wire from one to the next, and the lamps hang from that.
const MASTS = [-186, -126, -66.4, -6.6, 54, 114, 174], TOP = 11.2;
function lamps(m: Model, night: boolean) {
  const { middle, floor } = CUT;
  for (const [i, z] of MASTS.entries()) {
    m.box(middle - 0.14, floor, z - 0.14, 0.28, 9, 0.28, 0xb4b9b8);
    m.box(middle - 0.09, floor + 9, z - 0.09, 0.18, TOP - floor - 9, 0.18, 0xb4b9b8);
    const next = MASTS[i + 1];
    if (next === undefined) continue;
    const high = (share: number) => TOP - 0.1 - 1.7 * 4 * share * (1 - share), low = (share: number) => TOP - 1.7 - 0.5 * 4 * share * (1 - share), parts = 6;
    for (let k = 0; k < parts; k++) {
      const a = k / parts, b = (k + 1) / parts, at = (s: number, y: number): Point => [middle, y, z + s * (next - z)];
      m.wire(at(a, high(a)), at(b, high(b)), 0x545b61);
      m.wire(at(a, low(a)), at(b, low(b)), 0x545b61);
      const mid = (a + b) / 2;
      m.box(middle - 0.22, low(mid) - 0.4, z + mid * (next - z) - 0.22, 0.44, 0.24, 0.44, night ? lamp : 0xd9dcda);
    }
  }
}

// The two pipes for the heating, side by side. They come out of one wall a little under its
// top, lie on a post in the middle in two saddles, and go into the other. At both ends spikes
// keep anybody from walking over on them.
export const PIPES = { x: CUT.west - 0.3, z: -23.2, angle: CROSS, y: -0.8, radius: 0.34, apart: 1.15 } as const;
function pipes(m: Model) {
  const { x, z, angle, y, radius, apart } = PIPES, long = (CUT.east - CUT.west + 0.6) / Math.cos(angle), p = m.at(x, y, z, angle);
  const ring = Array.from({ length: 8 }, (_, i) => [radius * Math.cos((i * PI) / 4 + PI / 8), radius * Math.sin((i * PI) / 4 + PI / 8)] as const);
  for (const side of [-0.5, 0.5]) for (let i = 0; i < 8; i++) {
    const [v, h] = ring[i], [w, g] = ring[(i + 1) % 8], off = side * apart, light = 0.86 + 0.2 * Math.sin((i * PI) / 4 + PI / 4);
    // In lengths, with a seam between them.
    for (let k = 0; k < 3; k++) p.face([[(k * long) / 3, h, off + v], [((k + 1) * long) / 3, h, off + v], [((k + 1) * long) / 3, g, off + w], [(k * long) / 3, g, off + w]], 0x59605f, solid, light, true);
  }
  const mid = (CUT.middle - x) / Math.cos(angle), dark = 0x2a3238, foot = CUT.floor - y;
  p.box(mid - 0.17, foot, -0.17, 0.34, -radius - 0.3 - foot, 0.34, dark);
  p.box(mid - 0.2, -radius - 0.42, -apart / 2 - radius - 0.06, 0.4, 0.2, apart + 2 * radius + 0.12, dark);
  for (const side of [-1, 0, 1]) p.box(mid - 0.2, -radius - 0.25, side * (apart / 2 + radius + 0.02) * (side ? 1 : 0) - 0.06, 0.4, side ? 0.5 : 0.36, 0.12, dark);
  for (const end of [0, 1]) {
    const u = end ? long - 1.2 : 1.2, out = end ? -1 : 1;
    // A collar at the wall, and the fan.
    for (const side of [-0.5, 0.5]) p.box(end ? long - 0.62 : 0.32, -radius - 0.06, side * apart - radius - 0.06, 0.3, 2 * radius + 0.12, 2 * radius + 0.12, 0x474f50);
    for (let i = 0; i < 9; i++) {
      const v = (i - 4) * 0.34;
      p.wire([u - out * 0.5, -radius - 0.2, v], [u + out * 0.55, radius + 1.15, v * 1.35], 0x46504e);
    }
    for (const s of [0.45, 0.85]) p.box(u - out * 0.5 + out * 1.05 * s - 0.04, -radius - 0.2 + (2 * radius + 1.35) * s, -1.75, 0.08, 0.08, 3.5, 0x46504e);
  }
}

export function barrier(m: Model, x: number, from: number, to: number, y = 0) {
  m.box(x, y + 0.42, from, 0.1, 0.3, to - from, 0xb3b8b6);
  aside(m, 0.1, 0.5, (m) => {
    for (let z = from + 1; z < to && z < 110; z += 4) if (z > -140) m.box(x + 0.02, y, z, 0.07, 0.5, 0.1, metal);
  });
}
