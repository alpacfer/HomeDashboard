// Giving way to people on foot where no light tells anybody to: at the zebras of
// Ellegårdsvej, and at those that somebody drives over who turns off with a green light
// while people beside them have one too.
import { TRACK } from '@/lib/street/town';
import type { ObjectState } from '../body';
import type { Driver } from './driver';
import type { Crowd } from './sight';
import type { Zebra } from './ways';

// How far beside the stripes people still walk, how far from the kerb somebody who wants
// to cross stands, and how hard a driver brakes for one of those, in metres a second and
// second: past that it is for the other to wait.
const BESIDE = 2.4, KERB = TRACK + 1.1, KINDLY = 2.6, HARD = 6;
// Clear of the car, for somebody who has been in front of it.
const PAST = 1.5;

// Whether somebody on foot has the right of way over this driver here.
function goesFirst(b: ObjectState, { x, z, c, s, half, aside, asked }: Zebra, own: number) {
  const dx = b.x - x, dz = b.z - z, over = dx * c + dz * s;
  if (Math.abs(dz * c - dx * s) > BESIDE || Math.abs(over) > half + KERB) return false;
  const pace = b.vx * c + b.vz * s, away = over - aside;
  if (Math.abs(over) > half) {
    // On the pavement still. With a light they come when they come, and elsewhere whoever
    // looks over the road wants to be let across.
    if (pace * over < -0.4 * Math.abs(over)) return true;
    return asked && (b.c * c + b.s * s) * over < -0.6 * Math.abs(over);
  }
  // On the road: until they are past the car, or as long as they stand before it.
  if (Math.abs(pace) < 0.25) return Math.abs(away) < own + 2.2;
  return away * pace < 0 || Math.abs(away) < own + PAST;
}

// The first zebra ahead at which somebody has to be let across: who that is, and in `line`
// how far it is to where one waits for them.
export const line = { gap: Infinity };
export function givesWay(d: Driver, { count, who, x, z }: Crowd, front: number): ObjectState | undefined {
  const { zebras } = d.way, speed = Math.abs(d.speed), own = d.make.width / 2;
  for (let k = 0; k < zebras.length; k++) {
    const zebra = zebras[k], gap = zebra.line - front;
    // Whoever is on it already drives on: what is right before the bumper they see anyway.
    if (gap < -1.3) continue;
    if (gap > 12 + (speed * speed) / 2.4) return undefined;
    const need = (speed * speed) / (2 * Math.max(0.2, gap));
    if (need > HARD) continue;
    for (let i = 0; i < count; i++) {
      const b = who[i];
      if (b.kind !== 'walker' || Math.abs(x[i] - zebra.x) > 12 || Math.abs(z[i] - zebra.z) > 12) continue;
      if (!goesFirst(b, zebra, own)) continue;
      const waits = !b.vx && !b.vz;
      if (waits && need > KINDLY + 1.5 * d.nerve) continue;
      line.gap = Math.max(0, gap);
      return b;
    }
  }
}
