// Where one can walk out in the town: the pavements of Ellegårdsvej on both sides, the path
// over the bridge, the ways to the station and to the Lidl, and the three roads that lead
// off the map. It goes on from the net of the square (../paths), which takes these places
// and pieces in behind its own.
import {
  along, arms, halfAt, haltOf, onArm, armHalf, lidl, nearest, roads, stops, TRACK, ZEBRA, zebras,
  type CrossingName, type Road, type RoadName, type StopName,
} from '@/lib/street/town';
import { shelters, station } from './blocks';

export type TownLights = { crossing: CrossingName; road: RoadName };
// The door of the station, in the middle of its glass front: where it is, and the way one
// faces going out.
export const stationDoor = { x: station.x + 17.4 * Math.cos(station.angle), z: station.z + 17.4 * Math.sin(station.angle), angle: station.angle - Math.PI / 2 };
type Piece = { from: number; to: number; way: 'walk' | 'zebra' | 'road'; room: number; lights?: TownLights };
export const townNodes: { x: number; z: number }[] = [];
export const townPieces: Piece[] = [];
const named = new Map<string, number>();
function node(x: number, z: number, name?: string) {
  townNodes.push({ x, z });
  if (name) named.set(name, townNodes.length - 1);
  return townNodes.length - 1;
}
export function townNode(name: string) {
  const index = named.get(name);
  if (index === undefined) throw new Error('No such place in the town: ' + name);
  return index;
}
const join = (from: number, to: number, room = ROOM, way: Piece['way'] = 'walk', lights?: TownLights) => void townPieces.push({ from, to, way, room, lights });

// How far behind the cycle track one walks, in the middle of the pavement and past a
// shelter, which leaves only its front. Then how far to the side of that there is room, how
// far a piece may be off the bend of the road, and how long it is at most.
const MIDDLE = TRACK + 1.3, FRONT = TRACK + 0.24, ROOM = 0.35, STRAIGHT = 0.16, LONGEST = 44;
// Over how many metres one goes round something.
const TURN = 1.5;
// How far a shelter reaches along the road from the pole of its stop, against the way that
// the bus goes, and the pole itself. And from where to where on the bridge the bicycles of
// those who took the train stand on the pavement, which one passes on the side of the station.
const SHELTER = [-9.4, 0.9] as const, POLE = [-0.3, 0.3] as const, BICYCLES = [36, 60] as const, BEHIND = TRACK + 3.3;

// The pavement on one side of a road, from one place along it to another. `marks` are the
// places that have a name, where other pieces meet it.
function pavement(road: Road, side: 1 | -1, from: number, to: number, marks: readonly (readonly [at: number, name: string])[]) {
  const dir = Math.sign(to - from);
  // What one goes round, from where to where, and how far from the track that is.
  const round: { from: number; to: number; out: number }[] = [];
  for (const [name, stop] of Object.entries(stops)) {
    if (stop.road !== road || stop.side !== side) continue;
    const under = shelters.includes(name as StopName), [a, b] = under ? SHELTER : POLE, ends = [stop.at + side * a, stop.at + side * b];
    round.push({ from: Math.min(...ends), to: Math.max(...ends), out: under ? FRONT : MIDDLE + 0.12 });
  }
  if (road === roads.bridge) round.push({ from: BICYCLES[0], to: BICYCLES[1], out: BEHIND });
  const off = (d: number) => {
    let out: number = MIDDLE;
    for (const one of round) out += (one.out - MIDDLE) * Math.max(0, Math.min(1, Math.min(d - one.from, one.to - d) / TURN + 1));
    return side * (halfAt(road, d) + out);
  };
  const corners: (readonly [number, string])[] = [...marks];
  for (const one of round) corners.push([one.from - TURN, ''], [one.from, ''], [one.to, ''], [one.to + TURN, '']);
  const inside = corners.filter(([at]) => (at - from) * dir >= 0 && (to - at) * dir >= 0).sort((a, b) => (a[0] - b[0]) * dir);
  let last = -1, start = from;
  const put = (d: number, name?: string) => {
    const p = along(road, d, off(d)), next = node(p.x, p.z, name || undefined);
    if (last >= 0) join(last, next);
    last = next;
    start = d;
  };
  const bends = (d: number) => {
    const a = along(road, start, off(start)), b = along(road, d, off(d)), far = Math.hypot(b.x - a.x, b.z - a.z);
    for (let k = 1; k < 6; k++) {
      const e = start + ((d - start) * k) / 6, p = along(road, e, off(e));
      if (Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / far > STRAIGHT) return true;
    }
    return far > LONGEST;
  };
  const list = inside.some(([at]) => at === from) ? inside : [[from, ''] as const, ...inside];
  if (!list.some(([at]) => at === to)) list.push([to, '']);
  for (const [at, name] of list) {
    if (last >= 0) for (let d = start + dir * 4; (at - d) * dir > 3; d += dir * 2) if (bends(d + dir * 2)) put(d);
    if (last >= 0 && Math.abs(at - start) < 0.01) {
      if (name) named.set(name, last);
      continue;
    }
    put(at, name);
  }
}

const { avenue, north, south, allé } = roads, END = avenue.length - avenue.trim[1] - ZEBRA;
// One walks on the stripes beside the middle, where the sign stands on either side: on that
// side of it where there is no lamp.
const stripes = zebras.map((at, i) => at + (i === 2 ? -0.75 : 0.75));
// Ellegårdsvej: on the side of the station all the way from the square, and on the other from
// the first zebra on.
const zebraMarks = (side: string) => stripes.map((at, i) => [at, 'zebra' + i + side] as const);
pavement(avenue, -1, 14, END, [[14, 'square'], ...zebraMarks('S'), [stops.ellemosevej.at, 'ellemosevej'], [stops.stationEast.at, 'stationEast'], [END, 'avenueS']]);
pavement(avenue, 1, stripes[0], END, [...zebraMarks('N'), [stops.kærvangen.at, 'kærvangen'], [stops.stationWest.at, 'stationWest'], [END, 'avenueN']]);
// One waits at the kerb of the track, and drivers give way to whoever does.
stripes.forEach((at, i) => {
  const [south, north] = [-1, 1].map((side) => {
    const { x, z } = along(avenue, at, side * (halfAt(avenue, at) + TRACK + 0.35));
    const edge = node(x, z);
    join(townNode('zebra' + i + (side < 0 ? 'S' : 'N')), edge, 0.55);
    return edge;
  });
  join(south, north, 0.8, 'road');
});
// Over an arm of a crossing with lights, from one end of the zebra to the other.
const end = (crossing: CrossingName, road: RoadName, hand: 1 | -1) => {
  const arm = arms[crossing].find((a) => a.road.name === road)!;
  return onArm(arm, ZEBRA, hand * (armHalf(arm, ZEBRA) + TRACK + 0.6));
};
// Round a corner, from a place on one arm to a place on the next: along the kerb of the
// crossing itself.
type Side = readonly [road: RoadName, hand: 1 | -1];
const cornerAt = (crossing: CrossingName, [road, hand]: Side) => {
  const arm = arms[crossing].find((a) => a.road.name === road)!, { x, z } = onArm(arm, 0, hand * (armHalf(arm, 0) + TRACK + 1.1));
  return node(x, z);
};
function round(crossing: CrossingName, from: number, a: Side, b: Side, to: number) {
  const one = cornerAt(crossing, a), two = cornerAt(crossing, b);
  join(from, one);
  join(one, two, 0.2);
  join(two, to);
}
const over = (crossing: CrossingName, road: RoadName, from: number, to: number) => join(from, to, 0.8, 'zebra', { crossing, road });
const zebraEnd = (crossing: CrossingName, road: RoadName, hand: 1 | -1) => {
  const { x, z } = end(crossing, road, hand);
  return node(x, z);
};
const avenueS = zebraEnd('station', 'avenue', 1), avenueN = zebraEnd('station', 'avenue', -1);
join(townNode('avenueS'), avenueS);
join(townNode('avenueN'), avenueN);
over('station', 'avenue', avenueS, avenueN);
// Round the corner into Vangedevej, and out of the town.
pavement(north, 1, north.trim[0] + 2, north.length, [[north.trim[0] + 2, 'northCorner'], [north.length, 'north']]);
round('station', avenueN, ['avenue', -1], ['north', 1], townNode('northCorner'));

// Over the bridge, on the side of the station.
const { bridge } = roads, OVER = [bridge.trim[0] + 3, bridge.length - bridge.trim[1] - ZEBRA] as const;
export const gate = nearest(bridge, stationDoor.x, stationDoor.z).d;
pavement(bridge, -1, OVER[0], OVER[1], [[OVER[0], 'bridgeStart'], [gate, 'gate'], [OVER[1], 'bridgeEnd']]);
round('station', avenueS, ['avenue', 1], ['bridge', -1], townNode('bridgeStart'));

// Over the road south and over the allé, with the corner of the Lidl in between.
const southE = zebraEnd('lidl', 'south', -1), southW = zebraEnd('lidl', 'south', 1), alléS = zebraEnd('lidl', 'allé', -1), alléN = zebraEnd('lidl', 'allé', 1);
round('lidl', townNode('bridgeEnd'), ['bridge', 1], ['south', -1], southE);
over('lidl', 'south', southE, southW);
over('lidl', 'allé', alléS, alléN);
const [corner, ...toDoor] = lidl.path;
const lidlCorner = node(corner[0], corner[1], 'lidlCorner');
for (const [from, side] of [[southW, ['south', 1]], [alléS, ['allé', -1]]] as const) {
  const edge = cornerAt('lidl', side);
  join(from, edge);
  join(edge, lidlCorner, 0.3);
}
let before = lidlCorner;
toDoor.forEach(([x, z], i) => {
  const next = node(x, z, i === toDoor.length - 1 ? 'lidl' : undefined);
  join(before, next, 0.7);
  before = next;
});
pavement(allé, 1, allé.trim[0] + ZEBRA + 1, allé.length, [[allé.trim[0] + ZEBRA + 1, 'alléCorner'], [stops.lidl.at, 'lidlStop'], [allé.length, 'allé']]);
join(alléN, townNode('alléCorner'));
pavement(south, 1, south.trim[0] + ZEBRA + 1, south.length, [[south.trim[0] + ZEBRA + 1, 'southCorner'], [south.length, 'south']]);
join(southW, townNode('southCorner'));

const front = node(stationDoor.x + 3 * Math.cos(stationDoor.angle), stationDoor.z + 3 * Math.sin(stationDoor.angle), 'station');
join(front, townNode('gate'), 0.6);

// Where one waits for a bus: in a row back from its front door, on the kerb side of the track.
export function waitingAt(stop: StopName, i: number) {
  const { road, at, side } = stops[stop], d = at - side * (1.1 + 0.95 * i), p = along(road, d, side * (halfAt(road, d) + TRACK + 0.36 + (i & 1 ? 0.25 : 0)));
  return { x: p.x, z: p.z, angle: Math.atan2(haltOf(stops[stop]).z - p.z, haltOf(stops[stop]).x - p.x) };
}
