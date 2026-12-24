// The library of timed movements, which plays the same shot for the same second.
// The diagnostic frame tool and the tests use it; the page does not.

import { parkingBay, shopsAfterFuel } from '@/lib/street/drives';
import type { Actor } from '@/lib/street/model';
import { orbit } from '@/lib/street/render';
import { roadPose } from '@/lib/street/traffic';
import { runs, hash, choose, aim, type Shot, type Framing } from './framing';
import { mounted, mounts, track, panorama, travelling } from './moves';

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
