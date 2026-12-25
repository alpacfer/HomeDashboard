// How a vehicle stands on a slope. The simulation knows only a level street, and whatever
// stands in it gets the height of the ground where it is. For a person that is enough. A
// bus is twelve metres long, and level on a road that climbs six in a hundred its nose
// would hang in the air and its tail lie under the asphalt.
//
// So a vehicle says where its axles are, and the ground below those says how it lies. All
// its parts turn with it about the road: each is moved to its place on the slope and then
// leans like the rest, so that they stay together.
import type { Land } from '@/lib/street/land';
import type { Instance } from './mesh';

// How far ahead of its middle the front axle is and the rear one, which is behind and so
// less than nought, and how far to either side the wheels are. Nought is a bicycle: that
// goes up a hill nose first, but nobody rides it leaning because the road does.
export type Axles = { readonly front: number; readonly rear: number; readonly half: number };

// The vehicle that was asked about last: where it is and how high it counts itself, how
// high the ground is below its middle as its wheels have it, and how much that climbs for
// a metre to the east and to the south.
export const lie = { x: 0, y: 0, z: 0, ground: 0, east: 0, south: 0, leans: false };

export function settle(land: Land, { x, y, z, angle }: Instance, { front, rear, half }: Axles) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const tail = land(x + c * rear, z + s * rear), along = (land(x + c * front, z + s * front) - tail) / (front - rear);
  const across = half ? (land(x - s * half, z + c * half) - land(x + s * half, z - c * half)) / (2 * half) : 0;
  lie.x = x;
  lie.y = y;
  lie.z = z;
  lie.ground = tail - along * rear;
  lie.east = along * c - across * s;
  lie.south = along * s + across * c;
  lie.leans = half > 0;
}
