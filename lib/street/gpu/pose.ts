// How a part of somebody is written down, and how that becomes a place for its corners.
//
// The numbers of a part: who it is, its mesh, its dyes, what else there is to know of it, how
// high the ground is there, and then its pose: x, y, z, angle, spin, pitch, roll, pivot.
export const PART = 13, POSE = 5;
// What else there is to know: the lamps outside make no difference to it, or it is no mesh at all
// but the light of a car, `mesh` tenths of a metre ahead of its middle.
export const INDOORS = 1, BEAM = 2;

// The place of every corner of a part, as twelve numbers: three rows of a matrix. They are the
// sums of `place` in ../render/actors, where it says what each of them is.
export function matrix(out: Float32Array, at: number, x: number, y: number, z: number, angle: number, spin: number, pitch: number, roll: number, pivot: number) {
  const c = Math.cos(angle), s = Math.sin(angle), a = spin ? Math.cos(spin) : 1, b = spin ? Math.sin(spin) : 0;
  // How the corner's own x, y and z, and one, make up how far ahead, up and to the side it is.
  let ax, ay, az, a1, ux, uy, uz, u1, sx, sy, sz, s1;
  if (pivot === 0) {
    // A wheel and its fork lean about the axle.
    const lc = roll ? Math.cos(roll) : 1, ls = roll ? Math.sin(roll) : 0;
    ax = a - pitch * lc * b;
    ay = -b - pitch * lc * a;
    az = -pitch * ls;
    ux = lc * b + pitch * a;
    uy = lc * a - pitch * b;
    uz = ls;
    sx = -ls * b;
    sy = -ls * a;
    sz = lc;
    a1 = u1 = s1 = 0;
  } else {
    ax = a - pitch * b;
    ay = -b - pitch * a;
    az = 0;
    a1 = pitch * pivot;
    ux = b + pitch * a;
    uy = a - pitch * b;
    uz = roll;
    u1 = 0;
    sx = -roll * b;
    sy = -roll * a;
    sz = 1;
    s1 = roll * pivot;
  }
  out[at] = c * ax - s * sx;
  out[at + 1] = c * ay - s * sy;
  out[at + 2] = c * az - s * sz;
  out[at + 3] = c * a1 - s * s1 + x;
  out[at + 4] = ux;
  out[at + 5] = uy;
  out[at + 6] = uz;
  out[at + 7] = u1 + y;
  out[at + 8] = s * ax + c * sx;
  out[at + 9] = s * ay + c * sy;
  out[at + 10] = s * az + c * sz;
  out[at + 11] = s * a1 + c * s1 + z;
}
