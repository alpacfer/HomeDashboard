// The ways into the two crossings of the town, one for each arm, and which of them have a
// green light now. They are to the roads out there what ./junctions is to the square.
import { arms, centres, onArm, STOP, ZEBRA, ZEBRA_WIDTH, type Arm, type CrossingName, type RoadName } from '@/lib/street/town';
import { townSignal } from '@/lib/street/traffic/lights';
import { SIGNAL_OFFSET } from '@/lib/street/traffic';
import type { Approach } from './junctions';

// `out` is how far from where the crossing ends the front bumper stops, and where the back
// one is clear of the zebra on the way out.
export const LINE = STOP + 0.5, PAST = ZEBRA + ZEBRA_WIDTH / 2 + 0.4;
export type TownApproach = Approach & { arm: Arm; crossing: CrossingName };

const names: readonly CrossingName[] = ['station', 'lidl'];
// Nobody there has ever seen the power go, which only happens on the square: `north` is
// what says so to those who drive (./cars/pilot).
const approach = (crossing: CrossingName, arm: Arm): TownApproach => {
  const { x, z } = centres[crossing], away = onArm(arm, 0, 0), c = Math.cos(arm.heading), s = Math.sin(arm.heading);
  const reach = Math.hypot(away.x - x, away.z - z);
  return { arm, crossing, x, z, c: -c, s: -s, outC: c, outS: s, stop: -reach - LINE, far: reach + PAST, deck: false, north: true, east: false, open: true };
};
export const townApproaches = names.flatMap((name) => arms[name].map((arm) => approach(name, arm)));
export const approachOf = (crossing: CrossingName, road: RoadName) => townApproaches.find((a) => a.crossing === crossing && a.arm.road.name === road)!;

// How long it takes to get over the mouth of a road, in seconds: whoever does that without a
// light of their own looks at the one of those who stand there.
const SOON = 8;
// Look at the lights.
export function watchTown(time: number) {
  const t = time + SIGNAL_OFFSET;
  for (let i = 0; i < townApproaches.length; i++) {
    const a = townApproaches[i];
    a.open = townSignal(a.crossing, a.arm.road.name, t) === 'green';
    a.soon = a.open || townSignal(a.crossing, a.arm.road.name, t + SOON) === 'green';
  }
}
