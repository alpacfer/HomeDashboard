// The live camera: fixed viewpoints, cut where something is happening. To add a
// view, add a line to `viewpoints`.

import type { Impact } from '@/lib/street/physics';
import type { Actor } from '@/lib/street/model';
import type { Bus } from '@/lib/street/traffic';
import { hash, aim, impactCamera, platformCamera, type Framing } from './framing';

// All live cameras are locked off. The timed movement library below is
// used only by the diagnostic frame tool. The six coordinates are the
// eye and focus, in x, z, height order. Keep the action above the board.
export const viewpoints: [number, number, number, number, number, number, Framing['overlay']?][] = [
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
