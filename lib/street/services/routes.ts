// The roads as the services see them: a road, a direction and how far along it.
import { EAST, chainage, keepRight, roadPose, type Pose } from '@/lib/street/traffic';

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
export const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dual = (r: Route) => r.road === 'west' || r.road === 'east';
export function nearestLane(route: Route | undefined, car: Pose) {
  if (!route || !dual(route)) return 1.75;
  return ((route.road === 'east' ? EAST : 0) - car.x) * route.dir > 1.75 ? 3.5 : 0;
}
