import { EAST, SKEW } from './traffic';

// Independent windows, no event queue or timers. An episode only supplies
// a condition. Which trips encounter it depends on actual traffic.
function windowAt(t: number, seed: number, period: number, duration: number) {
  const cycle = Math.floor(t / period);
  let hash = Math.imul(seed + period * 971 + cycle * 7919, 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 16), 0x846ca68b) >>> 0;
  const age = t - cycle * period - (hash % (period - duration));
  return age >= 0 && age < duration ? (hash & 65536 ? 1 : -1) : 0;
}

export const RUN = 6;
export const RISE = 1.85;
export const HALF_WIDTH = 1.56;
export const originX = (side: number) => side === 1 ? 0 : EAST;
export const originZ = (side: number) => originX(side) * SKEW;

export class StreetEvents {
  ramp = 0;
  cargo = 0;
  surge = false;
  outage = 0;
  cargoId = 0;
  private west = -Infinity;
  private east = -Infinity;
  private last = -Infinity;
  private tick = -1;

  update(seconds: number, seed: number) {
    const tick = Math.floor(seconds * 5);
    if (seconds < this.last || seconds - this.last > 0.6) {
      this.west = this.east = -Infinity;
      this.tick = -1;
    }
    this.last = seconds;
    if (this.tick === tick) return;
    this.tick = tick;
    this.ramp = windowAt(seconds, seed, 197, 77);
    // Not for long: people come and fetch it (./people/fetch.ts).
    this.cargo = windowAt(seconds, seed, 167, 20);
    this.cargoId = Math.floor(seconds / 167);
    this.surge = !!windowAt(seconds, seed, 139, 23);
    this.outage = windowAt(seconds, seed, 251, 51);
  }

  tripBreaker(side: number, time: number) {
    if (side > 0) this.west = time + 48;
    else this.east = time + 48;
  }

  dark(side: number) {
    return side === this.outage || this.last < (side > 0 ? this.west : this.east);
  }
}

export type Flight = { airborne: boolean; lift: number; vertical: number; incline: number };

// Height above local road, integrated at the collision solver's cadence.
// Carry the slope velocity off the lip and damp each landing.
export function fly(f: Flight, x: number, z: number, vz: number, side: number, dt: number) {
  const along = side * (z - originZ(side)) - 18;
  const onRamp = side && along >= 0 && along <= RUN && Math.abs(x - originX(side)) < HALF_WIDTH;
  const floor = onRamp ? RISE * along / RUN : 0;
  f.vertical -= 9.81 * dt;
  f.lift += f.vertical * dt;
  f.airborne = f.lift > floor;
  if (!f.airborne) {
    f.lift = floor;
    f.vertical = onRamp ? side * vz * RISE / RUN : f.vertical < -3 ? -f.vertical * 0.13 : 0;
  }
  const pitch = onRamp ? RISE / RUN : Math.max(-0.2, Math.min(0.26, f.vertical / Math.max(5, Math.abs(vz))));
  f.incline += (pitch - f.incline) * Math.min(1, dt * 13);
  if (!f.lift && Math.abs(f.incline) < 0.002) f.incline = 0;
}
