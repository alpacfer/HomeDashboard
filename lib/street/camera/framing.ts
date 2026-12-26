// What a shot is: which there are, how one is chosen, and the two that follow
// an event, an impact and a bus at its stop.

import type { Impact } from '@/lib/street/physics';
import type { Actor } from '@/lib/street/model';
import type { Camera } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { localPose } from '@/lib/street/platform';
import { STOPS, type Bus } from '@/lib/street/traffic';

// Cut on the signal clock. At each green choose from subjects that will
// stay on the same road (or crossing) for the entire shot. A shuffled order
// per set keeps every perspective in the rotation, even on a short watch.
export const runs = [
  ['orbit', 'kerb', 'rooftop', 'market'],
  ['chase', 'rider', 'walk', 'driver', 'cycle', 'foot'],
  ['parking', 'circle', 'carparkCam', 'shellExit', 'crane'],
  ['handlebars', 'bridgeChase', 'bridgeRide', 'windscreen', 'pumpExit'],
  ['shell', 'reverse', 'junctionCam', 'flyover'],
] as const;
// These views don't depend on a specific light phase. A cut can run
// straight through a green or a minute boundary without losing its subject.
export const views = [
  'median',
  'terrace',
  'vertical',
  'northBridge',
  'reveal',
  'island',
  'parapet',
  'shopfront',
  'skyline',
  'rail',
] as const;
export type View = (typeof views)[number];
type Scheduled = (typeof runs)[number][number];
export type Shot = Scheduled | 'pizza' | View | 'portrait' | 'pace' | 'lead';
export function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
export function choose(slot: number, minute: number, seed: number): Scheduled {
  const set = runs[slot];
  const position = minute % set.length;
  const order: Scheduled[] = [...set];
  const salt = hash(seed + slot * 137 + Math.floor(minute / set.length) * 967);
  for (let i = order.length - 1; i > 0; i--) {
    const j = hash(salt + i) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order[position];
}

// Both heights are above the ground: at the eye, and at what it looks at.
export function aim(x: number, z: number, height: number, tx: number, tz: number, ty: number) {
  const eye = height + land(x, z);
  const angle = Math.atan2(x - tx, z - tz);
  return {
    x,
    z,
    height: eye,
    angle,
    c: Math.cos(angle),
    s: Math.sin(angle),
    pitch: Math.atan2(eye - ty - land(tx, tz), Math.hypot(tx - x, tz - z)),
  };
}
export type Framing = {
  camera: Camera;
  hide?: Actor;
  // Whom the shot is with, by name. Only they are heard: see lib/street/talk.ts.
  about?: string;
  // Whether the camera has come to them and will stay: nobody says anything before that.
  ready?: boolean;
  // Who is only there for this picture, and nobody the street knows of.
  cast?: Actor[];
  overlay?: 'wheel' | 'bars' | 'seatLeft' | 'seatRight' | 'boot';
};
// Hold a single view of a substantial impact and the following traffic.
export function impactCamera(event: Impact | undefined, seconds: number): Framing | undefined {
  if (!event || event.speed < 2.1 || seconds - event.time > 3.6 || Math.abs(event.x) > 135 || Math.abs(event.z) > 145)
    return;
  const { x, z, angle } = event;
  return { camera: aim(x - 8 * Math.sin(angle), z + 8 * Math.cos(angle), 7.2, x, z, 0.7) };
}
// Keep the passenger side in view through boarding and pull-away.
// Avoid interrupting a close follow shot partway through a manoeuvre.
export function platformCamera(trips: Bus[], now: number, shot: Shot): Framing | undefined {
  if (
    !['orbit', 'island', 'junctionCam', 'flyover', 'skyline', 'reveal', 'vertical', 'rooftop', 'crane'].includes(shot)
  )
    return;
  for (const trip of trips) {
    const until = ((trip.departure ?? trip.due) - now) / 1000;
    if (until > 11.8 || until < -1.6) continue;
    const stop = STOPS[trip.direction];
    const eye = localPose(stop, 10.8 - until * 0.21, trip.direction === 'west' ? 4.68 : 5.7);
    const target = localPose(stop, 1.9, 1.6);
    return { camera: aim(eye.x, eye.z, 3.35, target.x, target.z, 0.58) };
  }
}
