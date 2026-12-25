// How a vehicle stands on its wheels and rides on its springs. What vehicles there
// are is in ./chassis/makes.
import { makes, type Make } from './chassis/makes';
import { norm, type Pose } from './traffic';

export { AMBULANCE, FREIGHT, POLICE, VAN, builds, bus, garage, lottery, makes, visiting, type Extra, type Make, type Style } from './chassis/makes';

// The figures of a car, by its paint.
export const chassis = (paint: number): Make => makes[paint];
export type Ride = { speed: number; distance: number; curvature: number; pitch: number; roll: number };
export function copyRide(to: Ride, from: Ride) {
  to.speed = from.speed;
  to.distance = from.distance;
  to.curvature = from.curvature;
  to.pitch = from.pitch;
  to.roll = from.roll;
}
type Position = Pick<Pose, 'x' | 'z'>;
type Ground = (x: number, z: number) => number;
const limit = (x: number, max: number) => Math.max(-max, Math.min(max, x));

// The tangent belongs to the rear axle. The centre swings out from it,
// including when backing up. Sample over a tyre diameter to round joints.
//
// `path` may return the same object every time. The result goes into `out`,
// which needs a `ride` of its own, or into a new object without one.
export function drivePose(
  paint: number,
  path: (s: number) => Position,
  distance: number,
  speed: number,
  acceleration: number,
  bicycle = false,
  out: { x: number; z: number; angle: number; ride?: Ride } = { x: 0, z: 0, angle: 0 },
) {
  const rear = bicycle ? 0.54 : chassis(paint).rear;
  const s = distance - rear;
  const behind = path(s - 0.55), ax = behind.x, az = behind.z;
  const here = path(s), x = here.x, z = here.z;
  const ahead = path(s + 0.55), bx = ahead.x, bz = ahead.z;
  const dx = bx - ax,
    dz = bz - az;
  const angle = Math.atan2(dz, dx);
  const length = norm(dx, dz);
  const curvature = limit(
    (4 * (dx * (az + bz - 2 * z) - dz * (ax + bx - 2 * x))) / Math.max(0.001, length ** 3),
    bicycle ? 0.58 : 0.32,
  );
  const { soft } = chassis(paint);
  const ride = (out.ride ??= { speed: 0, distance: 0, curvature: 0, pitch: 0, roll: 0 });
  ride.speed = speed;
  ride.distance = distance;
  ride.curvature = curvature;
  ride.pitch = limit(acceleration * 0.009 * soft, 0.055);
  ride.roll = bicycle
    ? -limit(Math.atan((speed * speed * curvature) / 9.81), 0.32)
    : limit(speed * speed * curvature * 0.015 * soft, 0.085);
  out.x = x + rear * Math.cos(angle);
  out.z = z + rear * Math.sin(angle);
  out.angle = angle;
  return out as Pose & { ride: Ride };
}

// Both wheels point along circles about the same instantaneous turn centre.
export function steer(ride: Ride, wheelbase: number, lateral: number) {
  return Math.atan2(wheelbase * ride.curvature, 1 - lateral * ride.curvature);
}

// How high the foot of a wheel is that has rolled to a place along (c, s): on the ground,
// or where the tread already leans on the edge of a kerb in front of it, or still does on
// one behind. That is why a wheel goes up a kerb in a curve, and a point would jump.
export function tread(ground: Ground, x: number, z: number, c: number, s: number, radius: number) {
  const here = ground(x, z), reach = radius * 0.92;
  let foot = here;
  for (let side = -1; side < 2; side += 2) {
    const u = side * c, v = side * s, far = ground(x + u * reach, z + v * reach);
    if (far <= here + 0.012) continue;
    let near = 0, edge = reach;
    for (let i = 0; i < 5; i++) {
      const middle = (near + edge) / 2;
      if (ground(x + u * middle, z + v * middle) > (here + far) / 2) edge = middle;
      else near = middle;
    }
    foot = Math.max(foot, far - radius + Math.sqrt(radius * radius - edge * edge));
  }
  return foot;
}

// Sample the damped step response at 70 ms intervals. A small negative
// tail gives rebound. No integrator state survives a camera cut or sleep.
export function spring(height: number, travel: number, at: (offset: number) => number) {
  if (Math.abs(travel) < 0.01) return height;
  const step = travel * 0.07;
  return height * 0.21 + at(step) * 0.41 + at(2 * step) * 0.31 + at(3 * step) * 0.13 - at(5 * step) * 0.06;
}

// +x is forward, +y is up. At the top of the stroke the foot travels
// towards the handlebars. One crank revolution advances about 4.8 m.
export function pedalStep(metres: number) {
  return Math.floor((metres * 16) / 4.8) & 15;
}
export function pedal(step: number, side: number) {
  const phase = (-step * Math.PI) / 8;
  return { x: 0.175 * side * Math.cos(phase), y: 0.32 + 0.175 * side * Math.sin(phase) };
}
