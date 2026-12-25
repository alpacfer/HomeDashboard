// The ground out in the town where a car can be moved about and left: the drives of the houses
// with the road before them and the pavement in between, the kerb of Ellegårdsvej, and the
// car park of the Lidl. Here is only where wheels may go and what stands there for good. Where
// in it to stand is ./parking, and how to get there ./manoeuvre.
import { townBlocks } from '@/lib/street/people/town/blocks';
import { along, gapAt, halfAt, ISLAND, nearest, TRACK, WALK, type Road } from '@/lib/street/town';
import { asphalt } from '@/lib/street/town/carpark';
import { DRIVE, type Home } from '@/lib/street/town/homes';

export type Box = { x: number; z: number; angle: number; length: number; width: number };
export type Ground = {
  name: string;
  // Whether some part of a car can be over this place.
  open: (x: number, z: number) => boolean;
  things: readonly Box[];
};
const near = (x: number, z: number, reach: number) => townBlocks.filter((b) => Math.hypot(b.x - x, b.z - z) < reach + Math.max(b.length, b.width) / 2);

// How wide the way over the pavement is to either side of a drive, how near a car gets to the
// hedge beside it and to the kerbs of the road, and how much further on the drive goes than a
// car is meant to stand.
const APRON = 2.9, HEDGE = 0.04, KERB = 0.06, END = 0.35;
export const BEHIND = TRACK + WALK;

// A place as seen from the back of the pavement: how far into the garden, and how far to the
// right of the middle of the drive.
export const inDrive = { u: 0, v: 0 };
export function seenFrom({ drive: { x, z, angle } }: Home, px: number, pz: number) {
  const c = Math.cos(angle), s = Math.sin(angle), dx = px - x, dz = pz - z;
  inDrive.u = dx * c + dz * s;
  inDrive.v = dz * c - dx * s;
  return inDrive;
}

const spot = { d: 0, off: 0, away: 0 };
const onRoad = (road: Road, at: number, x: number, z: number) => {
  const { d, off, away } = nearest(road, x, z, Math.max(0, Math.floor(at / 2) - 20), Math.min(road.count, Math.ceil(at / 2) + 20), spot);
  if (away >= 14 || Math.abs(off) >= halfAt(road, d) - KERB) return false;
  // Not over an island in the middle.
  const gap = gapAt(road, d);
  return gap < ISLAND || Math.abs(off) > gap + KERB;
};
// Whether one gets out of there in either direction. Beside an island in the middle of the road
// one does not, and nobody who lives there has a car of their own.
const REACH = 11;
export function crossable({ road, at }: Home) {
  for (let d = Math.max(0, at - REACH); d <= Math.min(road.length, at + REACH); d++) if (gapAt(road, d) >= ISLAND) return false;
  return true;
}
const grounds = new Map<Home, Ground>();
export function groundOf(home: Home) {
  let ground = grounds.get(home);
  if (!ground) {
    const { road, at, side, drive } = home, kerb = along(road, at, side * halfAt(road, at));
    grounds.set(home, (ground = {
      name: 'home' + home.index, things: near(kerb.x, kerb.z, 34),
      open: (x, z) => {
        const { u, v } = seenFrom(home, x, z);
        if (u > -0.05) return u < drive.length + END && Math.abs(v) < DRIVE / 2 - HEDGE;
        return onRoad(road, at, x, z) || (u > -BEHIND - 1 && Math.abs(v) < DRIVE / 2 + APRON);
      },
    }));
  }
  return ground;
}

// Inside of a piece whose corners go round it one way.
const within = (corners: readonly (readonly [number, number])[], x: number, z: number, edge: number) => {
  let left = true, right = true;
  for (let i = 0; i < corners.length; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % corners.length], off = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az);
    left &&= off > edge;
    right &&= off < -edge;
  }
  return left || right;
};
// The two pieces of it lie against each other, so only the edge of one of them counts there.
const middle = { x: -822, z: -622 };
export const lot: Ground = {
  name: 'lidl', things: near(middle.x, middle.z, 46),
  open: (x, z) => asphalt.some((piece) => within(piece, x, z, 0)),
};
