// The ground under everything, and what belongs to the roads: the motorway in its
// cut, the lines and the pavements of the service road on either side of it, of the two
// bridges across and of the side streets. The asphalt and the kerbs are in ./kerbs, the
// paint of the junctions in ./markings, and where the lanes run in lib/street/traffic.ts.

import { EDGE } from '@/lib/street/land';
import { Model } from '@/lib/street/render';
import { straights, streets } from '@/lib/street/plan';
import { BED, KERB, LEVEL, VERGE, decks, lengthwise } from '@/lib/street/plan/paving';
import {
  CROSS, CUT, EAST, MOTORWAY_LANES, SKEW, NORTH, roadPose, STOPS, junctions, junctionAt, trackWidth,
} from '@/lib/street/traffic';
import { PI, turn, white, metal, asphalt, lawn, paving, ribbed } from './materials';
import { type Actor, obstacle } from './actor';
import { markings, cycleTracks } from './markings';
import { busPost, shelter, lampPost } from './furniture';
import { aside } from './details/aside';

const road = 0x777078, slab = 0xbcb19c;
// How high what carries the bridges reaches: a little way under the road.
const UNDER = -0.02;

// The stretches beside the cut between the ends of the bridges, at one side of
// it. An end is as wide as the crossings that land on it.
function openings(side: number): [number, number][] {
  const ends = [true, false].flatMap((north) => {
    const { z, arms, slope } = junctionAt(side, north), land = z + side * 2.3 * slope;
    return [land + arms[0] - 1.9, land + arms[1] + 1.9];
  });
  return [[-250, ends[0]], [ends[1], ends[2]], [ends[3], 250]];
}
// Where the road of a bridge goes over a wall of the cut: from and to.
function crossed(side: number, north: boolean): [number, number] {
  const { z } = junctionAt(side, north), wall = side > 0 ? CUT.west : CUT.east;
  const edge = north ? 7.3 : 10.6 / Math.cos(CROSS), middle = z + (wall - (side > 0 ? 0 : EAST)) * (north ? 0 : SKEW);
  return [middle - edge, middle + edge];
}
// The corners of the bridges, where the crossings of Lyngbyvej land.
function bridgeEnds(m: Model, assets?: Actor[]) {
  for (const side of [1, -1]) {
    const open = openings(side), wall = side > 0 ? CUT.west : CUT.east, kerb = side > 0 ? VERGE - 0.3 : BED + 0.1;
    for (const i of [0, 1]) {
      const from = open[i][1], to = open[i + 1][0], x = Math.min(wall, kerb), width = Math.abs(wall - kerb);
      m.box(x, CUT.floor, from, width, -0.02 - CUT.floor, to - from, slab, paving);
      m.floor(x, LEVEL.pavement, from, width, to - from, slab, paving);
      const [start, end] = crossed(side, !i);
      for (const [a, b] of [[from, start], [end, to]]) {
        obstacle(assets, m.at(wall - side * 0.12, 0, (a + b) / 2), 0.14, b - a);
        for (const y of [0.5, 1.15]) m.box(wall - side * 0.12 - 0.06, y, a, 0.12, 0.09, b - a, metal);
        for (let v = a; v < b; v += 1.38) m.box(wall - side * 0.12 - 0.04, 0.15, v, 0.08, 1, 0.08, metal);
      }
    }
  }
}

// The motorway and what holds the ground back on either side of it: a green slope
// with a crash barrier on the west, a dark steel wall with creepers and a row of
// round trees on the east. The bridges over it are below.
function motorwayCut(m: Model, assets?: Actor[]) {
  const { west, east, middle, floor } = CUT;
  // The yard of the corner block lies lower than this, and has its own floor.
  m.floor(EDGE, 0, -400, -41.4 - EDGE, 800, 0x8a974b, lawn);
  m.floor(-41.4, 0, -400, 41.4 + VERGE, 400 - 51.2, 0x8a974b, lawn);
  m.floor(-20.6, 0, -51.2, 20.6 + VERGE, 13.3, 0x8a974b, lawn);
  m.floor(-41.4, 0, -37.9, 41.4 + VERGE, 437.9, 0x8a974b, lawn);
  m.floor(BED, 0, -400, 400, 800, 0x8a974b, lawn);
  m.floor(west, floor, -400, east - west, 800, road, asphalt);
  m.at(west, floor, 250, -PI / 2).wall(0, 0, 0, 500, 2.2, 0x55565b, paving);
  // Up to the bridges, and higher only beside them: it would come through the road.
  m.at(east, floor, -250, PI / 2).wall(0, 0, 0, 500, UNDER - floor, 0x3a3d45, ribbed);
  const north = crossed(-1, true), south = crossed(-1, false);
  for (const [from, to] of [[-250, north[0]], [north[1], south[0]], [south[1], 250]])
    m.at(east, UNDER, from, PI / 2).wall(0, 0, 0, to - from, 0.1 - UNDER, 0x3a3d45, ribbed);
  for (const [from, to] of openings(1)) {
    // The slope, and the shrubs that cover it to the top.
    m.face([[VERGE, 0.5, from], [VERGE, 0.5, to], [west, floor + 2.2, to], [west, floor + 2.2, from]], 0x56693a, lawn, 0.86);
    m.box(VERGE, 0, from, 0.75, 0.62, to - from, 0x5c7238, lawn);
    // What stops a car is the back of the hedge, so a wheel may go into it.
    obstacle(assets, m.at(VERGE + 0.6, 0, (from + to) / 2), 0.36, to - from);
    barrier(m, VERGE - 0.12, from, to);
  }
  for (const [from, to] of openings(-1)) {
    m.floor(east, 0.16, from, BED - east, to - from, 0x7c5b3c, lawn);
    m.box(east - 0.1, 0.1, from, 0.4, 0.85, to - from, 0x4d6434, lawn);
    m.box(BED - 0.16, 0, from, 0.16, 0.17, to - from, 0xb9b3a4);
    obstacle(assets, m.at((east + BED - 0.5) / 2, 0, (from + to) / 2), BED - 0.5 - east, to - from);
  }
  // The side lane has a low dark wall of its own, and the middle is planted.
  m.box(west + 1.75, floor, -250, 0.4, 0.95, 500, 0x4a4c53);
  m.box(middle - 0.8, floor, -250, 1.6, 0.3, 500, 0x6d5a3d, lawn);
  for (const x of [-0.72, 0.6]) barrier(m, middle + x, -250, 250, floor);
  for (let z = -225; z <= 225; z += 50) m.box(middle - 0.12, floor, z, 0.24, 13, 0.24, metal);
  const [first, second] = MOTORWAY_LANES, apart = second - first;
  for (const side of [-1, 1]) {
    for (const u of [first + apart / 2, second + apart / 2])
      for (let z = -180; z <= 180; z += 8) m.floor(middle + side * u, floor + 0.02, z, 0.18, 4, white);
    for (const u of [first - apart / 2 - 0.1, MOTORWAY_LANES[2] + apart / 2]) m.floor(middle + side * u, floor + 0.02, -250, 0.16, 500, white);
  }
  // Two water mains cross on their own under the south bridge's north side.
  const pipes = m.at(5.1, -0.9, -22, Math.atan2(17, 30));
  for (const v of [0, 1.35]) pipes.box(0, 0, v, 34.5, 0.85, 0.85, 0x8c9299);
}
function barrier(m: Model, x: number, from: number, to: number, y = 0) {
  m.box(x, y + 0.42, from, 0.1, 0.3, to - from, 0xd3d4cf);
  aside(m, 0.1, 0.5, (m) => {
    for (let z = from + 1; z < to && z < 110; z += 4) if (z > -140) m.box(x + 0.02, y, z, 0.07, 0.5, 0.1, metal);
  });
}

// The two one-way halves of Lyngbyvej: two lanes and a cycle track, with a pavement
// behind that, and none on the side of the motorway.
function serviceRoads(m: Model) {
  for (const side of [1, -1]) {
    const x = side === 1 ? 0 : EAST;
    const strip = (from: number, to: number, y: number, z: number, d: number, colour: number, tex?: typeof paving) =>
      m.floor(x - side * (side === 1 ? to : from), y, z, to - from, d, colour, tex);
    // From the kerb of the track, and round behind it where it goes about a bus stop.
    strip(KERB + trackWidth, 7.85, LEVEL.pavement - 0.01, -270, 540, 0xbdb7a5, paving);
    const stop = side === 1 ? STOPS.south : STOPS.north;
    strip(KERB, KERB + trackWidth, LEVEL.pavement - 0.005, stop.z - 18, 36, 0xbdb7a5, paving);
    strip(KERB, 9.99, LEVEL.pavement, stop.z - 10, 20, 0xbdb7a5, paving);
    for (let z = -175; z < 187; z += 7) {
      if (Math.abs(z - x * SKEW) < 21 || Math.abs(z - NORTH) < 14) continue;
      strip(1.7, 1.83, LEVEL.line, z, 3.3, white);
    }
    for (const edge of [-1.72, 5.09]) strip(edge, edge + 0.1, LEVEL.line, -180, 360, white);
  }
}

// Kildegårds Plads, or the northern bridge.
function bridge(m: Model, north: boolean, night: boolean, assets?: Actor[]) {
  const edge = north ? 7.4 : 10.7;
  for (const piece of decks) if (piece.north === north) for (const side of [-1, 1]) {
    // A little way under the kerb, which cuts it.
    const corners = lengthwise(piece, side * (piece.half - 0.1), side * piece.edge, LEVEL.pavement - 0.002);
    m.face(corners.map(([x, y, z]) => [x, y, z]), slab, paving);
  }
  for (const [a, b] of straights[north ? 'north' : 'south']) {
    // Kongelysvej is a street like any other, with cars at the kerb.
    if (north && (a < -50 || a > EAST)) continue;
    const half = decks.find((o) => o.north === north && o.from === a)!.half, mid = (a + b) / 2;
    const p = roadPose(mid, 0, north);
    const deck = m.at(p.x, 0, p.z, p.angle);
    const start = (a - b) / 2;
    // Only the bridge itself has lanes in the north, and the street behind it a
    // short double line up to the light.
    const [from, to] = north ? [Math.max(start, -1.5 - mid), Math.min(-start, EAST + 1.5 - mid)] : [start, -start];
    for (const d of [-half + 0.18, half - 0.3, -0.12, 0.12]) deck.floor(from, LEVEL.deckLine, d, to - from, 0.12, white);
    for (let u = from; u < to - 3; u += 7)
      for (const d of [-3.55, 3.55]) deck.floor(u, LEVEL.deckLine, d, 3.32, 0.13, white);
    if (north) for (const d of [-0.16, 0.08]) deck.floor(-26 - mid, LEVEL.deckLine, d, 9.5, 0.1, white);
  }
  const deck = m.at(0, 0, north ? NORTH : 0, north ? 0 : CROSS);
  const slope = north ? 0 : SKEW;
  const scale = north ? 1 : 1 / Math.cos(CROSS);
  // What carries it over the motorway.
  const start = (CUT.west - 0.4) * scale - edge * slope;
  deck.box(start, -0.74, -edge, (CUT.east + 0.4) * scale + edge * slope - start, 0.72, edge * 2, slab, paving);
  railings(deck, edge, slope, scale, night, assets);
  if (north) northPockets(deck);
  else turnPockets(deck, scale);
}

// The railings of a bridge, from one wall of the cut to the other.
function railings(deck: Model, edge: number, slope: number, scale: number, night: boolean, assets?: Actor[]) {
  for (const side of [-1, 1]) {
    const d = side * (edge - 0.17);
    const start = (CUT.west - 0.1) * scale + d * slope;
    const span = (CUT.east - CUT.west + 0.2) * scale;
    obstacle(assets, deck.at(start + span / 2, 0, d + 0.12), span, 0.24);
    deck.box(start, -0.03, d, span, 0.39, 0.24, 0x94918b);
    for (const y of [0.5, 1.15]) deck.box(start, y, d, span, 0.09, 0.13, metal);
    aside(deck, 0.09, 0.8, (deck) => {
      for (let j = 0; j < span; j += 1.38) deck.box(start + j, 0.35, d, 0.085, 0.8, 0.09, metal);
    });
    for (const pos of [start + 1, start + span - 1]) {
      const post = deck.at(pos, 0.14, d, -side * turn);
      lampPost(post, night);
      post.light(2.92, 7.56, 0);
    }
  }
}

// The turn pockets on Kildegårds Plads, to either side of its island.
function turnPockets(deck: Model, scale: number) {
  const mid = (EAST * scale) / 2;
  for (const dir of [-1, 1]) {
    const side = deck.at(mid, 0, 0, dir === 1 ? 0 : PI);
    for (const d of [1.84, 5.26]) {
      side.floor(1.3, LEVEL.paint, d - 0.09, 3.9, 0.18, white);
      side.face(
        [
          [5.1, LEVEL.paint, d - 0.46],
          [6.4, LEVEL.paint, d],
          [5.1, LEVEL.paint, d + 0.46],
        ],
        white,
      );
    }
  }
}

function northPockets(deck: Model) {
  for (const side of [-1, 1]) {
    const lane = deck.at(EAST / 2, 0, 0, side === 1 ? 0 : PI);
    lane.floor(2, LEVEL.deckLine, 2.22, 5, 0.22, white);
    lane.face(
      [
        [7, LEVEL.deckLine, 1.68],
        [8.8, LEVEL.deckLine, 2.33],
        [7, LEVEL.deckLine, 2.98],
      ],
      white,
    );
  }
}

export function roads(m: Model, night: boolean, assets?: Actor[]) {
  motorwayCut(m, assets);
  bridgeEnds(m, assets);
  serviceRoads(m);
  for (const north of [false, true]) bridge(m, north, night, assets);
  for (const [x, z, u, v] of streets) {
    const length = Math.hypot(u - x, v - z), street = m.at(x, 0, z, Math.atan2(v - z, u - x));
    for (const d of [-4.8, 3.2]) street.floor(0, LEVEL.side, d, length, 1.6, 0xc1bba8, paving);
  }
  cycleTracks(m);
  for (const j of junctions) markings(m, j);
  for (const [stop, back, apart] of [[STOPS.south, 2, 3.3], [STOPS.north, 2, 5.5], [STOPS.west, 3.15, 0]] as const) {
    const place = m.at(stop.x, 0, stop.z, stop.angle).at(0, 0, back);
    // The two stops of +Way have a pair of shelters each, with the post in between.
    // The 164 has none.
    busPost(apart ? place : place.at(2.94, 0, 0), assets);
    if (apart) for (const u of [-apart, apart]) shelter(place.at(u, 0, 0), night, assets);
  }
  // Where the bus the other way stops, by the forecourt of Shell: at the back of the
  // pavement, open to the road.
  const east = roadPose(97.6, 10.1);
  shelter(m.at(east.x, 0, east.z, east.angle), night, assets);
}
