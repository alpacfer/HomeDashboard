import { EAST, SKEW, type Pose } from './traffic';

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

// The crates off a lorry, across the road and along it. They lie in the lane beside the
// motorway and on the cycle track. The kerb lane stays open, since it is the only way past.
export const spill = { across: [0.9, -0.5, 0.4, -5.95], step: 1.6, from: (side: number) => (side > 0 ? 33 : 54) };
// Whether they could fall without landing on somebody, or right before their bumper.
type Moving = Pose & { kind: string; vx: number; vz: number };
function clear(road: readonly Moving[], side: number) {
  const from = spill.from(side), to = from + spill.across.length * spill.step;
  for (let i = 0; i < road.length; i++) {
    const o = road[i];
    if ((o.kind !== 'car' && o.kind !== 'bus' && o.kind !== 'bike') || Math.abs(o.x - originX(side)) > 8) continue;
    const at = (o.z - originZ(side)) * side, speed = Math.max(0, o.vz * side);
    if (at < to + 7 && at > from - 9 - 2.4 * speed) return false;
  }
  return true;
}

export class StreetEvents {
  cargo = 0;
  surge = false;
  outage = 0;
  cargoId = 0;
  private west = -Infinity;
  private east = -Infinity;
  private last = -Infinity;
  private tick = -1;
  // The last load that has come down.
  private fell = -1;

  update(seconds: number, seed: number, road: readonly Moving[] = []) {
    const tick = Math.floor(seconds * 5);
    if (seconds < this.last || seconds - this.last > 0.6) {
      this.west = this.east = -Infinity;
      this.tick = this.fell = -1;
    }
    this.last = seconds;
    if (this.tick === tick) return;
    this.tick = tick;
    // Not for long: people come and fetch it (./people/fetch.ts).
    this.cargo = windowAt(seconds, seed, 167, 20);
    this.cargoId = Math.floor(seconds / 167);
    if (this.cargo && this.fell !== this.cargoId) {
      if (clear(road, this.cargo)) this.fell = this.cargoId;
      else this.cargo = 0;
    }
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
