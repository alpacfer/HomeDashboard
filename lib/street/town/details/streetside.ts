// What stands along the pavements and lies in the roads: the cabinets, the covers, the names
// of the streets, and what is at the bus stops. Laid out once for all of the way.
import { LEVEL } from '../../plan/paving';
import { along, gapAt, halfAt, roads, TRACK, WALK, type RoadName } from '../roads';
import { ISLAND } from '../crossings';
import { stops, zebras } from '../places';
import type { Item } from './yards';
import type { Kind } from './sizes';

// A street that leaves one of the main roads: how far along, on which side, what it is
// called, and half of how wide it is. A name is only put up where it is known.
export const corners: readonly { road: RoadName; d: number; side: 1 | -1; half: number; name?: string }[] = [
  { road: 'avenue', d: 73, side: -1, half: 3, name: 'Ellegårdsvænge' }, { road: 'avenue', d: 274, side: -1, half: 3, name: 'Ellemosevej' }, { road: 'avenue', d: 304, side: 1, half: 3, name: 'Ellemosevej' },
  { road: 'avenue', d: 416, side: 1, half: 3, name: 'Kærvangen' }, { road: 'avenue', d: 553, side: 1, half: 3 }, { road: 'avenue', d: 766, side: 1, half: 3 },
];
// Paths for whoever walks or rides: a bollard stands in the mouth of each.
const paths: readonly (readonly [RoadName, number, 1 | -1])[] = [['avenue', 158, -1], ['avenue', 195, 1], ['avenue', 243, -1], ['avenue', 334, -1], ['avenue', 298.4, 1], ['avenue', 309.6, 1], ['avenue', 411, -1], ['avenue', 460, 1], ['allé', 194, 1], ['allé', 220, -1], ['allé', 264, -1]];

// `open`: it has to keep clear of the drives and the side streets, which only the cell that
// it is in can tell.
export type Beside = Item & { open: boolean };
export const streetside: readonly Beside[] = (() => {
  const list: Beside[] = [];
  let seed = 90127;
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // `off` from the middle of the road, and `turned` from facing it.
  const put = (kind: Kind, road: RoadName, d: number, side: 1 | -1, off: number, y: number, { turned = 0, open = false, name = undefined as string | undefined } = {}) => {
    const p = along(roads[road], d, side * off);
    list.push({ kind, x: p.x, z: p.z, y, angle: p.angle + (side > 0 ? Math.PI : 0) + turned, seed: Math.floor(rng() * 1e9), open, name });
  };
  for (const [key, road] of Object.entries(roads) as [RoadName, (typeof roads)[RoadName]][]) {
    const [first, last] = [road.trim[0] + 8, road.length - road.trim[1] - 8], back = (d: number) => halfAt(road, d) + TRACK + WALK;
    for (const side of [1, -1] as const) {
      // The bridge has railings and nothing else.
      if (key !== 'bridge') for (let d = first + 20 * rng(); d < last; d += 48 + 44 * rng()) {
        const n = rng() < 0.45 ? 1 : rng() < 0.6 ? 2 : 3;
        for (let i = 0, at = d; i < n; i++, at += 0.86) put('cabinet', key, at, side, back(at) - 0.1, LEVEL.pavement, { open: true });
      }
      if (key !== 'bridge') for (let d = first + 90 * rng(); d < last; d += 150 + 160 * rng()) put('parkingSign', key, d, side, halfAt(road, d) + TRACK + 0.3, LEVEL.pavement, { turned: Math.PI / 2, open: true });
      for (let d = first + 12 * rng(); d < last; d += 24 + 8 * rng()) {
        put('gully', key, d, side, halfAt(road, d) - 0.24, LEVEL.road);
        if (rng() < 0.6) put('manhole', key, d + 5 + 9 * rng(), side, back(d) - 0.5 - 1.1 * rng(), LEVEL.pavement);
      }
    }
    for (let d = first + 15 * rng(); d < last; d += 38 + 22 * rng()) if (!zebras.some((z) => key === 'avenue' && Math.abs(z - d) < 5)) put('manhole', key, d, rng() < 0.5 ? 1 : -1, Math.max(1.2, halfAt(road, d) * 0.45), LEVEL.road);
  }
  for (const { road, d, side, half, name } of corners) put('streetName', road, d + half + 2, side, halfAt(roads[road], d) + TRACK + WALK - 0.12, LEVEL.pavement, { turned: Math.PI / 2, name });
  for (const [road, d, side] of paths) put('bollard', road, d, side, halfAt(roads[road], d) + TRACK + WALK + 1.2, 0);
  // At either end of an island a sign for those who drive up to it, but where the road comes to
  // a crossing and one walks over it.
  for (const [key, road] of Object.entries(roads) as [RoadName, (typeof roads)[RoadName]][]) {
    const first = road.trim[0] + 6, last = road.length - road.trim[1] - 6;
    let from = -1;
    for (let d = first; d <= last + 0.5; d += 0.5) {
      const island = d <= last && gapAt(road, d) >= ISLAND;
      if (island && from < 0) from = d;
      if (island || from < 0) continue;
      if (d - from > 8) for (const [at, way] of [[from + 1.2, 1], [d - 1.7, -1]] as const)
        if (at > first + 4 && at < last - 4 && !zebras.some((z) => key === 'avenue' && Math.abs(z - at) < 3.5)) put('keepRight', key, at, 1, 0, LEVEL.island, { turned: (-way * Math.PI) / 2 });
      from = -1;
    }
  }
  // At a stop: a bin on its post, past the end of the shelter, at the back of the pavement where
  // nobody walks.
  for (const [key, road] of Object.entries(roads) as [RoadName, (typeof roads)[RoadName]][]) for (const stop of Object.values(stops)) {
    if (stop.road === road) put('litterBin', key, stop.at + stop.side * 1.5, stop.side, halfAt(road, stop.at) + TRACK + WALK - 0.1, LEVEL.pavement);
  }
  return list;
})();
