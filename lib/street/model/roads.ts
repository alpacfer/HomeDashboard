// What belongs to the roads: the lines and the pavements of the service road on either side,
// of the two bridges across and of the side streets. The asphalt and the kerbs are in ./kerbs, the
// paint of the junctions in ./markings, the lanes across in ./paint, and where the lanes run in lib/street/traffic.ts.
// The motorway in its cut and the ground beside that are in ./motorway.

import { Model } from '@/lib/street/render';
import { streets } from '@/lib/street/plan';
import { BED, KERB, LEVEL, VERGE, decks, lengthwise, sideOf } from '@/lib/street/plan/paving';
import {
  CROSS, CUT, EAST, NORTH, SKEW, STOPS, junctions, roadPose, trackWidth,
} from '@/lib/street/traffic';
import { PI, turn, white, metal, paving, setts } from './materials';
import { type Actor, obstacle } from './actor';
import { markings, cycleTracks } from './markings';
import { laneArrow, lanePaint, laneWord } from './paint';
import { crossed, motorwayCut, openings } from './motorway';
import { busPost, shelter, lampPost } from './furniture';
import { aside } from './details/aside';

const slab = 0xbcb19c, pale = 0xe2dfd6, rail = 0x8c9499;

// The corners of the bridges, where the crossings of Lyngbyvej land.
function bridgeEnds(m: Model, assets?: Actor[]) {
  for (const side of [1, -1]) {
    const open = openings(side), wall = side > 0 ? CUT.west : CUT.east, kerb = side > 0 ? VERGE - 0.3 : BED + 0.1;
    for (const i of [0, 1]) {
      const from = open[i][1], to = open[i + 1][0], x = Math.min(wall, kerb), width = Math.abs(wall - kerb);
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
    // Small stones where the island runs out, at either end of its slabs.
    strip(KERB, KERB + trackWidth, LEVEL.pavement - 0.005, stop.z - 18, 36, 0x9b9a98, setts);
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
    const corners = lengthwise(piece, side * (piece.half - 0.1), side * piece.edge, LEVEL.pavement - 0.002, side * (piece.halfTo - 0.1), side * piece.edgeTo);
    m.face(corners.map(([x, y, z]) => [x, y, z]), slab, paving);
  }
  const deck = m.at(0, 0, north ? NORTH : 0, north ? 0 : CROSS);
  const slope = north ? 0 : SKEW;
  const scale = north ? 1 : 1 / Math.cos(CROSS);
  // What carries it over the motorway.
  const start = (CUT.west - 0.4) * scale - edge * slope;
  deck.box(start, -0.74, -edge, (CUT.east + 0.4) * scale + edge * slope - start, 0.72, edge * 2, 0xaaa59b);
  // Six round columns stand in the middle of the motorway.
  for (let i = 0; i < 6; i++) {
    const v = (i - 2.5) * ((edge * 2 - 3) / 5), at = deck.at((CUT.middle * scale) + v * slope, CUT.floor, v, CROSS / 4);
    for (const turned of [0, PI / 4]) at.at(0, 0, 0, turned).box(-0.29, 0, -0.29, 0.58, -0.75 - CUT.floor, 0.58, 0xa7a298);
  }
  railings(deck, edge, slope, scale, night, assets);
}

// The railings of a bridge, from one wall of the cut to the other.
function railings(deck: Model, edge: number, slope: number, scale: number, night: boolean, assets?: Actor[]) {
  for (const side of [-1, 1]) {
    const d = side * (edge - 0.17);
    const start = (CUT.west - 0.1) * scale + d * slope;
    const span = (CUT.east - CUT.west + 0.2) * scale;
    obstacle(assets, deck.at(start + span / 2, 0, d + 0.12), span, 0.24);
    deck.box(start, -0.03, d, span, 0.39, 0.24, 0x94918b);
    // The edge of the bridge, a band of pale concrete, and a rail of upright bars on it.
    const face = side * edge + (side > 0 ? 0 : -0.14);
    deck.box(start, -1.02, face, span, 1.3, 0.14, pale);
    for (const y of [0.42, 1.12]) deck.box(start, y, d, span, 0.08, 0.13, rail);
    aside(deck, 0.09, 0.8, (deck) => {
      for (let j = 0; j < span; j += 1.38) deck.box(start + j, 0.35, d, 0.085, 0.8, 0.09, rail);
      for (let j = 0.2; j < span; j += 0.35) deck.wire([start + j, 0.46, d + 0.06], [start + j, 1.14, d + 0.06], rail);
    });
    for (const pos of [start + 1, start + span - 1]) {
      const post = deck.at(pos, 0.14, d, -side * turn);
      lampPost(post, night);
      post.light(2.92, 7.56, 0);
    }
  }
}

export function roads(m: Model, night: boolean, assets?: Actor[]) {
  motorwayCut(m, night, assets);
  bridgeEnds(m, assets);
  serviceRoads(m);
  for (const north of [false, true]) bridge(m, north, night, assets);
  for (const n of streets.keys()) for (const [near, far] of [[-4.8, -3.2], [3.2, 4.8]]) {
    const [a, b] = sideOf(n, near), [c, d] = sideOf(n, far);
    m.at(0, 0, 0).face([a, b, d, c].map(([x, z]) => [x, LEVEL.side, z]), 0xc1bba8, paving);
  }
  lanePaint(m);
  // By the pizzeria the lane at the kerb is for the buses, and then for whoever turns into Merianvej.
  const kerbLane = (z: number) => m.at(-3.45, LEVEL.line - LEVEL.deckLine, z, turn);
  for (const z of [51, 81]) laneWord(kerbLane(z), 'BUS');
  for (const z of [89.5, 97.5, 105.5]) laneArrow(kerbLane(z), 'right');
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
