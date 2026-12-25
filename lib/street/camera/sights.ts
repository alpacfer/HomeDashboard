// Moves at places in the town that are worth a look of their own, whoever is there: most of
// them round the station and the Lidl. What is there to walk among is in
// lib/street/town/grounds.ts and beside it.
import { land } from '@/lib/street/land';
import { inFront } from '@/lib/street/town/forecourt';
import { course } from './rigs/glide';
import { atVangede } from './shown';
import { part, type Offer, type Rig } from './stage';

// x, z and height above the ground, from where and at what.
type Point = readonly [number, number, number];
type Sight = { name: string; eyes: readonly Point[]; aims: readonly Point[]; seconds: number };
// In front of the station, by how far along the house and how far in front of it.
const court = (u: number, v: number, high: number): Point => { const { x, z } = inFront(u, v); return [x, z, high]; };
const sights: readonly Sight[] = [
  // High over the car park as on a plan, and down along a row to the doors.
  { name: 'plan', eyes: [[-821, -612, 40], [-820, -618, 27], [-816, -616, 10], [-815, -622, 3]], aims: [[-821, -616, 0], [-821, -624, 0], [-826, -636, 0.5], [-834, -640, 2]], seconds: 22 },
  // Out from under the sign over the bays, with whoever looks for a place.
  { name: 'bays', eyes: [[-812, -646, 3], [-814, -628, 7], [-812, -604, 11]], aims: [[-818, -620, 0.6], [-824, -612, 0], [-830, -632, 1]], seconds: 17 },
  // Along the crossing at the station, over the wires.
  { name: 'wires', eyes: [[-690, -688, 12], [-716, -684, 9], [-742, -676, 11]], aims: [[-712, -708, 0], [-734, -694, 0], [-794, -656, 0]], seconds: 18 },
  // Round the crossing by the Lidl.
  { name: 'corner', eyes: [[-764, -668, 14], [-774, -644, 12], [-803, -630, 9]], aims: [[-796, -656, 0], [-798, -658, 0], [-796, -662, 0]], seconds: 18 },
  // Past the bicycles in front of the station, from one end of the forecourt to the other.
  { name: 'forecourt', eyes: [court(49, -5.6, 1.9), court(35, -5.9, 1.7), court(21, -5.9, 1.7), court(3, -5.6, 2.6)], aims: [court(20, -2, 1.4), court(16, -1, 1.4), court(6, -1.6, 1.3), court(-14, -2, 1.2)], seconds: 19 },
  // From a bench under the trees at the corner, over the hedge and the cars to the station.
  { name: 'bench', eyes: [[-778, -588.4, 3], [-771, -589.4, 4.6], [-762, -596, 9], [-752, -603, 14]], aims: [[-766, -593, 1.4], [-758, -612, 1], [-752, -632, 1], [-748, -652, 1]], seconds: 18 },
  // Along the slope of the cutting, beside the roof of the platform: the trains, and who waits.
  { name: 'cutting', eyes: [[-672.4, -564, 7.5], [-685.4, -589, 6.5], [-697, -611, 8], [-706, -627, 12]], aims: [[-712, -612, -3], [-722, -632, -3], [-732, -648, -1], [-742, -662, 1]], seconds: 20 },
  // Along the tables of the pizzeria, and up until the tower with the sign is there.
  { name: 'terrace', eyes: [[-812.6, -652.4, 2.2], [-819.6, -658.6, 1.9], [-824.2, -668.4, 2.2], [-824.6, -676, 6]], aims: [[-832, -660, 1.4], [-833.4, -665, 1.3], [-832, -671, 1.3], [-834, -646, 3]], seconds: 18 },
  // Behind the slim trees along Vangedevej, with the cars on the other side of the hedge.
  { name: 'hornbeams', eyes: [[-800.6, -589, 2.6], [-801.2, -604, 2.4], [-801.8, -620, 2.8], [-801.4, -636, 5.4]], aims: [[-812, -607, 1.4], [-815, -620, 1.2], [-822, -633, 1.6], [-834, -641, 2.6]], seconds: 20 },
  // Up from the lorry in the car park of the station, round to its front.
  { name: 'house', eyes: [[-768, -612, 5], [-778, -630, 9], [-784, -652, 13], [-776, -676, 14]], aims: [[-752, -642, 2], [-752, -650, 2], [-750, -658, 1.5], [-744, -664, 1]], seconds: 21 },
  // The way behind the shop, between the lawn and the wall, and over the roof.
  { name: 'lawn', eyes: [[-881, -605, 2.6], [-876.4, -618, 3.2], [-871, -634, 5.4], [-870, -650, 13]], aims: [[-874, -622, 1.4], [-867, -638, 1.4], [-858, -662, 1.4], [-826, -670, 1]], seconds: 25 },
  // A zebra with a refuge in it, from over the gardens to its end.
  { name: 'refuge', eyes: [[-318, -98, 15], [-330, -112, 8], [-322, -118, 3]], aims: [[-300, -108, 0], [-292, -106, 0], [-292, -106, 0.8]], seconds: 16 },
];
export const sightNames = sights.map(({ name }) => name);
export function sight(name: string, salt: number): Rig {
  const { eyes, aims, seconds } = sights.find((one) => one.name === name)!, turned = part(salt, 9) < 0.35;
  const real = (points: readonly Point[]) => points.map(([x, z, high]) => ({ x, z, y: land(x, z) + high }));
  const [a, b] = [real(eyes), real(aims)];
  return course({ name, eyes: turned ? a.reverse() : a, aims: turned ? b.reverse() : b, seconds: seconds + 3 * part(salt, 10) });
}
// How much there is to see. At the end of the way there is as much in the place itself as in
// somebody who only goes by.
const HEAT = 16, THERE = 33;
export const sightOffers: readonly Offer[] = sights.map(({ name, eyes: [, [x, z]] }) => ({
  rig: 'sight', family: 'flight', about: 'sight:' + name, heat: atVangede(x, z) ? THERE : HEAT, where: { x, z }, make: (salt) => sight(name, salt),
}));
