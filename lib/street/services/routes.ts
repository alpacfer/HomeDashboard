// The roads as the services see them: a road, a direction and how far along it.
import { CROSS, EAST, NORTH, WEST, keepRight, roadPose, type Pose } from '@/lib/street/traffic';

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
  if (road === 'north') {
    const bend = p.x < 0 ? -40 : 125;
    const angle = p.x < -40 ? 0.41 : p.x > 125 ? -0.72 : 0;
    return (bend + (p.x - bend) * Math.cos(angle) + (p.z - NORTH) * Math.sin(angle)) * dir;
  }
  const angle = p.x < 0 ? WEST : CROSS;
  return (p.x * Math.cos(angle) + p.z * Math.sin(angle)) * dir;
}

// Project incidents onto the closest road, favouring the vehicle's
// original heading near a junction. Never take a shortcut across the cut.
export function routeTo(p: Pose): Route | undefined {
  const dir = Math.cos(p.angle) > 0 ? 1 : -1;
  const vertical = Math.abs(Math.sin(p.angle)) > 0.8;
  const x = Math.min(Math.abs(p.x), Math.abs(p.x - EAST));
  const cross = Math.abs(p.z - p.x * Math.tan(p.x < 0 ? WEST : CROSS));
  const north = Math.abs(p.z - NORTH - (p.x < -40 ? (p.x + 40) * Math.tan(0.41) :
    p.x > 125 ? (p.x - 125) * Math.tan(-0.72) : 0));
  if (x < 10 && (vertical || x < Math.min(cross, north)))
    return p.x < EAST / 2 ? { road: 'west', dir: 1 } : { road: 'east', dir: -1 };
  if (cross < 12) return { road: 'bridge', dir };
  if (north < 9) return { road: 'north', dir };
}
// Where a mechanic steps out for a car: beside it, but never past the parapet of a
// bridge, over the motorway.
export function ashore(p: Pose) {
  if (p.x < 8.2 || p.x > EAST - 8.2) return p;
  const far = p.z < NORTH / 2, z = far ? NORTH : 0, angle = far ? 0 : CROSS, most = far ? 6.5 : 8.8;
  const c = Math.cos(angle), s = Math.sin(angle);
  const u = p.x * c + (p.z - z) * s, v = Math.max(-most, Math.min(most, (p.z - z) * c - p.x * s));
  p.x = u * c - v * s;
  p.z = z + u * s + v * c;
  return p;
}
export const distance2 = (a: Pose, b: Pose) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const dual = (r: Route) => r.road === 'west' || r.road === 'east';
export function nearestLane(route: Route | undefined, car: Pose) {
  if (!route || !dual(route)) return 1.75;
  return ((route.road === 'east' ? EAST : 0) - car.x) * route.dir > 1.75 ? 3.5 : 0;
}
