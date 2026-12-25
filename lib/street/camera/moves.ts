// The moving views: mounted on a road user, following one, or drifting across a
// scene. Only the timed library (./timed) uses them.

import type { Actor } from '@/lib/street/model';
import { CUT, EAST, NORTH, SKEW, roadPose, type Pose } from '@/lib/street/traffic';
import { views, hash, aim, type View, type Framing } from './framing';

export function mounted(
  subject: Actor,
  vehicle: 'bike' | 'car' | 'person',
  onboard: boolean,
  elapsed: number,
  side: number,
): Framing {
  const car = vehicle === 'car',
    bike = vehicle === 'bike';
  const c = Math.cos(subject.angle),
    s = Math.sin(subject.angle);
  const phase = elapsed * (bike ? 5 : 10);
  const distance = onboard ? (car ? -0.25 : -0.1) : car ? 8.3 : bike ? 5.75 : 4.9;
  const drift = onboard
    ? car
      ? -0.32
      : 0.018 * Math.cos(phase)
    : side * (car ? 1.05 : bike ? 0.48 : 0.35) * Math.sin(elapsed * 0.22);
  const height = subject.y + (onboard ? (car ? 1.24 : 1.64 + 0.012 * Math.sin(phase)) : car ? 3.3 : bike ? 2.45 : 2.16);
  // A small look ahead on bends, with a much smaller sway than the
  // animated shoulders. The horizon stays clear of the departure panel.
  const forward = onboard ? 12 : car ? 1.1 : 0.5;
  const target = onboard ? (car ? 0.17 : 0.32) : car ? 0.27 : 0.63;
  return {
    camera: aim(
      subject.x - distance * c - drift * s,
      subject.z - distance * s + drift * c,
      height,
      subject.x + c * forward,
      subject.z + s * forward,
      subject.y + target,
    ),
    hide: onboard ? subject : undefined,
    overlay: onboard ? (car ? 'wheel' : bike ? 'bars' : undefined) : undefined,
  };
}
// The last field selects an actor id assigned to the moving mesh in traffic().
export const mounts = {
  walk: ['person', false, 'walker1:'],
  foot: ['person', true, 'walker1:'],
  cycle: ['bike', false, 'bike'],
  rider: ['bike', true, 'bike'],
  bridgeRide: ['bike', false, 'bridgeBike'],
  handlebars: ['bike', true, 'bridgeBike'],
  chase: ['car', false, 'car'],
  driver: ['car', true, 'driver'],
  bridgeChase: ['car', false, 'bridge'],
  windscreen: ['car', true, 'windscreen'],
} as const;

type Location = Pick<Pose, 'x' | 'z'>;
export function track(eye: Location, subject: Location, h: number, centre: Location): Framing {
  return { camera: aim(eye.x, eye.z, h, subject.x * 0.9 + centre.x * 0.1, subject.z * 0.9 + centre.z * 0.1, 0.4) };
}

// A seeded permutation for each stretch of uninterrupted street footage.
// Vary both the number of cuts and the spacing. The same clock position
// reconstructs the exact shot after a suspended tab wakes up.
export function panorama(start: number, end: number, t: number, key: number) {
  const count = end - start < 17 ? 1 : Math.round((end - start) / (8 + (hash(key + 1) % 5)));
  const cut = (i: number) =>
    start + ((end - start) * i) / count + (i === 0 || i === count ? 0 : ((hash(key + 11 + i) % 25) - 12) / 10);
  let i = 0;
  while (i < count - 1 && t >= cut(i + 1)) i++;
  // Alternate wide or elevated shots with a closer street view. Each
  // stride is coprime to ten, so the same setup cannot recur in a run.
  const index = (hash(key) + [1, 3, 7, 9][hash(key + 2) % 4] * i) % views.length;
  const u = (t - cut(i)) / (cut(i + 1) - cut(i));
  const side = hash(key + 31 + i) % 2 ? 1 : -1;
  return { shot: views[index], camera: scenic(views[index], u, side) };
}

export function scenic(shot: View, u: number, side: number) {
  const slide = side * (u - 0.5);
  const ease = u * u * (3 - 2 * u);
  const x = side > 0 ? 0 : EAST;
  const z = x * SKEW;
  switch (shot) {
    case 'median': {
      // Follow the flow of traffic in the open cut between the bridges.
      const along = -42 + 65 * slide;
      return aim(CUT.middle - 6 * side, along, 4.2 + 3.1 * Math.cos(Math.PI * u), CUT.middle - 9 * side, along + side * 22, -5.3);
    }
    case 'parapet':
      return aim(CUT.middle + 14 * slide, NORTH + 8.6, 2.4 + 3.6 * ease, CUT.middle - 9 * slide, NORTH + 28, -5.5);
    case 'vertical': {
      // Looking almost straight down keeps the moving zebra and cycle
      // crossings legible above the departure panel.
      const a = slide * 1.14;
      return aim(x + 5 * Math.sin(a), z + 5 * Math.cos(a), 30 + 9 * ease, x, z, 0);
    }
    case 'northBridge':
      return aim(CUT.middle + 29 * slide, NORTH + side * 6.4, 2.1 + 2.9 * ease, CUT.middle + side * 30, NORTH, 0.8);
    case 'reveal':
      return aim(CUT.middle - 5 * slide, -24 - 18 * ease, 2.6 + 29 * ease, 9 + 13 * ease, 7, 0.4);
    case 'island':
      return side > 0
        ? aim(-7.1, 54 + 5 * u, 1.58, -3.6, 70, 1.3)
        : aim(EAST + 7.1, 4 - 5 * u, 1.68, EAST + 3.5, -12, 1.2);
    case 'rail': {
      const eye = roadPose(22 + 24 * slide, side * 9.7);
      const target = roadPose(22 + 24 * slide + side * 8, -side * 1.4);
      return aim(eye.x, eye.z, 1.63 + 1.6 * ease, target.x, target.z, 0.85);
    }
    case 'terrace':
      return aim(-3.1, 89.6 + 7 * slide, 2.4 + 1.6 * ease, -11.6, 94.6 - 3 * slide, 1.7);
    case 'shopfront':
      return aim(-3.3, -43 + 16 * slide, 5.9 - 3.8 * ease, -9, -43 + 13 * slide, 4.7 - 3.1 * ease);
    case 'skyline':
      return aim(4 + 32 * slide, -63, 24 + 7 * Math.sin(Math.PI * u), -23 - 16 * slide, -28, 1);
  }
}

// Track from in front of the subject or pull around from behind. Keep
// the eye above neighbouring traffic for the wide part of a moving arc.
export function travelling(subject: Actor, shot: 'portrait' | 'pace' | 'lead', u: number, side: number) {
  const ease = u * u * (3 - 2 * u);
  const portrait = shot === 'portrait',
    car = shot === 'lead';
  // Sweep towards the carriageway, away from lights and shop walls.
  const angle =
    subject.angle + (portrait ? side * (0.34 - 0.56 * ease) : car ? -0.26 - 0.79 * ease : -2.86 + 1.42 * ease);
  const distance = portrait ? 4.7 - 1.35 * ease : car ? 9.8 - 2.2 * ease : 5.7 - 1.35 * ease;
  return aim(
    subject.x + distance * Math.cos(angle),
    subject.z + distance * Math.sin(angle),
    portrait ? 2.16 - 0.45 * ease : car ? 3.4 + 3.1 * ease : 2.8 - 1.18 * ease,
    subject.x,
    subject.z,
    portrait ? 1.06 : car ? 0.7 : 1.04,
  );
}
