// A thing in a frame: a mesh and where it stands and, for whatever can be bumped
// into, the body the physics moves. asset() lists one that belongs to the block,
// a post or a parked car; obstacle() lists only a footprint, for what is already
// drawn into the block as a wall.

import type { Body } from '@/lib/street/physics';
import { Model, type Instance, type Mesh } from '@/lib/street/render';

export type Actor = Instance & Partial<Body> & { id?: string; paint?: number; idle?: Mesh; parentKey?: string };

// Use the drawing transform for the collision footprint as well. Static
// walls keep their original baked geometry. Movable props get local meshes.
export function asset(assets: Actor[], m: Model, kind: Body['kind'], length: number, width: number, mesh: Mesh) {
  assets.push({
    x: m.x,
    z: m.z,
    y: m.y,
    angle: Math.atan2(m.s, m.c),
    mesh,
    kind,
    length,
    width,
    key: 'asset:' + assets.length,
    // Physics writes these on every frame. Include them in the template
    // so copying a prop doesn't require growing the new object twice.
    reaction: undefined,
    shock: 0,
  });
}
export function obstacle(assets: Actor[] | undefined, m: Model, length: number, width: number) {
  if (assets) asset(assets, m, 'wall', length, width, []);
}
