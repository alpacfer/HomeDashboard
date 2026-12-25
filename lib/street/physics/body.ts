// The road users and things of the simulation, and the record it keeps of each.
import type { Pose } from '@/lib/street/traffic';
import type { Service } from './cars/duty';
import type { Ride } from '@/lib/street/chassis';
import type { Driver } from './cars/driver';
import type { Cyclist } from './bikes/rider';

export type Kind = 'car' | 'parked' | 'bus' | 'walker' | 'bike' | 'pole' | 'wall';
export type Body = Pose & {
  key: string;
  kind: Kind;
  length: number;
  width: number;
  style?: string;
  intent?: 'pass' | 'yield' | 'observe' | 'hurry' | 'chat' | 'sidestep' | 'reverse' | 'bypass';
  ownerOf?: string;
  ride?: Ride;
  paint?: number;
  pitch?: number;
  roll?: number;
  pivot?: number;
  reaction?: 'brake' | 'dodge' | 'watch' | 'impact';
  shock?: number;
  impactSpeed?: number;
  lift?: number;
  incline?: number;
  broken?: boolean;
  circuit?: number;
  service?: Service;
  urgent?: boolean;
  pursuit?: string;
  disabled?: boolean;
  // Somebody whose next step starts from wherever they are, as a crew's does.
  led?: boolean;
  // Somebody who sees for themselves what stands in the way (lib/street/people/steer.ts).
  // Only what comes driving is left to the physics.
  minded?: boolean;
  // Exactly where their own mind has them: in a doorway, on a bench, on the step of a bus.
  guided?: boolean;
  // On a way that was planned round all that stands beside it.
  planned?: boolean;
  // Waiting at a stop line, or in the queue behind it.
  queued?: boolean;
  // A driver with a foot on the brake, for the lights at the back.
  braking?: boolean;
  // Somebody who drives this car themselves, instead of being moved by a timetable.
  driver?: Driver;
  // And somebody who rides this bicycle, or has left it here.
  cyclist?: Cyclist;
  // Which way it says that it is going, -1 being left and 1 right.
  signal?: -1 | 0 | 1;
  // How far somebody on foot has walked, in metres, and nothing while they stand.
  walked?: number;
};
type State = Pose & {
  // Where its journey has it, and the way that faces.
  goal: Pose;
  goalC: number;
  goalS: number;
  vx: number;
  vz: number;
  yaw: number;
  alarm: number;
  shock: number;
  yielding: number;
  kickX: number;
  kickZ: number;
  spin: number;
};
// One hidden class for all of these: every field is there from the start, given
// its first value by `createState` in ./state and nowhere added later, and
// what the sweep reads of a body is copied in once a frame. When bodies came in
// about twenty shapes, reading a coordinate through a site that had seen more
// than four allocated it. That was 2 MB of garbage a frame. They have one shape
// now too, which is that of `createActor` in ./cast.
export type ObjectState = State & {
  body: Body;
  key: string;
  kind: Kind;
  length: number;
  width: number;
  ownerOf?: string;
  urgent: boolean;
  disabled: boolean;
  // A wall or post at rest. Nothing about it changes until it is hit.
  still: boolean;
  // The low end of its extent along x, by which the sweep is ordered.
  edge: number;
  order: number;
  frame: number;
  lift: number;
  incline: number;
  brokenUntil: number;
  trapped: number;
  // Whether it waits at a stop line, or behind somebody who does.
  waits: boolean;
  // How hard it pulls, or brakes if that is under 0.
  thrust: number;
  dodgeSide: number;
  dodgeHold: number;
  nerve: number;
  delay: number;
  fear: number;
  thinkAt: number;
  retry: number;
  watch: number;
  social: number;
  sidestep: number;
  c: number;
  s: number;
  radius: number;
  spanX: number;
  spanZ: number;
  massInv: number;
  // How easily it is turned round by a blow, where that is worked out. Otherwise 0.
  turnInv: number;
  driver?: Driver;
  cyclist?: Cyclist;
  dx: number;
  dz: number;
  risk: number;
  // On foot: where the journey would take them if nobody were in the way, whether
  // that is anywhere, and how far they have come. `detour` is round what stands
  // there, by the way that `avoid` points, and `leap` how long a jump aside still lasts.
  wishX: number;
  wishZ: number;
  going: boolean;
  striding: boolean;
  walked: number;
  detour: boolean;
  leap: number;
  led: boolean;
  minded: boolean;
  guided: boolean;
  // Frames since it came, up to two. Its journey has no speed before the second.
  known: number;
  avoidX: number;
  avoidZ: number;
  gaze?: number;
  left: boolean;
  right: boolean;
  // Whether the camera sees it, or did a moment ago (./watch); when it did last, and
  // whether it sits out this frame because it is the turn of others.
  watched: boolean;
  seen: number;
  rests: boolean;
  // When its last turn was, on which frames the next ones are, and whether whoever moves it
  // on foot asks for them. Drivers and riders always do.
  turned: number;
  slot: number;
  turns: boolean;
  // For how many seconds yet it may be a step behind whoever moves it, for having had steps
  // that nobody saw.
  late: number;
  // How high the ground was where it had its last turn.
  floor: number;
};
export type Impact = { angle: number; x: number; z: number; speed: number; time: number; a: string; b: string };
// Ground without a kerb anywhere, for a street that has no block.
export const level: (x: number, z: number) => number = () => 0;
// What holds for everybody in the step that is being taken. `StreetPhysics.step`
// fills it in first and nothing is read from it afterwards. One place for all of
// them, because a number handed to a function on every call is allocated.
export const now = {
  time: 0,
  // Seconds since the last step, and what is left of a shock after them.
  dt: 0,
  decay: 1,
  // How far a wheel comes round to where it is turned, and what is left of a spin.
  answer: 0,
  settle: 1,
  // How well tyres hold: 1 when it is dry.
  grip: 1,
  // How high the ground is, for those with wheels.
  surface: level,
};
// The same for somebody who has had no turn for so many seconds.
export function span(dt: number) {
  if (dt === now.dt) return;
  now.dt = dt;
  now.decay = Math.exp(-dt * 1.8);
  now.answer = 1 - Math.exp(-7 * dt);
  now.settle = Math.exp(-4 * dt);
}
export const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

// How far a footprint reaches along a direction, from its centre.
export function extent(o: ObjectState, x: number, z: number) {
  return (Math.abs(o.c * x + o.s * z) * o.length + Math.abs(o.s * x - o.c * z) * o.width) * 0.5;
}
