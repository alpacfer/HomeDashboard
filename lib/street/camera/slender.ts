// The lamp posts, masts and trunks: too thin for the maps of what is in the way (./clearance),
// and nobody minds one of them between the camera and what it looks at. But it must not go
// through one either. Each is a place with a height, in a list for every few metres.
const CELL = 4, ACROSS = 1024;
const cell = (v: number) => Math.floor(v / CELL) + ACROSS / 2;
// How thick one of them is at the most, from its middle, and how high it is at the least: a
// bollard on a refuge counts, for a camera beside a wheel.
const THICK = 0.2;
const TALL = 0.75;
// Or how wide it is both ways, lying flat up in the air: the head of a lamp, the lid of a bin.
const PLATE = 0.3;
// Whether a face too small for a wall is one side of something to keep out of. `up` is how far
// it is over the ground.
export const slender = (wide: number, deep: number, high: number, up: number) => high > TALL || (up > 0.5 && Math.min(wide, deep) > PLATE);

export class Slender {
  private readonly lists = new Map<number, number[]>();

  // Seen from its faces, each of which is one side of it. The same one twice is the same one.
  mark(x: number, z: number, low: number, high: number) {
    const key = cell(z) * ACROSS + cell(x), list = this.lists.get(key);
    if (!list) return void this.lists.set(key, [x, z, low, high]);
    for (let i = 0; i < list.length; i += 4) if (Math.abs(list[i] - x) < THICK && Math.abs(list[i + 1] - z) < THICK && low <= list[i + 3] && high >= list[i + 2]) {
      list[i + 2] = Math.min(list[i + 2], low);
      list[i + 3] = Math.max(list[i + 3], high);
      return;
    }
    list.push(x, z, low, high);
  }

  // Whether none of them is within `r` metres of a place.
  free(x: number, z: number, y: number, r: number) {
    const far = r + THICK;
    for (let v = cell(z - far); v <= cell(z + far); v++) for (let u = cell(x - far); u <= cell(x + far); u++) {
      const list = this.lists.get(v * ACROSS + u);
      if (list) for (let i = 0; i < list.length; i += 4) if (y + r > list[i + 2] && y - r < list[i + 3] && (list[i] - x) ** 2 + (list[i + 1] - z) ** 2 < far * far) return false;
    }
    return true;
  }
}
