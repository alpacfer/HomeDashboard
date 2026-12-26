// What weather can settle on, and what a pass over the picture is given.
import type { orbit, Pages } from '@/lib/street/render';
import { EDGE, type Land } from '@/lib/street/land';
import type { Air } from './air';
import type { Climate } from './climate';

type Camera = ReturnType<typeof orbit>;
export const ROAD = 1,
  PAVEMENT = 2,
  GRASS = 3,
  ROOF = 4,
  FOLIAGE = 5;

export type WeatherBuffer = {
  pixels: Uint32Array;
  depth: Float32Array;
  material: Uint8Array;
  width: number;
  height: number;
  focal: number;
  sideRay?: Float64Array;
  zoom?: 1 | 2;
  camera: Camera;
  cp: number;
  sp: number;
  sky: Air;
  climate: Climate;
  shelter: Float32Array;
  // The same for the town, past the edge of the square.
  afar?: Pages;
  // How high the ground lies, where it is not level.
  land?: Land;
  // For a camera that is inside of something: the mark in `material` of what that is made of.
  // It rains behind its windows, and not in front of its walls.
  indoors?: number;
};
export const SHELTER_SCALE = 3,
  MAP_SIZE = 1024;
// How the pages of the town count: see ../render/pages.
const PAGES = 8192, STEPS = 1 / 64;
export function overhead(map: Float32Array, x: number, z: number, afar?: Pages) {
  if (x < EDGE && afar) return afar.at((x * SHELTER_SCALE + PAGES) | 0, (z * SHELTER_SCALE + PAGES) | 0) * STEPS;
  const u = x * SHELTER_SCALE + MAP_SIZE / 2,
    v = z * SHELTER_SCALE + MAP_SIZE / 2;
  return u < 0 || u >= MAP_SIZE || v < 0 || v >= MAP_SIZE ? -10 : map[(v | 0) * MAP_SIZE + (u | 0)];
}
