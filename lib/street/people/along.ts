// Going along with somebody: the same errand and the same way, or by a way of their own to
// wherever the other one went.
import { beside } from './errands';
import { edges, nodes } from './paths';
import { DO, type Person } from './person';
import { places } from './places';
import type { Scene } from './scene';
import { setOut } from './way';

// The node of the net that somebody is nearest to.
export function nearestTo(p: Person) {
  let best = 0, least = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - p.x) ** 2 + (nodes[i].z - p.z) ** 2;
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

// The same errand as whoever they walk with, and the same way.
export function accompany(p: Person, leader: Person, scene: Scene) {
  const place = places[leader.goal];
  let goal = place.room > 1 ? leader.goal : beside(place, scene);
  if (goal < 0) goal = leader.goal;
  // Somebody who is not with them yet comes by their own way.
  if (Math.hypot(p.x - leader.x, p.z - leader.z) > 6 && setOut(p, goal, scene, nearestTo(p))) return;
  p.goal = goal;
  p.route.set(leader.route);
  p.rest.set(leader.rest);
  p.count = leader.count;
  p.leg = leader.leg;
  p.state = DO.walk;
  p.since = p.nearAt = scene.time;
  p.near = Infinity;
  p.stuck = p.hug = p.tries = 0;
}

// After the other one, who went in somewhere else, or out of town.
export function join(p: Person, other: Person, at: number, scene: Scene) {
  if (other.state === DO.away) {
    let edge = -1, least = Infinity;
    for (let i = places.length - edges.length; i < places.length; i++) {
      const far = Math.hypot(places[i].x - p.x, places[i].z - p.z);
      if (far >= least || i === p.last) continue;
      least = far;
      edge = i;
    }
    return setOut(p, edge, scene, at);
  }
  const inside = other.state === DO.inside || other.state === DO.enter || (p.leader >= 0 && other.state === DO.queue);
  return inside && (p.leader >= 0 || other.goal !== p.last) && setOut(p, other.goal, scene, at);
}
