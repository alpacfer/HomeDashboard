import { land } from '@/lib/street/land';

// The size of the picture, where the camera stands and what it takes in.

export const WIDTH = 640,
  HEIGHT = 360;
// Nothing nearer than this is drawn.
export const NEAR = 0.65;
// How far away something is that is as many pixels wide as it is metres, with the usual lens.
export const FOCAL = 386;

// Eight seconds between camera marks. Interpolate the viewing angles rather
// than the target. Passing a nearby target otherwise whips the view around.
// [eye x, eye z, height, look x, look z, look height], the heights above the ground.
const marks = [
  [9, 1, 5.5, -14, -23, 3.8],
  [1, -17.3, 3.6, -12.7, -23.6, 2.67],
  [3, -32, 3.9, -9, -39, 3.48],
  [9, -45, 6, -10, -46, 3.9],
  [20, -60, 14, -16, -41, 2.8],
  [13, -79, 19, -19, -41, 2.4],
  [-1, -89, 17, -22, -48, 2],
  [-24, -77, 9, -24, -56, 4.4],
  [-46, -87, 17, -22, -45, 2],
  [-57, -75, 25, -20, -40, 1],
  [-61, -52, 57, -29, -38, 3],
  [-59, -43, 38, -11, -51, 0],
  [-42, -52, 32, 14, -81, 0],
  [-13, -62, 21, 30, -80, 0],
  [18, -63, 24, 52, -34, 0],
  [39, -27, 18, 72, 5, 0],
  [55, 13, 3.8, 76, 5, 1.9],
  [77, 41, 6.6, 100, 75, 1.8],
  [98, 67, 4.1, 79, 87, 1.7],
  [76, 90, 19, 32, 65, 1],
  [24, 38, 51, -9, 6, 0],
  [-10, -5, 6.4, -32, 5.3, 4.7],
  [-15, -5, 7.5, -32, -24, 3.8],
  [-8, 2, 5, -18, -20, 3.8],
].map(([x, z, above, tx, tz, over]) => [x, z, above + land(x, z), tx, tz, over + land(tx, tz)]).map(([x, z, height, tx, tz, ty]) => [
  x,
  z,
  height,
  Math.atan2(x - tx, z - tz),
  Math.atan2(height - ty, Math.hypot(x - tx, z - tz)),
]);
const shortTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export function orbit(seconds: number) {
  const at = seconds / 8;
  const i = Math.floor(at),
    t = at - i;
  const sample = (axis: number) => {
    const value = (j: number) => marks[(i + j + marks.length) % marks.length][axis];
    const b = value(0);
    // Unwrap yaw locally across the -π/π boundary, including the loop seam.
    const offset = (j: number) => (axis === 3 ? shortTurn(value(j) - value(j - 1)) : value(j) - value(j - 1));
    const a = b - offset(0),
      c = b + offset(1),
      d = c + offset(2);
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
  const x = sample(0),
    z = sample(1),
    height = sample(2);
  const angle = sample(3);
  return { x, z, height, c: Math.cos(angle), s: Math.sin(angle), angle, pitch: sample(4) };
}

// `tele` is how much longer the lens is than usual: 2 shows half as much, twice the
// size.
export type Camera = ReturnType<typeof orbit> & { tele?: number };

// One view of the street: the picture's measures, and the camera of the frame being
// drawn, with how much it takes in. Every pass takes it first and reads it into
// locals. (column, row, depth) becomes a place again with sideRay, cp and sp:
// see `sunlight` in ./shadows.
export class Lens {
  readonly width: number;
  readonly height: number;
  focal = 0;
  tele = 0;
  // Half the width and height of the view a metre ahead, and the length of the
  // normals of the planes through its edges.
  halfX = 0;
  halfY = 0;
  planeX = 1;
  planeY = 1;
  // Metres to the side for every metre ahead, by column.
  readonly sideRay: Float64Array;
  camera: Camera = orbit(0);
  cp = 1;
  sp = 0;

  constructor(readonly zoom: 1 | 2) {
    this.width = WIDTH / zoom;
    this.height = HEIGHT / zoom;
    this.sideRay = new Float64Array(this.width);
    this.reach(1);
  }

  private reach(tele: number) {
    const { width, height, zoom, sideRay } = this, focal = (FOCAL / zoom) * tele;
    this.tele = tele;
    this.focal = focal;
    this.halfX = width / (2 * focal);
    this.halfY = height / (2 * focal);
    this.planeX = Math.hypot(1, this.halfX);
    this.planeY = Math.hypot(1, this.halfY);
    for (let i = 0; i < width; i++) sideRay[i] = (i + 0.5 - width / 2) / focal;
  }

  aim(camera: Camera) {
    const { tele = 1 } = camera;
    if (tele !== this.tele) this.reach(tele);
    this.camera = camera;
    this.cp = Math.cos(camera.pitch);
    this.sp = Math.sin(camera.pitch);
  }
}
