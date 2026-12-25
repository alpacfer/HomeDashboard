// What the people of the street ask of the physics, where nothing moves but them: the
// bicycles and the cars of a street that nobody rides or drives through. `road` is
// whoever they see on it.
import { StreetPhysics } from '../../lib/street/physics.ts';

export function quiet(road = []) {
  const { riders, fleet } = new StreetPhysics();
  return { road, riders, fleet, events: { dark: () => false } };
}
