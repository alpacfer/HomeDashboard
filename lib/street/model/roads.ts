// The ground under everything, and the roads: the motorway in its cut, the
// service road on either side of it, the two bridges across, and the side
// streets. The paint is in ./markings, where the lanes run is in
// lib/street/traffic.ts.

import { Model } from '@/lib/street/render';
import { streets } from '@/lib/street/plan';
import { CROSS, EAST, SKEW, NORTH, NORTH_BENDS, roadPose, STOPS, junctions } from '@/lib/street/traffic';
import { PI, turn, white, metal, asphalt, lawn, paving } from './materials';
import { type Actor, obstacle } from './actor';
import { markings, cycleTracks } from './markings';
import { shelter, lampPost } from './furniture';
import { islands } from './signs';

const road = 0x777078;

// The cut and its retaining walls. The two bridges over it are below.
function motorwayCut(m: Model, assets?: Actor[]) {
  m.floor(-400, 0, -400, 408, 800, 0x8a974b, lawn);
  m.floor(41, 0, -400, 400, 800, 0x8a974b, lawn);
  m.floor(8, -5.7, -400, 33, 800, road, asphalt);
  for (const x of [7.6, 40.9]) {
    // Break the parapets where the surface roads span the cut.
    const z = x * SKEW;
    m.box(x, -6, -250, 0.52, 6, 500, 0x938a7a, paving);
    for (const [from, to] of [
      [-250, NORTH - 7.5],
      [NORTH + 7.5, z - 12.6],
      [z + 12.6, 250],
    ]) {
      obstacle(assets, m.at(x + 0.26, 0, (from + to) / 2), 0.52, to - from);
      m.box(x, 0, from, 0.52, 0.88, to - from, 0x938a7a, paving);
    }
  }
  m.box(24, -5.7, -250, 1, 0.89, 500, 0xa6a09b);
  for (const x of [13, 18, 30, 35]) for (let z = -180; z <= 180; z += 8) m.floor(x, -5.68, z, 0.18, 4, white);
}

function serviceRoads(m: Model) {
  for (const x of [0, EAST]) {
    m.floor(x - 7.85, 0.09, -270, 15.7, 540, 0xbdb7a5, paving);
    for (let z = -175; z < 187; z += 7) {
      if (Math.abs(z - x * SKEW) < 15 || Math.abs(z - NORTH) < 11) continue;
      for (const d of [-1.76, 1.76]) m.floor(x + d, 0.12, z, 0.13, 3.3, white);
    }
    for (const edge of [-5.4, 5.32]) m.floor(x + edge, 0.12, -180, 0.1, 360, white);
  }
}

// Kildegårds Plads, or the northern bridge.
function bridge(m: Model, north: boolean, night: boolean, assets?: Actor[]) {
  const edge = north ? 7.4 : 10.7;
  const segments = north
    ? [[-270, NORTH_BENDS[0]], NORTH_BENDS, [NORTH_BENDS[1], 285]]
    : [
        [-270, 0],
        [0, 280],
      ];
  for (const [a, b] of segments) {
    const half = north ? 5.25 : a < 0 ? 6.62 : 7.3;
    const mid = (a + b) / 2;
    const p = roadPose(mid, 0, north);
    const deck = m.at(p.x, 0, p.z, p.angle);
    const length = b - a;
    const start = -length / 2;
    deck.floor(start - 1, 0.16, -half, length + 2, half * 2, road, asphalt);
    deck.box(start - 1, -0.74, -edge, length + 2, 0.88, edge * 2, 0xbcb19c, paving);
    for (const d of [-half + 0.18, half - 0.18, -0.12, 0.12]) deck.floor(start, 0.18, d, length, 0.12, white);
    for (let u = start; u < length / 2 - 3; u += 7)
      for (const d of [-3.55, 3.55]) deck.floor(u, 0.175, d, 3.32, 0.13, white);
  }
  const deck = m.at(0, 0, north ? NORTH : 0, north ? 0 : CROSS);
  const slope = north ? 0 : SKEW;
  const scale = north ? 1 : 1 / Math.cos(CROSS);
  railings(deck, edge, slope, scale, night, assets);
  if (north) northPockets(deck);
  else turnPockets(deck, scale);
}

// The railings run between the service roads, clear of the zebras.
function railings(deck: Model, edge: number, slope: number, scale: number, night: boolean, assets?: Actor[]) {
  for (const side of [-1, 1]) {
    const d = side * (edge - 0.17);
    const start = 8 * scale + d * slope;
    const span = 33 * scale;
    obstacle(assets, deck.at(start + span / 2, 0, d + 0.12), span, 0.24);
    deck.box(start, 0.14, d, span, 0.22, 0.24, 0x94918b);
    for (const y of [0.5, 1.15]) deck.box(start, y, d, span, 0.09, 0.13, metal);
    for (let j = 0; j < span; j += 1.38) deck.box(start + j, 0.35, d, 0.085, 0.8, 0.09, metal);
    for (const pos of [start + 1, start + span - 1]) {
      const post = deck.at(pos, 0.14, d, -side * turn);
      lampPost(post, night);
      post.light(2.92, 7.56, 0);
    }
  }
}

// The raised islands in the middle of the bridges, with a white edge all round.
function island(m: Model, { x, z, angle, length, width }: (typeof islands)[number]) {
  const p = m.at(x, 0, z, angle), u = length / 2, v = width / 2;
  p.box(-u, 0.17, -v, length, 0.15, width, 0xbfb9a6, paving);
  for (const s of [-1, 1]) {
    p.floor(-u, 0.33, s * (v - 0.05) - 0.05, length, 0.1, white);
    p.floor(s * (u - 0.05) - 0.05, 0.33, -v, 0.1, width, white);
  }
}

// The turn pockets on Kildegårds Plads, to either side of its island.
function turnPockets(deck: Model, scale: number) {
  const mid = (EAST * scale) / 2;
  for (const dir of [-1, 1]) {
    const side = deck.at(mid, 0, 0, dir === 1 ? 0 : PI);
    for (const d of [1.84, 5.26]) {
      side.floor(1.3, 0.215, d - 0.09, 3.9, 0.18, white);
      side.face(
        [
          [5.1, 0.215, d - 0.46],
          [6.4, 0.215, d],
          [5.1, 0.215, d + 0.46],
        ],
        white,
      );
    }
  }
}

function northPockets(deck: Model) {
  for (const side of [-1, 1]) {
    const lane = deck.at(24.5, 0, 0, side === 1 ? 0 : PI);
    lane.floor(2, 0.19, 2.22, 5, 0.22, white);
    lane.face(
      [
        [7, 0.19, 1.68],
        [8.8, 0.19, 2.33],
        [7, 0.19, 2.98],
      ],
      white,
    );
  }
}

export function roads(m: Model, night: boolean, assets?: Actor[]) {
  // The raised road hides both the terrain and the paving underneath.
  for (const x of [0, EAST]) m.floor(x - 5.3, 0.105, -270, 10.6, 540, road, asphalt);
  motorwayCut(m, assets);
  serviceRoads(m);
  for (const north of [false, true]) bridge(m, north, night, assets);
  for (const [x, z, u, v] of streets) {
    const length = Math.hypot(u - x, v - z);
    const street = m.at(x, 0, z, Math.atan2(v - z, u - x));
    street.floor(0, 0.054, -4.8, length, 9.6, 0xc1bba8, paving);
    street.floor(0, 0.066, -3.3, length, 6.6, road, asphalt);
  }
  cycleTracks(m);
  for (const j of junctions) markings(m, j);
  for (const one of islands) island(m, one);
  for (const stop of Object.values(STOPS)) {
    const dx = Math.cos(stop.angle),
      dz = Math.sin(stop.angle);
    shelter(
      m.at(
        stop.x - dz * (stop === STOPS.west ? 3.15 : 2),
        0,
        stop.z + dx * (stop === STOPS.west ? 3.15 : 2),
        stop.angle,
      ),
      stop === STOPS.west,
      night,
      assets,
    );
  }
}
