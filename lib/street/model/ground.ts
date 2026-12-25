// What everything in the street stands on: the road, a kerb higher the pavement, and
// the islands. It is read off the block itself, so nothing can stand on what is not drawn.

import { roadSurface, type Ground, type Mesh } from '@/lib/street/render';
import type { Actor } from './actor';

// The block that a list of assets belongs to.
const blocks = new WeakMap<readonly Actor[], Mesh>();
export const layOut = (assets: readonly Actor[], mesh: Mesh) => void blocks.set(assets, mesh);

// Where there is no block, the ground is level.
const level: Ground = () => 0;
export function groundOf(assets: readonly Actor[]): Ground {
  const block = blocks.get(assets);
  return block ? roadSurface(block) : level;
}

// How high somebody is who `stands` at a place, and looks along `angle`. Nobody goes up
// a kerb in one frame: one foot is on it before the other.
const FOOT = 0.2;
export function footing(ground: Ground, x: number, z: number, angle: number) {
  const here = ground(x, z), u = FOOT * Math.cos(angle), v = FOOT * Math.sin(angle);
  return (here + ground(x + u, z + v) + ground(x - u, z - v)) / 3;
}
