// What is written down of a job for as long as it lasts, and who does it. Every
// record starts with all its fields, those that are not known yet among them, so
// that the code that reads them thirty times a second meets one shape.
import { createBody, createRide, type Body, type Driver } from '@/lib/street/physics';
import type { Pose } from '@/lib/street/traffic';
import { nearestLane, routeTo, type Route } from './routes';

export type Service = 'police' | 'ambulance' | 'tow';
export type Load = Pose & { key: string; paint?: number; service?: Service };
export type Pickup = { load: Load; altitude: number; approach: number; loaded?: number };
export type Cleanup = { load: Load; worker: Body; home: Pose; since: number; carried?: number };
export type Incident = {
  car: Body;
  // Whose car it is, if somebody drove it themselves, and where it came to grief.
  driver?: Driver;
  from: Pose;
  since: number;
  severe: boolean;
  mechanic?: Body;
  home?: Pose;
  work: number;
  stalled: number;
  best: number;
  towAttempt?: boolean;
  assistUntil?: number;
  pushTime?: number;
  repairDelay?: number;
  route?: Route;
  lane: number;
};
export type Call = Route & {
  role: Service;
  key: string;
  target: string;
  started: number;
  phase: 'respond' | 'attend' | 'leave';
  point: Pose;
  // The unit of this frame, and the one of the frame before, which is the next.
  unit: Body;
  spare: Body;
  lane: number;
  steerTo: number;
  progress: number;
  speed: number;
  work: number;
  stalled: number;
  best: number;
  changeAfter: number;
  wreck?: Body;
  loaded?: number;
  medic?: Body;
  returning?: boolean;
  side?: number;
};

// Somebody on foot who belongs to the services.
export function helper(key: string, at: Pose, length: number, width: number, ownerOf?: string) {
  const body = createBody(key, 'walker', length, width);
  body.x = at.x;
  body.z = at.z;
  body.angle = at.angle;
  body.ownerOf = ownerOf;
  body.led = true;
  return body;
}
// A car that lasts longer than a frame, with wheels of its own.
function vehicle(key: string, at: Pose, length: number, width: number, paint: number) {
  const body = createBody(key, 'car', length, width);
  body.x = at.x;
  body.z = at.z;
  body.angle = at.angle;
  body.paint = paint;
  body.style = 'steady';
  body.ride = createRide();
  return body;
}

// A car that has left its schedule, `damage` being the speed of what hit it.
export function createIncident(body: Body, t: number, damage: number): Incident {
  const route = routeTo(body);
  const car = vehicle(body.key, body, body.length, body.width, body.paint ?? 0);
  car.disabled = damage > 0;
  car.cruise = 8;
  car.ride!.speed = damage ? 0 : body.ride?.speed ?? 0;
  return {
    car, driver: body.driver, from: { x: body.x, z: body.z, angle: body.angle }, since: t, severe: damage > 9.5, mechanic: undefined, home: undefined, work: 0, stalled: 0, best: -Infinity,
    towAttempt: undefined, assistUntil: undefined, pushTime: undefined, repairDelay: undefined,
    route, lane: nearestLane(route, car),
  };
}

// A unit on its way to `target`, from `p` on.
export function createCall(
  role: Service, { road, dir }: Route, target: Body, point: Pose, t: number, p: Pose, progress: number, lane: number,
): Call {
  const key = role + ':' + t, speed = role === 'tow' ? 12 : 18, police = role === 'police';
  const create = () => vehicle(key, p, police ? 4.24 : 6.25, police ? 1.86 : 2.36, police ? 14 : 15);
  const unit = create(), spare = create();
  unit.service = role;
  unit.urgent = true;
  unit.cruise = unit.ride!.speed = speed;
  unit.ride!.distance = progress;
  return {
    road, dir, role, key, target: target.key, started: t, phase: 'respond', point, unit, spare, lane, steerTo: lane,
    progress, speed, work: 0, stalled: 0, best: -Infinity, changeAfter: t, wreck: role === 'tow' ? target : undefined,
    loaded: undefined, medic: undefined, returning: undefined, side: undefined,
  };
}
