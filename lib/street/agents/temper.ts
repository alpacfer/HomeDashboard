// What the journeys have in common: the luck of a trip, how it sets off and
// keeps its distance, and the four tempers of a driver.
import type { Ride } from '@/lib/street/chassis';
import type { Pose } from '@/lib/street/traffic';

// A trip owns its random choices from entry to exit. Sampling by trip and
// distance makes skipping hidden frames and replaying a camera cut cheap.
export function random(key: number) {
  let n = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function smooth(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}
export function roll(t: number, ramp: number) {
  return t < 0 ? 0 : t < ramp ? (t * t) / (2 * ramp) : t - ramp / 2;
}
// Blend into the leader's pace before running out of following distance.
export function follow(free: number, leader: number, gap: number, buffer: number) {
  const limit = leader - gap;
  const blend = Math.max(0, buffer - Math.abs(free - limit));
  return Math.min(free, limit) - (blend * blend) / (4 * buffer);
}

// One temperament per trip. Gaps are centre to centre for a 4.13 m car.
// Motorway gap acceptance includes the speed difference during the merge.
const styles = [
  { name: 'cautious', gap: 7.4, ramp: 3.85, buffer: 7, drift: 0.11, merge: 78, clearance: 18 },
  { name: 'steady', gap: 6.1, ramp: 3.1, buffer: 5, drift: 0.16, merge: 62, clearance: 13 },
  { name: 'impatient', gap: 5.25, ramp: 2.4, buffer: 3, drift: 0.22, merge: 47, clearance: 10 },
  { name: 'reckless', gap: 4.65, ramp: 1.75, buffer: 1.4, drift: 0.31, merge: 33, clearance: 7 },
] as const;
export function temperament(pace: number) {
  return styles[pace < 0.23 ? 0 : pace < 0.71 ? 1 : pace < 0.89 ? 2 : 3];
}

export type Traveller = Pose & {
  key?: string;
  ride?: Ride;
  braking?: boolean;
  style?: (typeof styles)[number]['name'];
  id?: string;
  paint: number;
  step?: number;
  child?: boolean;
  turning?: boolean;
  passLane?: number;
};
