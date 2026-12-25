// What stands in the way of somebody on foot out in the town: the lamps, the signs and poles
// at the kerb, the shelters, the cars that are parked there, and the walls of the station and
// the Lidl with what is on its car park. ../ground files them, and whoever parks there goes by them
// too (lib/street/physics/cars/ground.ts). How it all looks is lib/street/model/town/.
import { makes } from '@/lib/street/chassis';
import { along, halfAt, lampsOf, LIDL, parked, parkedPose, poleOf, roads, stops, TRACK, zebras, type StopName } from '@/lib/street/town';
import { clipped, lamps, lidlBays, racks } from '@/lib/street/town/carpark';
import { house } from '@/lib/street/town/rail';
import { townPosts } from '@/lib/street/traffic/lights';

export type Standing = { x: number; z: number; angle: number; length: number; width: number };
// The front of the station towards Vangedevej, from its left end on, and how deep it is.
const station = house;
// The stops with a shelter, and where that is as seen from the pole.
export const shelters: readonly StopName[] = ['stationWest', 'lidl', 'stationEast'];
export const SHELTER = { x: -5.5, z: 0.1 } as const;

// Two of the clipped hedges of the Lidl are drawn across the pavement along the road south. Until
// they stand behind it, nobody goes round them there: these are the places where there is room.
const hedges = [{ x: -809.5, z: -643.2, w: 5.8, d: 0.8 }, { x: -805.6, z: -613.2, w: 0.6, d: 40.2 }] as const;

export const townBlocks: readonly Standing[] = (() => {
  const list: Standing[] = [];
  const put = (at: { x: number; z: number; angle: number }, u: number, v: number, length: number, width: number) => {
    const c = Math.cos(at.angle), s = Math.sin(at.angle);
    list.push({ x: at.x + u * c - v * s, z: at.z + u * s + v * c, angle: at.angle, length, width });
  };
  for (const road of Object.values(roads)) for (const lamp of lampsOf(road)) put(lamp, 0, 0, 0.36, 0.36);
  for (const [name, stop] of Object.entries(stops)) {
    const pole = poleOf(stop);
    put(pole, 0, 0.56, 0.14, 0.14);
    if (!shelters.includes(name as StopName)) continue;
    // The bench with the glass behind it, and the poster at the end.
    put(pole, SHELTER.x, SHELTER.z + 1.58, 4.9, 0.66);
    put(pole, SHELTER.x - 2.44, SHELTER.z + 0.94, 0.12, 0.64);
  }
  for (const [i, at] of zebras.entries()) for (const side of [-1, 1]) put(along(roads.avenue, at, side * (halfAt(roads.avenue, at) + TRACK + (i ? 0.4 : 0.3))), 0, 0, 0.18, 0.18);
  for (const post of townPosts) put(post, 0, 0, 0.18, 0.18);
  for (const car of parked) put(parkedPose(car), 0, 0, makes[car.make].length, makes[car.make].width);
  // The Lidl by its walls, and its trolleys.
  for (const [i, [x, z]] of LIDL.entries()) {
    const [u, w] = LIDL[(i + 1) % LIDL.length];
    put({ x: (x + u) / 2, z: (z + w) / 2, angle: Math.atan2(w - z, u - x) }, 0, 0, Math.hypot(u - x, w - z), 0.3);
  }
  put({ x: -832.5, z: -643.2, angle: Math.atan2(-0.824, 0.567) }, -19.1, 1.9, 9.2, 3);
  // On its car park: the cars that are always there, the lamps, the clipped hedges, and the
  // bicycles that nobody takes away.
  for (const bay of lidlBays) if (bay.make !== undefined) put(bay, 0, 0, makes[bay.make].length, makes[bay.make].width);
  for (const [x, z] of lamps) put({ x, z, angle: 0 }, 0, 0, 0.36, 0.36);
  for (const [i, { x, z, w, d }] of clipped.entries()) {
    const { x: u, z: v, w: wide, d: deep } = hedges[i] ?? { x, z, w, d };
    put({ x: u, z: v, angle: 0 }, 0, 0, wide, deep);
  }
  for (const rack of racks) if (rack.stays) put(rack, 0, 0, 1.8, 0.5);
  // The station, with the bicycles in front of it.
  put(station, station.long / 2, station.deep / 2, station.long, station.deep);
  put({ x: -750, z: -669.4, angle: station.angle }, 5.9, 0.5, 11.8, 1.7);
  return list;
})();
