// Things that are only there for a camera that is near them, or only for one that is not.
// Each has a place, and between how many metres from it it is shown. At either end it does
// not come or go at once: a pattern of 4 x 4 dots has more of it or less, by how far away
// the camera is. One that takes the place of another has the dots that the other one has
// left, so that together they always cover all of it.
//
// It goes by the place of the camera and by nothing else, so a picture is the same whoever
// makes it and whatever was there before.
import type { Camera } from './lens';

export type Fade = { readonly x: number; readonly y: number; readonly z: number; readonly from: number; readonly to: number };
// All of the dots, and none of them.
export const ALL = 0xffff;
// How much of its distance something takes to come in.
const BAND = 0.16;
// The dots in the order in which they come, as far from each other as may be. Bit 4 * y + x
// is the one in column x of row y.
const ORDER = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
const dots = new Uint16Array(17);
ORDER.forEach((bit, i) => (dots[i + 1] = dots[i] | (1 << bit)));

// Which dots of something a camera sees that is `away` from it.
export function shown(from: number, to: number, away: number) {
  const inner = from && ((from - away) / (from * BAND)) * 16, outer = ((to - away) / (to * BAND)) * 16;
  return dots[outer <= 0 ? 0 : outer >= 16 ? 16 : Math.ceil(outer)] & ~dots[inner <= 0 ? 0 : inner >= 16 ? 16 : Math.ceil(inner)];
}

// The same of a whole mesh as lists of numbers: which fade every face has, x, y, z, from and
// to of each, and how far from the middle of a
// group of faces anything of it is still there.
export type Fades = { of: Uint16Array; list: Float32Array; reach: Float32Array };
export function fadesOf(mesh: readonly { fade?: Fade }[], group: number, spheres: Float32Array): Fades | undefined {
  if (!mesh.some((face) => face.fade)) return undefined;
  const of = new Uint16Array(mesh.length), known = new Map<Fade | undefined, number>(), reach = new Float32Array(Math.ceil(mesh.length / group));
  mesh.forEach(({ fade }, i) => {
    let n = known.get(fade);
    if (n === undefined) known.set(fade, (n = known.size));
    of[i] = n;
    const at = Math.floor(i / group);
    reach[at] = Math.max(reach[at], fade ? fade.to + Math.hypot(fade.x - spheres[at * 4], fade.y - spheres[at * 4 + 1], fade.z - spheres[at * 4 + 2]) : Infinity);
  });
  const list = new Float32Array(known.size * 5);
  for (const [fade, n] of known) list.set(fade ? [fade.x, fade.y, fade.z, fade.from, fade.to] : [0, 0, 0, 0, Infinity], n * 5);
  return { of, list, reach };
}
export function dotsOf({ list }: Fades, n: number, { x, height, z }: Camera) {
  const at = n * 5, to = list[at + 4];
  if (to === Infinity) return ALL;
  const dx = list[at] - x, dy = list[at + 1] - height, dz = list[at + 2] - z;
  return shown(list[at + 3], to, Math.sqrt(dx * dx + dy * dy + dz * dz));
}
export const dotsOn = ({ x, y, z, from, to }: Fade, camera: Camera) => shown(from, to, Math.hypot(x - camera.x, y - camera.height, z - camera.z));
