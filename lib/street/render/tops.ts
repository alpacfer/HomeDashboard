// A coarse copy of a map seen from above: of the heights that cast shade, or of the light under
// the lamps. It says of a whole neighbourhood at once that there is nothing there.
const BITS = 3, SIDE = 1 << BITS;

// The highest of every 8 x 8 cells of a map, each worked out when it is first asked for.
export class Tops {
  private readonly across: number;
  private readonly tops: Float32Array;

  constructor(private readonly map: Float32Array | Uint8Array, private readonly size: number) {
    this.across = size >> BITS;
    this.tops = new Float32Array(this.across ** 2).fill(NaN);
  }

  // The map is another one from now on.
  forget() {
    this.tops.fill(NaN);
  }

  // Whether no cell of `area` is as high as its last number: from u and v, to u and v, and that.
  // Outside of the map there is nothing. A list, because a fraction that is handed over is an
  // object, and this is asked of everybody in every frame.
  below(area: Float64Array) {
    const { tops, across } = this, last = across - 1, limit = area[4];
    const left = Math.max(0, area[0] >> BITS), right = Math.min(last, area[2] >> BITS), bottom = Math.min(last, area[3] >> BITS);
    for (let v = Math.max(0, area[1] >> BITS); v <= bottom; v++) for (let u = left; u <= right; u++) {
      const at = v * across + u;
      let top = tops[at];
      if (top !== top) top = tops[at] = this.top(u << BITS, v << BITS);
      if (top >= limit && this.any(area, u << BITS, v << BITS)) return false;
    }
    return true;
  }

  // Something in these 64 is that high. Whether it is where the area is.
  private any(area: Float64Array, u: number, v: number) {
    const { map, size } = this, limit = area[4];
    const left = Math.max(u, area[0] | 0), right = Math.min(u + SIDE - 1, area[2] | 0), bottom = Math.min(v + SIDE - 1, area[3] | 0);
    for (let row = Math.max(v, area[1] | 0); row <= bottom; row++)
      for (let i = row * size + left, end = row * size + right; i <= end; i++) if (map[i] >= limit) return true;
    return false;
  }

  private top(u: number, v: number) {
    const { map, size } = this;
    let top = -Infinity;
    for (let row = v; row < v + SIDE; row++) for (let i = row * size + u, end = i + SIDE; i < end; i++) if (map[i] > top) top = map[i];
    return top;
  }
}
