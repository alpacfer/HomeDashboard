// The shape of whatever is a cab with something behind it: lorries, the ambulance with
// a box, and the two that fetch a broken car. This file is the way in, and the parts
// are in trucks/:
//
//   plans         where the cab, the bed and the lamps of each are: a new one begins here
//   cab           the cab, from its outline
//   loads         the box of a lorry, of the goods vehicle and of an ambulance
//   recovery      beds, winch, ramps and crane
//   lamps         the lamps on the frame
//   silhouettes   all of them from far away
//
// ./cars asks here for those that have no body of their own, so that asCar() draws them
// like any car. The buses are in ./buses.

import { Model } from '@/lib/street/render';
import type { Detail } from './cars/shell';
import { drawCab } from './trucks/cab';
import { rearLamps, truckLamps } from './trucks/lamps';
import { ambulance, freight, lorry } from './trucks/loads';
import { planOf, truckOf } from './trucks/plans';
import { crane, recovery } from './trucks/recovery';
import { truckSilhouette } from './trucks/silhouettes';
import { lightBar } from './cars/beacons';
import { wheel } from './cars/wheels';

export const isTruck = (paint: number) => !!planOf(paint);

// `near` leaves out the wheels, which turn by themselves. With `open` a crane is at
// work, and its arms are not where they lie on the road.
export function truck(m: Model, paint: number, { near, open }: Detail) {
  const it = truckOf(paint), { make, look, plan } = it, { style, front, rear, radius, track } = make;
  drawCab(m, plan.cab, make, look, near);
  if (style === 'lorry') lorry(m, it, near);
  else if (style === 'freight') freight(m, it, near);
  else if (style === 'tow') recovery(m, it, near);
  else if (style === 'crane') crane(m, it, near, open);
  else {
    ambulance(m, it, near);
    lightBar(m, paint, near);
  }
  rearLamps(m, plan);
  if (!near) for (const x of [-rear, front]) for (const hand of [-1, 1]) wheel(m, x, hand * (track + 0.06), radius);
}
export const farTruck = (m: Model, paint: number) => truckSilhouette(m, truckOf(paint));
export const lampsOf = (m: Model, paint: number, kind: 'brake' | 'reverse' | readonly number[]) => truckLamps(m, planOf(paint)!, kind);
// Where the driver gets out.
export function doorOf(paint: number) {
  const { cab } = planOf(paint)!;
  return { x: cab.door[1], z: cab.half };
}
