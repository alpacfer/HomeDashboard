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

export const originX = (side: number) => side === 1 ? 0 : EAST;
export const originZ = (side: number) => originX(side) * SKEW;

export class StreetEvents {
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
