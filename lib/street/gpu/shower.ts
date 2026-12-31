// What falls out of the sky, in columns. The drops fill a block of air that goes along with the camera and
// repeats, and seven of eight are beside or behind it. The wind carries all of them alike, so a column of
// them stays together however long it has rained, and only those that the camera looks at are drawn.
import type { Frame } from './frame';

// The block is so many metres to a side, its middle so far ahead of the camera, and it has so many columns
// to a side. Deeper in the picture than `END` nothing is seen of a drop: see ./shaders/falling.
export const AIR = 36, AHEAD = 9, END = 23;
const COLUMNS = 9, WIDE = AIR / COLUMNS;
// A flake sways, and a drop is as long as it falls while the picture is taken.
const SWAY = 0.45;
const mod = (n: number, by: number) => n - by * Math.floor(n / by);

export class Shower {
  // Which drop comes when in the list, and with which of them each column begins.
  readonly order: Uint16Array;
  private readonly starts = new Uint16Array(COLUMNS * COLUMNS + 1);
  private readonly numbers: Uint16Array;
  private readonly box = new Float64Array(6);

  // `number` says which drops a light shower has: the lowest.
  constructor({ count, x, z, number }: { count: number; x: ArrayLike<number>; z: ArrayLike<number>; number: ArrayLike<number> }) {
    const column = (i: number) => Math.min(COLUMNS - 1, Math.floor(mod(z[i], AIR) / WIDE)) * COLUMNS + Math.min(COLUMNS - 1, Math.floor(mod(x[i], AIR) / WIDE));
    this.order = Uint16Array.from({ length: count }, (_, i) => i).sort((a, b) => column(a) - column(b) || number[a] - number[b]);
    this.numbers = Uint16Array.from(this.order, (i) => number[i]);
    for (const i of this.order) this.starts[column(i) + 1]++;
    for (let c = 0; c < COLUMNS * COLUMNS; c++) this.starts[c + 1] += this.starts[c];
  }

  // The drops with a number below `most` that may be in the picture: from which on, and how many.
  look(frame: Frame, most: number, put: (from: number, many: number) => void) {
    const { block: b } = frame, { box, starts, numbers } = this, x = b[16] - AHEAD * b[49] * b[50] - AIR / 2, y = b[17] - AHEAD * b[51], z = b[18] - AHEAD * b[48] * b[50] - AIR / 2;
    // How deep the nearest of a box is, as the chip counts it for a drop.
    const ahead = [-b[50] * b[49], -b[51], -b[50] * b[48]], nearest = () => ahead.reduce((sum, way, k) => sum + way * (box[2 * k + (way > 0 ? 0 : 1)] - b[16 + k]), 0);
    // As low and as high as the picture reaches before that.
    const tall = (END * 180) / b[19], up = Math.max(0, -b[51] * END + tall * b[50]), down = Math.min(0, -b[51] * END - tall * b[50]);
    box[2] = Math.max(b[17] + down, y - AIR / 2) - SWAY;
    box[3] = Math.min(b[17] + up, y + AIR / 2) + SWAY;
    for (let j = 0; j < COLUMNS; j++) for (let i = 0; i < COLUMNS; i++) {
      // Where it begins in the block, which has the rest of it on the other side if it goes out there.
      const u = mod(i * WIDE + b[60] - x, AIR), v = mod(j * WIDE + b[61] - z, AIR), c = j * COLUMNS + i;
      let seen = false;
      for (let q = v < SWAY ? v + AIR : v; q > -WIDE - SWAY && !seen; q -= AIR) for (let p = u < SWAY ? u + AIR : u; p > -WIDE - SWAY && !seen; p -= AIR) {
        box[0] = x + p - SWAY;
        box[1] = x + p + WIDE + SWAY;
        box[4] = z + q - SWAY;
        box[5] = z + q + WIDE + SWAY;
        seen = nearest() < END && frame.sees(box);
      }
      if (!seen) continue;
      let low = starts[c], high = starts[c + 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (numbers[middle] < most) low = middle + 1;
        else high = middle;
      }
      if (low > starts[c]) put(starts[c], low - starts[c]);
    }
  }
}
