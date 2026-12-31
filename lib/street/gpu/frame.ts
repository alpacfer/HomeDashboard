// The numbers of one picture that every program on the graphics chip reads (`FRAME` in
// ./shaders/common), and what of the street is in it.
import type { Air, Climate } from '@/lib/street/weather';
import { AIR } from './shower';
import type { Eye } from './timeline';

export const FOCAL = 386, NEAR = 0.65, FAR = 2400;
// The sun stands where ../render/sky.ts has it, and the clouds are 2048 columns all round.
const SUN = 1.61, COLUMNS = 2048;
const { PI } = Math;
const mod = (n: number, by: number) => n - by * Math.floor(n / by);

// A map that lies on the ground round the camera: its middle, half of what it measures, and how
// high its top is.
export type Lay = { x: number; z: number; half: number; top: number };
// `high` is whether the sun is: by day, and not in the morning or the evening.
export type Weather = { air: Air; climate: Climate; high: boolean };

export class Frame {
  // The whole block, in the order of `FRAME`.
  readonly block = new Float32Array(72);
  readonly view = this.block.subarray(0, 16);
  // Six planes around what the camera takes in, as in ../render/sight.ts.
  private readonly planes = new Float64Array(20);
  // For each of them which corner of a box is farthest in: of its six numbers three.
  private readonly inner = new Uint8Array(20);
  // How far away there is nothing but haze.
  end = Infinity;

  aim([x, height, z, angle, pitch, tele]: Eye, width: number, height2: number, { air, climate, high }: Weather, sun: Lay, over: Lay, pools: Lay) {
    const { block: b, view: v } = this, c = Math.cos(angle), s = Math.sin(angle), cp = Math.cos(pitch), sp = Math.sin(pitch), focal = FOCAL * tele;
    const wide = focal / 320, tall = focal / 180, deep = (FAR + NEAR) / (FAR - NEAR), back = (2 * FAR * NEAR) / (FAR - NEAR);
    // Ahead of the camera, to its right and up, for a metre east, up and south.
    const ahead = [-cp * s, -sp, -cp * c], right = [c, 0, -s], rise = [-sp * s, cp, -sp * c];
    for (let k = 0; k < 3; k++) {
      v[k * 4] = right[k] * wide;
      v[k * 4 + 1] = rise[k] * tall;
      v[k * 4 + 2] = ahead[k] * deep;
      v[k * 4 + 3] = ahead[k];
    }
    v[12] = v[13] = v[15] = 0;
    v[14] = -back;
    const start = air.start + Math.max(0, height - 8) * air.cloud * 0.78, rate = air.hazeRate / 31, { seconds, wx, wz, snow } = climate;
    this.end = start + 1 / rate;
    b.set([x, height, z, focal], 16);
    b.set([width, height2, width / 640, mod(seconds, 3600)], 20);
    b.set([start, rate, air.sun, air.night ? 1 : 0], 24);
    b.set([...air.horizon.map((n) => n / 255), climate.rain], 28);
    b.set([...air.tint, climate.wet], 32);
    b.set([sun.x, sun.z, 1 / sun.half, sun.top], 36);
    b.set([over.x, over.z, 1 / over.half, over.top], 40);
    b.set([pools.x, pools.z, 1 / pools.half, climate.cover], 44);
    b.set([c, s, cp, sp], 48);
    const drift = air.night ? 0 : mod(seconds * (wx * 0.00034 + wz * 0.00017), 2 * PI), facing = Math.cos(angle - SUN);
    b.set([mod(angle + drift, 2 * PI) * (COLUMNS / (2 * PI)), focal * Math.tan(pitch), facing > 0 ? focal * Math.sin(angle - SUN) : -1000, high ? 98 : 47], 52);
    // What falls has fallen for days. Only how far it is into its block of air matters, and that is
    // worked out here, where there are digits enough for it.
    const flakes = snow > 0, speed = flakes ? 1.15 : 6.8, share = flakes ? 0.39 : 0.55, vx = wx * share, vz = wz * share;
    b.set([mod(speed * 0.78 * seconds, AIR), mod((speed / 570) * seconds, AIR), speed, mod(seconds * 1.6, 2 * PI)], 56);
    b.set([mod(vx * seconds, AIR), mod(vz * seconds, AIR), vx, vz], 60);
    b.set(air.top.map((n) => n / 255), 64);
    // Up the picture, how much of the colour behind the haze is that of the sky up high: so much a line.
    const line = 640 / (157 * width);
    b.set([line, (-focal * Math.tan(pitch)) / 157 - 0.5 * height2 * line], 68);
    const put = (at: number, half: number, way: number[], sign: number) => {
      const p = [0, 1, 2].map((k) => half * ahead[k] + sign * way[k]);
      this.planes.set([...p, -p[0] * x - p[1] * height - p[2] * z], at);
    };
    put(0, 320 / focal, right, 1);
    put(4, 320 / focal, right, -1);
    put(8, 180 / focal, rise, 1);
    put(12, 180 / focal, rise, -1);
    this.planes.set([...ahead, -ahead[0] * x - ahead[1] * height - ahead[2] * z - NEAR], 16);
    for (let i = 0; i < 20; i++) this.inner[i] = 2 * (i & 3) + (this.planes[i] > 0 ? 1 : 0);
  }

  // Whether any of a box may be in the picture. There are many of them in one row.
  sees(boxes: ArrayLike<number>, at = 0) {
    const { planes, inner } = this;
    for (let i = 0; i < 20; i += 4) if (planes[i] * boxes[at + inner[i]] + planes[i + 1] * boxes[at + inner[i + 1]] + planes[i + 2] * boxes[at + inner[i + 2]] + planes[i + 3] < 0) return false;
    return true;
  }

  // As how far away a box looks: a long lens brings it nearer.
  looks(boxes: ArrayLike<number>, at = 0) {
    const along = this.away(boxes, at), above = Math.max(0, this.block[17] - boxes[at + 3]);
    return (Math.sqrt(along * along + above * above) * FOCAL) / this.block[19];
  }

  // How far a box is from the camera, along the ground.
  away(boxes: ArrayLike<number>, at = 0) {
    const x = this.block[16], z = this.block[18], across = Math.max(boxes[at] - x, 0, x - boxes[at + 1]), along = Math.max(boxes[at + 4] - z, 0, z - boxes[at + 5]);
    return Math.sqrt(across * across + along * along);
  }
}

// Where a map of the ground has to lie for a camera: ahead of it, and on whole cells, so that
// nothing in it moves when it is laid anew. `ground` is how high the land is there, and `lean` how
// far it slides for every metre of that.
export function layFor([x, , z, angle]: Eye, ground: number, half: number, cells: number, lean: readonly [number, number], share = 0.5): Lay {
  const cell = (2 * half) / cells, ahead = half * share, on = (n: number) => Math.round(n / cell) * cell;
  return { x: on(x - Math.sin(angle) * ahead + lean[0] * ground), z: on(z - Math.cos(angle) * ahead + lean[1] * ground), half, top: Math.round(ground / 8) * 8 + 60 };
}
