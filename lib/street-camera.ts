import { drawLine, drawText, fillEllipse, fillPolygon, fillRect, FONT_TEXT, type Frame } from './pixel';
import { PALETTE as P } from './tv-art';
import { parkingBay, shopsAfterFuel } from './street-drives';
import type { Impact } from './street-physics';
import type { Actor } from './street-model';
import { orbit } from './street-render';
import { localPose } from './street-platform';
import { EAST, NORTH, SKEW, STOPS, roadPose, type Pose, type Bus } from './street-traffic';

// Cut on the signal clock. At each green choose from subjects that will
// stay on the same road (or crossing) for the entire shot. A shuffled order
// per set keeps every perspective in the rotation, even on a short watch.
const runs = [
  ['orbit', 'kerb', 'rooftop', 'market'],
  ['chase', 'rider', 'walk', 'driver', 'cycle', 'foot'],
  ['parking', 'circle', 'carparkCam', 'shellExit', 'crane'],
  ['handlebars', 'bridgeChase', 'bridgeRide', 'windscreen', 'pumpExit'],
  ['shell', 'reverse', 'junctionCam', 'flyover'],
] as const;
// These views don't depend on a specific light phase. A cut can run
// straight through a green or a minute boundary without losing its subject.
const views = [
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
type View = (typeof views)[number];
type Scheduled = (typeof runs)[number][number];
type Shot = Scheduled | 'pizza' | View | 'portrait' | 'pace' | 'lead';
function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
function choose(slot: number, minute: number, seed: number): Scheduled {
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

function aim(x: number, z: number, height: number, tx: number, tz: number, ty: number) {
  const angle = Math.atan2(x - tx, z - tz);
  return {
    x,
    z,
    height,
    angle,
    c: Math.cos(angle),
    s: Math.sin(angle),
    pitch: Math.atan2(height - ty, Math.hypot(tx - x, tz - z)),
  };
}
type Framing = {
  camera: ReturnType<typeof orbit>;
  hide?: Actor;
  overlay?: 'wheel' | 'bars' | 'cam1' | 'cam2';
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
function mounted(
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
const mounts = {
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
function track(eye: Location, subject: Actor, h: number, centre: Location): Framing {
  return { camera: aim(eye.x, eye.z, h, subject.x * 0.9 + centre.x * 0.1, subject.z * 0.9 + centre.z * 0.1, 0.4) };
}

// A seeded permutation for each stretch of uninterrupted street footage.
// Vary both the number of cuts and the spacing. The same clock position
// reconstructs the exact shot after a suspended tab wakes up.
function panorama(start: number, end: number, t: number, key: number) {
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

function scenic(shot: View, u: number, side: number) {
  const slide = side * (u - 0.5);
  const ease = u * u * (3 - 2 * u);
  const x = side > 0 ? 0 : EAST;
  const z = x * SKEW;
  switch (shot) {
    case 'median': {
      // Follow the flow of traffic in the open cut between the bridges.
      const along = -42 + 65 * slide;
      return aim(24.5 - 6 * side, along, 4.2 + 3.1 * Math.cos(Math.PI * u), 24.5 - 9 * side, along + side * 22, -4.8);
    }
    case 'parapet':
      return aim(24.5 + 19 * slide, NORTH + 8.6, 2.4 + 3.6 * ease, 24.5 - 11 * slide, NORTH + 28, -5);
    case 'vertical': {
      // Looking almost straight down keeps the moving zebra and cycle
      // crossings legible above the departure panel.
      const a = slide * 1.14;
      return aim(x + 5 * Math.sin(a), z + 5 * Math.cos(a), 30 + 9 * ease, x, z, 0);
    }
    case 'northBridge':
      return aim(24.5 + 37 * slide, NORTH + side * 6.4, 2.1 + 2.9 * ease, 24.5 + side * 32, NORTH, 0.8);
    case 'reveal':
      return aim(24.5 - 5 * slide, -24 - 18 * ease, 2.6 + 29 * ease, 12 + 16 * ease, 7, 0.4);
    case 'island':
      return side > 0
        ? aim(-7.75, 74 + 7 * u, 1.58, -3.6, 90, 1.3)
        : aim(EAST + 7.7, -23 + 7 * u, 1.68, EAST + 3.5, -8, 1.2);
    case 'rail': {
      const eye = roadPose(28 + 26 * slide, side * 9.7);
      const target = roadPose(28 + 26 * slide + side * 8, -side * 1.4);
      return aim(eye.x, eye.z, 1.63 + 1.6 * ease, target.x, target.z, 0.85);
    }
    case 'terrace':
      return aim(-18 + 9 * slide, 73.2, 2.4 + 1.6 * ease, -18 - 4 * slide, 81, 1.56);
    case 'shopfront':
      return aim(-3.3, -43 + 16 * slide, 5.9 - 3.8 * ease, -9, -43 + 13 * slide, 4.7 - 3.1 * ease);
    case 'skyline':
      return aim(4 + 32 * slide, -63, 24 + 7 * Math.sin(Math.PI * u), -23 - 16 * slide, -28, 1);
  }
}

// Track from in front of the subject or pull around from behind. Keep
// the eye above neighbouring traffic for the wide part of a moving arc.
function travelling(subject: Actor, shot: 'portrait' | 'pace' | 'lead', u: number, side: number) {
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

// All live cameras are locked off. The timed movement library below is
// used only by the diagnostic frame tool. The six coordinates are the
// eye and focus, in x, z, height order. Keep the action above the board.
const viewpoints: [number, number, number, number, number, number, Framing['overlay']?][] = [
  [-10, -23, 10.6, 3, 1, 0.1, 'cam2'], // market security camera
  [-7.52, -17, 0.74, 2, 2, 1.15], // kerb
  [-7.3, -36, 11.6, 4, -15, 0.3], // apartment balcony
  [-38, -57.7, 10, -16, -69, 0, 'cam1'],
  [24.5, 6, 2.4, 1, 0, 0.9], // bridge railing
  [5.9, -12, 1.36, -13, -21, 2.4], // across from the market
  [48, 29, 34, 49, 30, 0], // directly over the east crossing
  [25, -84, 5, 24, -45, -5], // down into the motorway
  [-8.2, -46, 1.68, -1.5, -31, 1.1], // shop doorway
  [42, 15, 4.7, 53, 33, 1.15],
  [24.5, -87, 2.6, 49, -93, 1.2], // north bridge
  [-18, 73.2, 2.8, -11, 80, 1.1], // pizzeria terrace
  [7.2, 34, 1.1, -2, 14, 1.25],
  [-12, -32, 23, 19, 9, 0], // rooftop
  [5, -70, 5.3, -17, -64, 0.4],
  [60.5, 23, 3.5, 72, 12, 1.3], // forecourt
  [35, -66, 15, 47, -91, 0],
  [-7, 56, 1.45, 0, 35, 1], // cycle track
];

export class StreetDirector {
  private last = -Infinity;
  private end = 0;
  private fixed?: Framing;
  private recent: number[] = [];

  frame(t: number, actors: Actor[], seed: number, impact?: Impact, trips: Bus[] = [], now = 0): Framing {
    const reset = t < this.last || t - this.last > 1;
    this.last = t;
    if (!reset && this.fixed && t < this.end) return this.fixed;
    if (reset) this.recent.length = 0;
    const salt = hash(seed + Math.floor(t * 10) * 157);
    this.end = t + 36 + salt % 26;
    let best = -Infinity, selected = 0;
    // A small random bias lets quieter corners get airtime. Activity
    // matters only at a cut, so sirens never drag the camera around.
    for (let i = 0; i < viewpoints.length; i++) {
      if (this.recent.includes(i)) continue;
      const [, , , x, z] = viewpoints[i];
      let score = hash(salt + i * 701) % 120;
      for (const a of actors) {
        if (!a.kind || a.kind === 'pole' || a.kind === 'parked') continue;
        const d = (a.x - x) ** 2 + (a.z - z) ** 2;
        if (d < 400) score += (1 - d / 400) * (a.service || a.disabled ? 65 : a.intent ? 11 : 3);
      }
      if (score > best) {
        best = score;
        selected = i;
      }
    }
    const [x, z, h, tx, tz, ty, overlay] = viewpoints[selected];
    let shot: Framing = { camera: aim(x, z, h, tx, tz, ty), overlay };
    const ramp = actors.find(a => a.key === 'ramp');
    const scene = actors.find(a => a.disabled || a.key?.startsWith('medic:'));
    const stop = !reset && platformCamera(trips, now, 'orbit');
    if (scene && !this.recent.includes(-1)) {
      selected = -1;
      const side = scene.x < 24 ? 1 : -1;
      shot = { camera: aim(scene.x + side * 7, scene.z - side * 13, 9, scene.x, scene.z - side * 3, 0.6) };
    } else if (ramp && !this.recent.includes(-2)) {
      selected = -2;
      const dir = ramp.angle > 0 ? 1 : -1;
      shot = { camera: aim(ramp.x + 18 * dir, ramp.z + 13 * dir, 5.3, ramp.x, ramp.z + 9 * dir, 1.35) };
    } else if (stop && !this.recent.includes(-3)) {
      selected = -3;
      shot = stop;
    } else if (impact && !this.recent.includes(-4)) {
      const incident = impactCamera(impact, t);
      if (incident) {
        selected = -4;
        shot = incident;
      }
    }
    this.recent.push(selected);
    if (this.recent.length > 5) this.recent.shift();
    this.fixed = shot;
    return shot;
  }
}

export function streetCamera(seconds: number, actors: Actor[], seed = 0): Framing & { shot: Shot } {
  // Stay for the merge. In particular a car leaving the lot is still
  // turning onto Lyngbyvej when the next minute begins.
  const current = Math.floor(seconds / 60);
  const leaving = (n: number) => choose(3, n, seed) === 'pumpExit';
  const backing =
    current > 0 && seconds - current * 60 < 4 && !leaving(current - 1) && choose(4, current - 1, seed) === 'reverse';
  // Give every mounted view its first turn before letting a longer
  // shopping trip take over the following street shot.
  const atShell =
    current > 0 &&
    !leaving(current - 1) &&
    choose(4, current - 1, seed) === 'shell' &&
    seconds - current * 60 < (current >= runs[1].length && shopsAfterFuel(current - 1, seed) ? 19 : 9.5);
  const minute = backing || atShell ? current - 1 : current;
  const t = seconds - minute * 60;
  const lastCut = leaving(minute) ? 53.5 : 48.5;
  const arrival = choose(2, minute, seed);
  const handover = leaving(minute) ? 34.5 : arrival === 'parking' ? 43.5 : arrival === 'circle' ? 38.5 : 34.5;
  const key = hash(seed + minute * 131 + 907);
  const pizza = minute % 3 === 1 && [60, 48, 36, 24, 32, 40].includes((minute * 60) % 64);
  // Resume at a cut after a previous visit, never for a fraction of a shot.
  const afterShell = minute > 0 && !leaving(minute - 1) && choose(4, minute - 1, seed) === 'shell';
  const firstCut = pizza || afterShell ? 9.5 : 8.5 + (key % 29) / 10;
  const secondCut = afterShell ? 19 : 18.5 + (hash(key + 5) % 16) / 10;
  const slot = t < firstCut ? 0 : t < secondCut ? 1 : t < handover ? 2 : t < lastCut ? 3 : 4;
  const elapsed = t - [0, firstCut, secondCut, 34.5, lastCut][slot];
  const finalView = choose(4, minute, seed);
  const openEnd = leaving(minute) || finalView === 'junctionCam' || finalView === 'flyover';
  const free = !leaving(minute) && arrival !== 'parking' && (arrival === 'crane' || hash(key + 6) % 3 === 0);
  const extend = openEnd && hash(key + 7) % 3 !== 0;
  if (free && t >= secondCut && t < (extend ? 60 : lastCut)) return panorama(secondCut, extend ? 60 : lastCut, t, key);
  if (!free && extend && slot === 4) return panorama(lastCut, 60, t, key);
  if (
    slot === 0 &&
    minute > 0 &&
    !pizza &&
    key % 3 === 0 &&
    !leaving(minute - 1) &&
    choose(4, minute - 1, seed) === 'reverse'
  )
    return panorama(0, firstCut, t, key + 100);
  // After following the pump exit, pick a wide shot instead of cutting
  // into a second manoeuvre halfway through it.
  const shot =
    slot === 0 && pizza
      ? 'pizza'
      : minute === 0 && slot === 0
        ? 'orbit'
        : slot === 4 && leaving(minute)
          ? hash(seed + minute) % 2
            ? 'junctionCam'
            : 'flyover'
          : choose(slot, minute, seed);
  const side = hash(seed + minute * 71 + slot) % 2 ? 1 : -1;
  const at = (id: string) => actors.find((a) => a.id === id);
  if (slot === 1 && hash(key + 3) % 3 === 0) {
    const variant = (['portrait', 'pace', 'lead'] as const)[hash(key + 4) % 3];
    const actor = at(
      variant === 'portrait' ? 'walker1:' + Number(side > 0) : variant === 'pace' ? 'bike' + side : 'driver' + side,
    );
    if (actor)
      return { shot: variant, camera: travelling(actor, variant, (t - firstCut) / (secondCut - firstCut), side) };
  }
  const frame = (): Framing => {
    switch (shot) {
      case 'pizza': {
        // The shop runs on a different clock from the traffic signals.
        // Choose a pickup at the start of the cut and keep it in frame.
        const phase = (minute * 60) % 64;
        const u = Math.max(0, Math.min(1, (t - 1.6) / 7.6));
        const blend = u * u * (3 - 2 * u);
        if (phase === 60)
          return {
            camera: aim(
              -20 + 1.6 * blend,
              73.6 - 2.1 * blend,
              2.4,
              -17 + 3.45 * blend,
              81 - 11.4 * blend,
              1.52 - 0.58 * blend,
            ),
          };
        if (phase === 48)
          return {
            camera: aim(
              -18.6 + 1.9 * blend,
              72.7 + 1.3 * blend,
              2.1,
              -16 + 6 * blend,
              81 - 4.4 * blend + 8 * blend ** 8,
              1.26,
            ),
          };
        if (phase === 36)
          return { camera: aim(-12.2 - 10.4 * blend, 74, 2.46, -16 - 6 * blend, 81 - 4.1 * blend, 1.15) };
        return {
          camera: aim(
            -13.1 - 3.1 * blend,
            71.9 + 2.6 * blend,
            2.46,
            -17.5 - 2.8 * blend,
            81 - 2 * blend,
            1.63 - 0.32 * blend,
          ),
        };
      }
      case 'orbit':
        return { camera: orbit(minute ? (hash(seed + minute) % 192) + t : t) };
      case 'crane':
        return { camera: orbit(71 + elapsed) };
      case 'flyover':
        return { camera: orbit(149 + elapsed) };
      case 'kerb':
        return { camera: aim(-7.52, -17, 1.43, 2, 2, 1.15) };
      case 'rooftop':
        return { camera: aim(-9, -32, 15.2, 21 + elapsed * 1.6, 14, 1) };
      case 'market':
        return { camera: aim(-3.2, -17.4 - elapsed * 0.29, 2.1, -13, -21, 1.87) };
      case 'junctionCam':
        return { camera: aim(-10, -23, 10.6, 3, 1, 0.1), overlay: 'cam2' };
      case 'carparkCam':
        return { camera: aim(-38, -57.7, 10, -16, -69, 0), overlay: 'cam1' };
      case 'parking':
      case 'reverse': {
        const subject = at('parking' + minute);
        if (!subject) break;
        if (shot === 'reverse')
          return track({ x: -23 - elapsed * 0.23, z: -77.1 }, subject, 9.5 + Math.max(0, 7 - elapsed) * 0.82, {
            x: -19,
            z: -69,
          });
        const u = Math.max(0, Math.min(1, (t - 26) / 10));
        const blend = u * u * (3 - 2 * u);
        const bay = parkingBay(minute & 1 ? 8 : 4);
        return {
          camera: aim(
            -23 + (bay + 5.1 + 23) * blend,
            -77.1 + 10.4 * blend,
            11 - 5.8 * blend,
            subject.x + blend * (minute & 1 ? 1.2 : -1),
            subject.z + blend * (1.4 + Math.max(0, t - 36) * 0.46),
            0.84,
          ),
        };
      }
      case 'circle':
      case 'pumpExit': {
        const subject = at('circle' + minute);
        const zoom = Math.max(0, Math.min(1, (t - 27) / 5));
        if (subject && shot === 'pumpExit') {
          const u = Math.max(0, Math.min(1, (t - 40) / 9)),
            f = u * u * (3 - 2 * u);
          return track(
            roadPose(74.5 - 2 * f, -20.6 + 16 * f),
            subject,
            2.85 + 5.25 * f,
            roadPose(74 - 11 * f, -22 + 12.2 * f),
          );
        }
        if (subject) return track(roadPose(78.4 - 3.9 * zoom, -18.3 - 2.3 * zoom), subject, 2.85, roadPose(74, -22));
        break;
      }
      case 'shell':
      case 'shellExit': {
        const n = shot === 'shell' ? minute : minute - 1;
        const subject = at('shell' + n);
        if (!subject) break;
        if (shot === 'shellExit') return track(roadPose(94, 15.4), subject, 3.55, roadPose(102, 20));
        const u = Math.max(0, Math.min(1, (Math.min(t, 145 - t) - 61) / 10));
        const shift = u * u * (3 - 2 * u);
        const move = Math.max(0, Math.min(1, (t - 54) / 5));
        const eye = roadPose(96.8 + 5.6 * shift ** 3, 13.4 + 5.25 * move + 11.5 * shift);
        const target = roadPose(108, 31);
        return {
          camera: aim(
            eye.x,
            eye.z,
            2.95,
            subject.x + (target.x - subject.x) * shift,
            subject.z + (target.z - subject.z) * shift,
            0.93,
          ),
        };
      }
      default: {
        const [kind, onboard, prefix] = mounts[shot];
        const subject = at(prefix + (kind === 'person' ? Number(side > 0) : side));
        if (subject) return mounted(subject, kind, onboard, elapsed, side);
      }
    }
    return { camera: orbit(seconds) };
  };
  return { shot, ...frame() };
}

// Draw foreground details in screen space, clear of the timetable. The
// camera is inside the subject, so its exterior mesh is omitted for this cut.
// How far the handlebars have swung, in pixels. Nothing else here moves.
export const barSway = (seconds: number) => Math.round(2 * Math.sin(seconds * 5));
export function cameraDetails(f: Frame, overlay: Framing['overlay'], seconds: number, night: boolean) {
  if (!overlay) return;
  if (overlay === 'cam1' || overlay === 'cam2') {
    fillRect(f, 14, 13, 64, 28, P.ink);
    fillRect(f, 19, 18, 24, 23, P.red);
    drawText(f, FONT_TEXT, overlay === 'cam1' ? 'CAM 01' : 'CAM 02', 27, 17, P.white);
    for (const x of [14, 625]) {
      fillRect(f, x, 247, x + 1, 258, P.white);
      fillRect(f, x === 14 ? 14 : 610, 257, x === 14 ? 30 : 626, 258, P.white);
    }
    return;
  }
  if (overlay === 'wheel') {
    for (const side of [-1, 1]) {
      const x = (u: number) => (side < 0 ? u : 640 - u);
      fillPolygon(
        f,
        [
          [x(0), 0],
          [x(48), 0],
          [x(0), 192],
        ],
        P.ink,
      );
      fillPolygon(
        f,
        [
          [x(44), 0],
          [x(54), 0],
          [x(0), 201],
        ],
        night ? P.night : P.slate,
      );
    }
    fillPolygon(
      f,
      [
        [0, 260],
        [90, 249],
        [222, 246],
        [450, 246],
        [550, 249],
        [640, 260],
        [640, 314],
        [0, 314],
      ],
      night ? P.navy : P.blue,
    );
    fillRect(f, 222, 246, 450, 248, night ? P.blue : P.sky);
    fillPolygon(
      f,
      [
        [0, 263],
        [144, 256],
        [512, 256],
        [640, 263],
        [640, 327],
        [0, 327],
      ],
      P.ink,
    );
    fillRect(f, 144, 256, 512, 258, P.slate);
    fillEllipse(f, 264, 282, 75, 29, P.night);
    for (const x of [235, 293]) {
      fillEllipse(f, x, 282, 26, 24, P.slate);
      fillEllipse(f, x, 282, 24, 22, P.ink);
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI) / 8;
        drawLine(f, x + 19 * Math.cos(a), 282 - 19 * Math.sin(a), x + 22 * Math.cos(a), 282 - 22 * Math.sin(a), P.ice);
      }
      drawLine(f, x, 281, x - 11, 265, P.red);
    }
    for (let i = 0; i <= 28; i++) {
      const angle = (Math.PI * i) / 28,
        x = 264 + 93 * Math.cos(angle),
        y = 314 - 90 * Math.sin(angle);
      fillEllipse(f, x, y, 9, 9, P.ink);
    }
    for (let i = -82; i <= 82; i++) {
      const y = 308 - 90 * Math.sqrt(1 - (i / 93) ** 2);
      fillRect(f, 264 + i, y, 265 + i, y + 2, night ? P.night : P.slate);
    }
    return;
  }
  const sway = barSway(seconds);
  const steel = night ? P.grey : P.silver;
  for (const side of [-1, 1]) {
    const x = (u: number) => 320 + side * u + sway;
    const y = 231 + side * sway;
    // Brake cables bow towards the stem, underneath the swept-back grips.
    for (let i = 0; i < 80; i++) {
      const a = y - 12 + Math.round((i * i) / 120);
      fillRect(f, x(100 - i), a, x(100 - i) + 2, a + 3, P.ink);
    }
    for (const [w, colour] of [
      [6, P.ink],
      [4, P.slate],
      [2, steel],
    ] as const) {
      for (let i = 0; i < 118; i++) {
        const a = y + Math.round(20 * Math.max(0, 1 - i / 76) ** 2) - (w === 2 ? 2 : 0);
        fillRect(f, x(i), a - w, x(i) + 2, a + w, colour);
      }
    }
    const part = (from: number, to: number, top: number, bottom: number, colour: typeof P.ink) =>
      fillRect(f, Math.min(x(from), x(to)), y + top, Math.max(x(from), x(to)), y + bottom, colour);
    part(79, 92, -9, 10, P.ink);
    part(90, 145, -8, 9, P.night);
    part(83, 126, -16, -13, P.ink);
    part(81, 87, -15, -5, P.grey);
    part(105, 138, -10, 17, P.ink);
    part(100, 135, -6, 9, P.ink);
    part(109, 135, -10, -6, P.slate);
    fillPolygon(
      f,
      [
        [x(105), y + 9],
        [x(138), y + 9],
        [x(195), 290],
        [x(144), 290],
      ],
      night ? P.night : P.forest,
    );
    part(105, 140, 9, 14, P.lime);
  }
  fillEllipse(f, 258 + sway, 231, 10, 10, P.ink);
  fillEllipse(f, 258 + sway, 230, 8, 7, steel);
  fillEllipse(f, 256 + sway, 227, 4, 2, P.white);
  fillRect(f, 307 + sway, 242, 333 + sway, 278, P.ink);
  fillRect(f, 311 + sway, 245, 329 + sway, 258, P.slate);
  fillEllipse(f, 320 + sway, 251, 4, 4, steel);
}
