// The front doors of the houses that somebody lives in, while they stand open: a dark hall
// where the door is painted on the wall, and the leaf in front of it on its hinge. A door that
// is shut is part of its house (./homes/openings), so it costs nothing here.
import type { Cast } from '@/lib/street/physics';
import type { Mesh } from '@/lib/street/render';
import { land } from '@/lib/street/land';
import { homes } from '@/lib/street/town/homes';
import { SIDE, tileOf } from '@/lib/street/town/tiles';
import { glass, metal, reflection } from '../materials';
import { model } from '../shapes';
import { doorColour } from './homes';

const WIDE = 1, HIGH = 2.05, OPEN = 1.4, PROUD = 0.09;
const hall = model((m) => m.wall(-WIDE / 2, 0.04, 0, WIDE, HIGH, 0x2b2530));
const leaf = (colour: number) => model((m) => {
  m.box(0, 0.04, 0, WIDE, HIGH, 0.05, colour);
  for (const [z, turned] of [[0.052, 0], [-0.002, Math.PI]] as const) m.at(WIDE / 2, 0, z, turned).wall(-0.28, 1.35, 0, 0.56, 0.5, glass, reflection);
  m.box(WIDE - 0.14, 1.02, -0.05, 0.05, 0.05, 0.15, metal);
});

// Where each of them is, once it has been opened for the first time.
type Door = { mesh: Mesh; x: number; z: number; y: number; angle: number; c: number; s: number };
const doors: (Door | undefined)[] = homes.map(() => undefined), leaves = new Map<number, Mesh>();
function doorOf(index: number): Door {
  const { house, door } = homes[index], angle = door.angle - Math.PI / 2, c = Math.cos(angle), s = Math.sin(angle);
  const built = tileOf(Math.floor(house.x / SIDE) + ',' + Math.floor(house.z / SIDE)).houses.find((o) => Math.hypot(o.x - house.x, o.z - house.z) < 0.1)!;
  const colour = doorColour(built);
  if (!leaves.has(colour)) leaves.set(colour, leaf(colour));
  // The sill is so high above the land in front of the steps, and not at the wall.
  return (doors[index] = { mesh: leaves.get(colour)!, x: door.x, z: door.z, y: door.foot + land(door.x - 1.1 * s, door.z + 1.1 * c), angle, c, s });
}

// `ajar` says how far the door of a house stands open, from 0 to 1.
export function houseDoors(cast: Pick<Cast, 'place'>, ajar: (home: number) => number) {
  for (let i = 0; i < homes.length; i++) {
    const open = ajar(i);
    if (open < 0.02) continue;
    const { mesh, x, z, y, angle, c, s } = doors[i] ?? doorOf(i), dim = cast.place(), wing = cast.place();
    dim.mesh = hall;
    dim.x = x - s * PROUD;
    dim.z = z + c * PROUD;
    dim.y = y - land(dim.x, dim.z);
    dim.angle = angle;
    wing.mesh = mesh;
    wing.x = dim.x - c * (WIDE / 2) - s * 0.01;
    wing.z = dim.z - s * (WIDE / 2) + c * 0.01;
    wing.y = y - land(wing.x, wing.z);
    wing.angle = angle + OPEN * open;
  }
}
