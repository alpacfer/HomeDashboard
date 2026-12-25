// A thing in a frame: a mesh and where it stands and, for whatever can be bumped
// into, the body the physics moves. asset() lists one that belongs to the block,
// a post or a parked car; obstacle() lists only a footprint, for what is already
// drawn into the block as a wall.

import type { Body } from '@/lib/street/physics';
import type { Instance, Mesh, Model } from '@/lib/street/render';
import type { Parts } from './parts';

// Every field here is one in lib/street/physics/cast.ts too, where actors are
// made and cleared.
export type Actor = Instance & Partial<Body> & {
  id?: string;
  // Its height is counted from the ground it stands on, until `interact` has put it there.
  stands?: boolean;
  // What it is fixed to, and moves along with.
  parentKey?: string;
  // Somebody on foot, by their number in lib/street/who.ts. What
  // they look like in a frame is settled once it is known how they moved.
  look?: number;
  // What its journey says of it: the pose it walks or pedals in, whether it brakes or turns, and what a passenger is about.
  step?: number;
  turning?: boolean;
  action?: string;
  // For `assemble`: a car with its door open, who rides a bicycle and what is on it.
  open?: boolean;
  rider?: number;
  cargo?: Mesh[];
  // What `assemble` last put together. It stays with the actor, whoever that is next.
  parts?: Parts;
  // Somebody needs it beyond the next frame, so it is not used again.
  kept?: boolean;
};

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
    // The physics writes these on every frame.
    reaction: undefined,
    shock: 0,
  });
}
export function obstacle(assets: Actor[] | undefined, m: Model, length: number, width: number) {
  if (assets) asset(assets, m, 'wall', length, width, []);
}
