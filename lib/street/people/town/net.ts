// Where one can walk out in the town: the pavements of Ellegårdsvej on both sides, the path
// over the bridge, the ways to the station and to the Lidl, and the three roads that lead
// off the map. It goes on from the net of the square (../paths), which takes these places
// and pieces in behind its own.
import {
  along, arms, halfAt, haltOf, onArm, armHalf, lidl, roads, stops, TRACK, ZEBRA, zebras,
  type CrossingName, type Road, type RoadName, type StopName,
} from '@/lib/street/town';
import { homes, type Home } from '@/lib/street/town/homes';
import { inFront, ways } from '@/lib/street/town/forecourt';
import { stationDoor } from '@/lib/street/town/rail';
import { HALF, paths as creekWays } from '@/lib/street/town/creek';
import { circle } from '@/lib/street/plan/kongelysvej';
import { wing } from '@/lib/street/town/details/shopfront';
import { shelters } from './blocks';

export type TownLights = { crossing: CrossingName; road: RoadName };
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
// the bus goes, and the pole itself.
const SHELTER = [-9.4, 0.9] as const, POLE = [-0.3, 0.3] as const;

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

// Where the paths of the gardens come out, for the houses on this side of a road.
const gateOf = ({ index }: Home) => 'home' + index;
function gardens(road: Road, side: 1 | -1, from: number, to: number) {
  return homes.filter((home) => home.road === road && home.side === side && home.at >= from && home.at <= to).map((home) => [home.at, gateOf(home)] as const);
}

const { avenue, north, south, allé } = roads, END = avenue.length - avenue.trim[1] - ZEBRA;
// One walks on the stripes beside the middle, where the sign stands on either side: on that
// side of it where there is no lamp.
const stripes = zebras.map((at, i) => at + (i === 2 ? -0.75 : 0.75));
// Ellegårdsvej: on the side of the station all the way from the square, and on the other from
// the first of the houses that somebody lives in.
const WEST = Math.min(stripes[0] - 9, ...homes.filter(({ road, side }) => road === avenue && side > 0).map(({ at }) => at));
const zebraMarks = (side: string) => stripes.map((at, i) => [at, 'zebra' + i + side] as const);
pavement(avenue, -1, 14, END, [[14, 'square'], ...gardens(avenue, -1, 14, END), ...zebraMarks('S'), [126.6, 'gravelS'], [142.5, 'bikeS'], [stops.ellemosevej.at, 'ellemosevej'], [stops.stationEast.at, 'stationEast'], [END, 'avenueS']]);
pavement(avenue, 1, WEST, END, [...gardens(avenue, 1, WEST, END), ...zebraMarks('N'), [127.8, 'gravelN'], [140.6, 'bikeN'], [stops.kærvangen.at, 'kærvangen'], [stops.stationWest.at, 'stationWest'], [END, 'avenueN']]);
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
pavement(north, 1, north.trim[0] + 2, north.length, [...gardens(north, 1, north.trim[0] + 2, north.length), [north.trim[0] + 2, 'northCorner'], [north.length, 'north']]);
round('station', avenueN, ['avenue', -1], ['north', 1], townNode('northCorner'));

// Over the bridge, on the side of the station.
const { bridge } = roads, OVER = [bridge.trim[0] + 3, bridge.length - bridge.trim[1] - ZEBRA] as const;
pavement(bridge, -1, OVER[0], OVER[1], [[OVER[0], 'bridgeStart'], [ways.east.d, 'east'], [ways.west.d, 'west'], [OVER[1], 'bridgeEnd']]);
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
pavement(allé, 1, allé.trim[0] + ZEBRA + 1, allé.length, [...gardens(allé, 1, allé.trim[0] + ZEBRA + 1, allé.length), [allé.trim[0] + ZEBRA + 1, 'alléCorner'], [stops.lidl.at, 'lidlStop'], [allé.length, 'allé']]);
join(alléN, townNode('alléCorner'));
pavement(south, 1, south.trim[0] + ZEBRA + 1, south.length, [...gardens(south, 1, south.trim[0] + ZEBRA + 1, south.length), [south.trim[0] + ZEBRA + 1, 'southCorner'], [south.length, 'south']]);
join(southW, townNode('southCorner'));

const front = node(stationDoor.x + 3 * Math.cos(stationDoor.angle), stationDoor.z + 3 * Math.sin(stationDoor.angle), 'station');
// Past either end of the railing, and between the bicycles along the house and those along it.
for (const [name, { by }] of Object.entries(ways)) {
  let last = townNode(name);
  for (const [u, v] of by) {
    const { x, z } = inFront(u, v), next = node(x, z);
    join(last, next, 0.5);
    last = next;
  }
  join(last, front, 0.5);
}

// Along the creek: on the asphalt, where the bicycles are too, and on the gravel, with the
// crossing between them and the way in from the end of Kongelysvej, through its two gates.
// Each goes from where it begins to the pavement, or off the map.
type CreekWay = keyof typeof creekWays;
const creekside = (name: CreekWay, ends: readonly [start?: string, end?: string], marks: Readonly<Record<number, string>> = {}) => {
  const { kind, line } = creekWays[name], room = HALF[kind] - 0.45;
  let last = ends[0] ? townNode(ends[0]) : -1;
  line.forEach(([x, z], i) => {
    const before = i ? line[i - 1] : line[0], parts = i ? Math.ceil(Math.hypot(x - before[0], z - before[1]) / LONGEST) : 1;
    for (let k = 1; k <= parts; k++) {
      const next = node(before[0] + ((x - before[0]) * k) / parts, before[1] + ((z - before[1]) * k) / parts, k === parts ? marks[i] : undefined);
      if (last >= 0) join(last, next, room);
      last = next;
    }
  });
  if (ends[1]) join(last, townNode(ends[1]), 0.3);
};
creekside('bikeNorth', [undefined, 'bikeN'], { 0: 'creekNorth', 4: 'bricksWest' });
creekside('gravelNorth', [undefined, 'gravelN'], { 0: 'creekWoods', 4: 'bricksEast' });
creekside('bikeSouth', ['bikeS'], { 12: 'creekSouth' });
creekside('gravelSouth', ['gravelS'], { 3: 'culvert' });
join(townNode('bricksWest'), townNode('bricksEast'), 1.1);
// Over the culvert, where the gravel ends, to the asphalt.
join(townNode('culvert'), node(-325.6, 2.4, 'overCulvert'), 0.6);
{
  // Through the gates, round the one hoop and then the other.
  const [[ax, az], [bx, bz], [cx, cz]] = creekWays.head.line, way = (x: number, z: number, u: number, v: number) => {
    const far = Math.hypot(u - x, v - z), c = (u - x) / far, s = (v - z) / far;
    return (d: number, off: number, name?: string) => node(x + c * d - s * off, z + s * d + c * off, name);
  };
  const inn = way(ax, az, bx, bz), out = way(cx, cz, bx, bz);
  const chain = [inn(0.4, 0.8, 'deadEnd'), inn(2.45, 0.85), inn(2.5, -0.85), inn(4.6, -0.8), node(bx, bz), out(4.6, -0.8), out(2.5, -0.85), out(2.45, 0.85), out(0.4, 0.8)];
  for (let i = 1; i < chain.length; i++) join(chain[i - 1], chain[i], i === 4 || i === 5 ? 0.5 : 0.05);
  join(chain[chain.length - 1], townNode('bricksEast'), 0.3);
  // And the pavement round the circle.
  const r = (circle.from + circle.to) / 2, at = (a: number, name?: string) => node(circle.x + r * Math.cos(a), circle.z + r * Math.sin(a), name);
  const ring = [at(-0.32, 'circleEast'), at(-0.8), at(-1.3), at(-1.72, 'circleGate'), at(-2.3), at(-2.85, 'circleWest')];
  for (let i = 1; i < ring.length; i++) join(ring[i - 1], ring[i], 0.25);
  join(townNode('circleGate'), townNode('deadEnd'), 0.3);
}

// Up to the front doors, beside whatever stands in the drive. There is no pavement on the other
// side of the three roads that lead off the map, so nobody comes on foot from the houses there.
export const paths: readonly { home: Home; nodes: readonly number[] }[] = homes.filter((home) => named.has(gateOf(home))).map((home) => {
  let from = townNode(gateOf(home));
  return { home, nodes: home.walk.map(({ x, z }) => {
    const next = node(x, z);
    join(from, next, 0.1);
    return (from = next);
  }) };
});

// Over the car park of the Lidl: along its two aisles, from one to the other on this side of the
// cars, and to the door. One walks a little to the right in them, and drivers do too.
const AISLES = [[-830.4, -633.4, -601], [-814.6, -633.4, -601]] as const, AISLE = 1.1, PACES = 5.4;
export const aisles: readonly number[] = AISLES.flatMap(([x, from, to]) => {
  const count = Math.round((to - from) / PACES), list = Array.from({ length: count + 1 }, (_, i) => node(x, from + ((to - from) * i) / count));
  for (let i = 1; i <= count; i++) join(list[i - 1], list[i], AISLE);
  return list;
});
join(aisles[0], townNode('lidl'), 0.6);
join(aisles[0], aisles[aisles.length / 2], 0.6);
join(aisles[aisles.length / 2 - 1], aisles[aisles.length - 1], 0.3);
// Round the post in front of the shop.
join(aisles[aisles.length / 2], node(-827.6, -637.8, 'post'), 0.6);
join(townNode('post'), townNode('lidl'), 0.6);

// Along the wing under its roof, past the kiosk and the pizzeria: x along it and z out from it.
export const byWing = (u: number, v: number) => ({
  x: wing.x + Math.cos(wing.angle) * u - Math.sin(wing.angle) * v, z: wing.z + Math.sin(wing.angle) * u + Math.cos(wing.angle) * v, angle: wing.angle,
});
{
  let last = townNode('lidl');
  const on = (x: number, z: number, name?: string) => {
    const next = node(x, z, name);
    join(last, next, 0.25);
    last = next;
  };
  // Between the corner by the doors and the house of the trolleys.
  for (const [x, z] of [[-830.9, -644.6], [-836.6, -648.6], [-839.2, -651.2]]) on(x, z);
  for (const [u, name] of [[4.7, 'kiosk'], [9.6, 'wingBench'], [15.3, 'lago'], [17, 'tables'], [21, 'lastTable']] as const) {
    const { x, z } = byWing(u, 1.6);
    on(x, z, name);
  }
}

// Where one waits for a bus: in a row back from its front door, on the kerb side of the track.
export function waitingAt(stop: StopName, i: number) {
  const { road, at, side } = stops[stop], d = at - side * (1.1 + 0.95 * i), p = along(road, d, side * (halfAt(road, d) + TRACK + 0.36 + (i & 1 ? 0.25 : 0)));
  return { x: p.x, z: p.z, angle: Math.atan2(haltOf(stops[stop]).z - p.z, haltOf(stops[stop]).x - p.x) };
}
