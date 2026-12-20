import type { Pose } from './street-traffic';

export function chassis(paint: number) {
  const compact = paint % 5 === 2 && paint < 16;
  return {
    rear: compact ? 1 : 1.34,
    front: compact ? 1.15 : 1.41,
    radius: compact ? 0.31 : paint % 5 === 4 && paint !== 14 ? 0.39 : 0.35,
    track: 0.82,
  };
}
export type Ride = { speed: number; distance: number; curvature: number; pitch: number; roll: number };
type Position = Pick<Pose, 'x' | 'z'>;
const limit = (x: number, max: number) => Math.max(-max, Math.min(max, x));

// The tangent belongs to the rear axle. The centre swings out from it,
// including when backing up. Sample over a tyre diameter to round joints.
export function drivePose(
  paint: number,
  path: (s: number) => Position,
  distance: number,
  speed: number,
  acceleration: number,
  bicycle = false,
) {
  const rear = bicycle ? 0.54 : chassis(paint).rear;
  const s = distance - rear;
  const a = path(s - 0.55),
    p = path(s),
    b = path(s + 0.55);
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const angle = Math.atan2(dz, dx);
  const length = Math.hypot(dx, dz);
  const curvature = limit(
    (4 * (dx * (a.z + b.z - 2 * p.z) - dz * (a.x + b.x - 2 * p.x))) / Math.max(0.001, length ** 3),
    bicycle ? 0.58 : 0.32,
  );
  const softness = paint % 5 === 3 ? 0.74 : paint === 15 || paint % 5 === 4 ? 1.16 : 1;
  const ride: Ride = {
    speed,
    distance,
    curvature,
    pitch: limit(acceleration * 0.009 * softness, 0.055),
    roll: bicycle
      ? -limit(Math.atan((speed * speed * curvature) / 9.81), 0.32)
      : limit(speed * speed * curvature * 0.015 * softness, 0.085),
  };
  return { x: p.x + rear * Math.cos(angle), z: p.z + rear * Math.sin(angle), angle, ride };
}

// Both wheels point along circles about the same instantaneous turn centre.
export function steer(ride: Ride, wheelbase: number, lateral: number) {
  return Math.atan2(wheelbase * ride.curvature, 1 - lateral * ride.curvature);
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
