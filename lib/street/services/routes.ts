// The roads as the services see them: a road, a direction and how far along it.
import { CUT, EAST, chainage, keepRight, roadPose, type Pose } from '@/lib/street/traffic';

export type Road = 'west' | 'east' | 'bridge' | 'north';
export type Route = { road: Road; dir: number };

// `out` is as in lib/street/traffic.ts.
export function position(route: Route, progress: number, lane: number, out: Pose = { x: 0, z: 0, angle: 0 }): Pose {
  const { dir, road } = route;
  if (road === 'west' || road === 'east') {
    out.x = (road === 'east' ? EAST : 0) - dir * lane;
    out.z = progress * dir;
    out.angle = dir * Math.PI / 2;
    return out;
  }
  // Their trucks are wider than a car: a little more room beside an island.
  const far = road === 'north';
  roadPose(progress * dir, Math.max(lane, keepRight(progress * dir, 1, far) + 0.22) * dir, far, out);
  if (dir < 0) out.angle += Math.PI;
  return out;
}

export function along({ road, dir }: Route, p: Pose) {
  if (road === 'west' || road === 'east') return p.z * dir;
  return chainage(p.x, p.z, road === 'north').along * dir;
}

// Whoever is on foot stays in the street: away from the bridges there is only the
// motorway between its two halves. `most` is how far to move them at once.
export function stayAshore(p: Pose, most = Infinity) {
  if (p.x <= 1.6 || p.x >= EAST - 1.6) return;
  if (Math.abs(chainage(p.x, p.z).off) < 9 || Math.abs(chainage(p.x, p.z, true).off) < 7) return;
  p.x = p.x < EAST / 2 ? Math.max(1.6, p.x - most) : Math.min(EAST - 1.6, p.x + most);
}

// Project incidents onto the closest road, favouring the vehicle's
// original heading near a junction. Never take a shortcut across the cut.
export function routeTo(p: Pose): Route | undefined {
  const dir = Math.cos(p.angle) > 0 ? 1 : -1;
  const vertical = Math.abs(Math.sin(p.angle)) > 0.8;
  const x = Math.min(Math.abs(p.x), Math.abs(p.x - EAST));
  const cross = Math.abs(chainage(p.x, p.z).off);
  const north = Math.abs(chainage(p.x, p.z, true).off);
  if (x < 10 && (vertical || x < Math.min(cross, north)))
    return p.x < EAST / 2 ? { road: 'west', dir: 1 } : { road: 'east', dir: -1 };
  if (cross < 12) return { road: 'bridge', dir };
  if (north < 9) return { road: 'north', dir };
}
// Where a mechanic steps out for a car: beside it, but never past the parapet of a
// bridge, over the motorway.
export function ashore(p: Pose) {
  if (p.x < CUT.west || p.x > CUT.east) return p;
  const south = chainage(p.x, p.z), north = chainage(p.x, p.z, true), far = Math.abs(north.off) < Math.abs(south.off);
  const { along, off } = far ? north : south, most = far ? 6.5 : 8.8;
  const { x, z } = roadPose(along, Math.max(-most, Math.min(most, off)), far);
  p.x = x;
  p.z = z;
  return p;
}
export const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dual = (r: Route) => r.road === 'west' || r.road === 'east';
export function nearestLane(route: Route | undefined, car: Pose) {
  if (!route || !dual(route)) return 1.75;
  return ((route.road === 'east' ? EAST : 0) - car.x) * route.dir > 1.75 ? 3.5 : 0;
}
