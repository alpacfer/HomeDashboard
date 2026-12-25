// What a camera takes in, up to so many metres ahead: the shape between the four edges of
// the picture, asked of whole boxes at a time. It never turns down one that is in view.
import { NEAR, type Lens } from './lens';

export class Sight {
  // Six planes around it. Of each how much one gains by going a metre east, up and south,
  // and what the camera's own place adds. Nought or more is inside.
  private readonly planes = new Float64Array(24);
  // The same for how far ahead something is.
  private readonly depth = new Float64Array(4);
  x = 0;
  z = 0;

  aim({ camera, cp, sp, halfX, halfY }: Lens, far: number) {
    const { x, z, height, c, s } = camera;
    this.x = x;
    this.z = z;
    const put = (list: Float64Array, at: number, east: number, up: number, south: number, more: number) => {
      list[at] = east;
      list[at + 1] = up;
      list[at + 2] = south;
      list[at + 3] = more - east * x - up * height - south * z;
    };
    const ahead = [-cp * s, -sp, -cp * c], side = [c, 0, -s], rise = [-sp * s, cp, -sp * c], { planes } = this;
    put(this.depth, 0, ahead[0], ahead[1], ahead[2], 0);
    put(planes, 0, ahead[0], ahead[1], ahead[2], -NEAR);
    put(planes, 4, -ahead[0], -ahead[1], -ahead[2], far);
    for (const [at, half, way, sign] of [[8, halfX, side, 1], [12, halfX, side, -1], [16, halfY, rise, 1], [20, halfY, rise, -1]] as const)
      put(planes, at, half * ahead[0] + sign * way[0], half * ahead[1] + sign * way[1], half * ahead[2] + sign * way[2], 0);
    return this;
  }

  ahead(x: number, y: number, z: number) {
    const { depth } = this;
    return depth[0] * x + depth[1] * y + depth[2] * z + depth[3];
  }

  // Whether any of a box may be in view: its middle, and half of what it measures. One that
  // leans goes so many metres to the west and to the north for every metre up.
  sees(x: number, y: number, z: number, wide: number, tall: number, deep: number, west = 0, north = 0) {
    const { planes } = this;
    for (let i = 0; i < 24; i += 4) {
      const a = planes[i], b = planes[i + 1], g = planes[i + 2];
      if (a * x + b * y + g * z + planes[i + 3] + Math.abs(a) * wide + Math.abs(g) * deep + Math.abs(b - west * a - north * g) * tall < 0) return false;
    }
    return true;
  }
}
