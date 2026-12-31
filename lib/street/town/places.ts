// The places on the way that somebody goes to: the bus stops, the crossings on foot, the
// station and the Lidl, with where one walks between them. Off the map (© OpenStreetMap
// contributors, ODbL) and out of pictures taken in the street.
import { makes } from '../chassis';
import { homes } from './homes';
import { along, halfAt, LANE, roads, TRACK, type Road } from './roads';

// A stop: how far along its road the front of the bus halts, and on which side: 1 where
// one drives the way the road is counted, -1 where one drives against it. Named as they are
// on the front of the bus and on its poles.
export type StopName = 'kærvangen' | 'stationWest' | 'lidl' | 'stationEast' | 'ellemosevej';
export type Stop = { road: Road; at: number; side: 1 | -1; name: string };
const { avenue, allé } = roads;
export const stops: Record<StopName, Stop> = {
  kærvangen: { road: avenue, at: 452, side: 1, name: 'Kærvangen' },
  stationWest: { road: avenue, at: 783, side: 1, name: 'Vangede St.' },
  // Across the road from the Lidl, on the way out of the crossing.
  lidl: { road: allé, at: 34, side: 1, name: 'Vangedevej' },
  // Going back into town: past the station, and before the bend.
  stationEast: { road: avenue, at: 848, side: -1, name: 'Vangede St.' },
  ellemosevej: { road: avenue, at: 254, side: -1, name: 'Ellemosevej' },
};
// The zebras on Ellegårdsvej that have no lights, by how far along it they are. The first
// has a gantry with signs over it, the others an island to wait on.
export const zebras = [134.5, 290, 385] as const;

// Where the pole of a stop is: at the back of the kerb, with the road on its side of -z.
export function poleOf({ road, at, side }: Stop) {
  const p = along(road, at, side * (halfAt(road, at) + TRACK + 0.35));
  return { ...p, angle: side > 0 ? p.angle : p.angle + Math.PI };
}
// Where the front of the bus is when it stands there: in the lane at the kerb.
export function haltOf({ road, at, side }: Stop) {
  const p = along(road, at, side * Math.max(LANE, halfAt(road, at) - 1.5));
  return { ...p, angle: side > 0 ? p.angle : p.angle + Math.PI };
}

// The Lidl: round its outline with x towards z, from the corner behind the pizzeria. The
// door is in the short front that looks at the crossing.
type Corner = readonly [x: number, z: number];
export const LIDL: readonly Corner[] = [
  [-826.4, -681.1], [-839.4, -655.3], [-846.9, -652.1], [-832.5, -643.2], [-846.4, -623], [-841.6, -612.6], [-841.4, -597.8], [-860.1, -602.3],
  [-875.2, -611.8], [-860.2, -635.7], [-855, -650], [-835.3, -687.2],
];
export const lidl = {
  // The middle of its two sliding doors, in the glass, and the way one faces going out.
  door: { x: -834.5, z: -639.8, angle: Math.atan2(20.2, -13.9) - Math.PI / 2 },
  // On foot from the zebra to there, past the stand for bicycles.
  path: [[-809.6, -655.6], [-815.4, -651.6], [-822.4, -645.6], [-829.6, -640.6]] as readonly Corner[],
} as const;

// The cars that stand at the kerb of Ellegårdsvej: how far along it, on which side, and which
// of the makes in ../chassis. Nobody drives them, and whoever drives past keeps to the middle.
const everyday = new Set(['city', 'hatch', 'saloon', 'estate', 'crossover', 'suv', 'carrier', 'electric', 'classic', 'van', 'pickup']);
export const ordinary = makes.filter((m) => everyday.has(m.style) && m.extra !== 'taxi' && m.extra !== 'learner').map((m) => m.paint);
export type Parked = { at: number; side: 1 | -1; make: number };
export const parked: readonly Parked[] = (() => {
  const list: Parked[] = [], narrow = ordinary.filter((make) => makes[make].width <= 1.9);
  let seed = 7;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const side of [1, -1] as const) for (let at = 34; at < avenue.length - 55; at += 7) {
    // In rows, with room between them.
    const busy = Math.sin(at / 23 + side) > 0.1;
    if (next() > (busy ? 0.62 : 0.08)) continue;
    const make = narrow[Math.floor(next() * narrow.length)];
    if (zebras.some((z) => Math.abs(z - at) < 13)) continue;
    if (Object.values(stops).some((s) => s.road === avenue && s.side === side && (at - s.at) * side > -22 && (at - s.at) * side < 12)) continue;
    // Not on the bend, where the road has an island in the middle.
    if (at > 278 && at < 396) continue;
    list.push({ at: at + 1.2 * next(), side, make });
  }
  // Nor where it begins, and pushes those who drive past over to the kerb.
  // And nobody stands across a drive that somebody uses, nor so near that they cannot turn in.
  return list.filter(({ at, side }) => (at < 262 || at > 412) && !homes.some((o) => o.road === avenue && o.side === side && Math.abs(o.at - at) < 7));
})();
export const parkedPose = ({ at, side, make }: Parked) => {
  const p = along(avenue, at, side * (halfAt(avenue, at) - 0.06 - makes[make].width / 2));
  return { ...p, angle: side > 0 ? p.angle : p.angle + Math.PI };
};
// The street lamps, at the back of the track, on one side and then on the other.
export const lampsOf = (road: Road) => {
  const list: { x: number; z: number; angle: number }[] = [];
  for (let every = road.trim[0] + 12, i = 0; every < road.length - road.trim[1] - 8; every += 34, i++) {
    // Not right before a shelter, where there is no room to walk past both.
    const side = i % 2 ? -1 : 1, at = every - (road === allé && !i ? 4 : 0), p = along(road, at, side * (halfAt(road, at) + TRACK + 0.25));
    // Its arm reaches over the road.
    list.push({ x: p.x, z: p.z, angle: p.angle - (side * Math.PI) / 2 });
  }
  return list;
};

// The path on the south side of the bridge, along which one gets from the Lidl to the
// station and to the stop of the bus back into town.
export const bridgePath: readonly Corner[] = [[-780, -654], [-756.9, -664.4], [-744.8, -670], [-727.6, -678.6], [-713, -681.6], [-700.4, -676.4], [-684, -650]];
