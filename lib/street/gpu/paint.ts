// Paint on the ground: lines, arrows, bars, the signs and words on the road, and the row of stones on a kerb,
// which lies on the pavement like a line. A line of twelve centimetres is
// thinner than a pixel from thirty metres on, because a road is seen from so low down. A chip that asks at
// four places of a pixel whether the line is there gets another answer with every step of the camera, and
// the line falls into pieces that jump about. So paint is drawn by itself, over the ground when that is there,
// and for every pixel it is worked out how much of it is covered: see `MARK` in ./shaders/solid.
//
// The blue of a cycle lane is the same, and has the white dashes on it, so it is drawn before them. And so are the
// letters on a shop, whose strokes are thinner than a pixel from across the road. They may have anything behind
// them, or the sky, so they are drawn when all of that is there.
import type { Face } from '@/lib/street/render';

// The white of a road, and the blue of a bay for the disabled: as in lib/street/model/materials.
export const PAINTS: ReadonlySet<number> = new Set([0xefe7ce, 0x3f6fb0]);
// No higher over the land than this. What is white and flat farther up is a sill or a lamp.
const LOW = 0.3, FLAT = 0.97;
// The blue where cycles cross a road, which has the grain of the road, and how far from a parallelogram it may be.
export const LANES: ReadonlySet<number> = new Set([0x519cbd, 0x4f86b8]);
const SKEWED = 0.05;

// One corner of a mark: where it is, and on which side of the middle along either of the two ways of it.
export type Mark = {
  corners: { at: [number, number, number]; along: 1 | -1; across: 1 | -1 }[];
  // From the middle to the end and to the side, as a direction and how many metres.
  end: [number, number, number]; long: number; side: [number, number, number]; wide: number;
  // Whether it runs to a point at its end, like the head of an arrow.
  pointed: boolean;
};
type Spot = readonly number[];

// What a face is of all this, if the land under a place is so high.
export type Laid = 'lane' | 'mark' | 'word';
export function laid(face: Face, plain: boolean, holed: boolean, land: (x: number, z: number) => number): Laid | undefined {
  const { points, colour, fade, texture } = face;
  if (fade || points.length < 3 || points.length > 4) return undefined;
  const four = points.length === 4, low = () => onGround(points, land);
  if (four && LANES.has(colour) && !plain && !holed && !texture.words) return low() && even(points) ? 'lane' : undefined;
  if ((PAINTS.has(colour) || (plain && texture.overlay)) && (plain || (four && (holed || texture.words))) && low()) return 'mark';
  return four && texture.words ? 'word' : undefined;
}
// Whether the third corner of four is where the other three say.
const even = ([a, b, c, d]: readonly Spot[]) => Math.hypot(...[0, 1, 2].map((k) => a[k] - b[k] + c[k] - d[k])) < SKEWED;
function onGround(points: readonly Spot[], land: (x: number, z: number) => number) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    if (p[1] - land(p[0], p[2]) > LOW) return false;
    x += (p[1] - q[1]) * (p[2] + q[2]);
    y += (p[2] - q[2]) * (p[0] + q[0]);
    z += (p[0] - q[0]) * (p[1] + q[1]);
  }
  return Math.abs(y) > FLAT * Math.hypot(x, y, z);
}

// A long line is many short ones, one after the other. Each of them would grow fainter towards its ends, and
// where two meet there would be a dot. So these are the places where one goes on into another. All stones do:
// how many are in a list is chance.
const placeOf = (a: Spot, b: Spot) => [0, 1, 2].map((k) => Math.round((a[k] + b[k]) * 10)).join();
export function meetings(faces: readonly Face[], isMark: (i: number) => boolean) {
  const once = new Set<string>(), twice = new Set<string>();
  for (const [i, { points }] of faces.entries()) if (points.length === 4 && isMark(i)) for (const place of endsOf(points)) (once.has(place) ? twice : once).add(place);
  return ({ points, texture }: Face): [start: boolean, end: boolean] => {
    if (points.length !== 4) return [false, false];
    const [start, end] = endsOf(points);
    return texture.overlay ? [true, true] : [twice.has(start), twice.has(end)];
  };
}
// The middles of the two sides that `markOf` has as its start and its end.
const endsOf = (points: readonly Spot[]) => {
  const [a, b, c, d] = lengthwise(points);
  return [placeOf(a, b), placeOf(c, d)];
};
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// The first of four points that has a short side after it.
const lengthwise = ([a, b, c, d]: readonly Spot[]) => (apart(a, b) + apart(c, d) > apart(b, c) + apart(d, a) ? [b, c, d, a] : [a, b, c, d]);

// The same as two ways from a middle, the longer one from its start to its end. A triangle is the box that it
// fills half of.
export function markOf(face: readonly Spot[]): Mark {
  const pointed = face.length === 3, [a, b, c, d] = pointed ? face : lengthwise(face);
  const mix = (...shares: [Spot, number][]) => [0, 1, 2].map((k) => shares.reduce((sum, [p, n]) => sum + p[k] * n, 0)) as [number, number, number];
  // From its first side to the third one, or to the point.
  const end = pointed ? mix([c, 0.5], [a, -0.25], [b, -0.25]) : mix([c, 0.25], [d, 0.25], [a, -0.25], [b, -0.25]);
  const side = pointed ? mix([b, 0.5], [a, -0.5]) : mix([b, 0.25], [c, 0.25], [a, -0.25], [d, -0.25]);
  const long = Math.hypot(...end), wide = Math.hypot(...side), at = (p: Spot) => mix([p, 1]);
  return {
    corners: [
      { at: at(a), along: -1, across: -1 }, { at: at(b), along: -1, across: 1 },
      { at: pointed ? mix([c, 1], [side, 1]) : at(c), along: 1, across: 1 }, { at: pointed ? mix([c, 1], [side, -1]) : at(d), along: 1, across: -1 },
    ],
    end: end.map((n) => n / (long || 1)) as Mark['end'], long, side: side.map((n) => n / (wide || 1)) as Mark['side'], wide, pointed,
  };
}
