// What is written down of a job for as long as it lasts, and who does it. Every
// record starts with all its fields, those that are not known yet among them, so
// that the code that reads them thirty times a second meets one shape.
import type { Driver } from '@/lib/street/physics';
import type { Service } from '@/lib/street/physics/cars/duty';
import type { Pose } from '@/lib/street/traffic';
import type { Hand } from './crew';

export type { Service };
export type Load = Pose & { key: string };

// A car that does not go, and its driver, who has got out to see about it.
export type Job = ReturnType<typeof createJob>;
export const createJob = (car: Driver, since: number, severe: boolean, needs: number) => ({
  car, since, severe,
  // How long they have been at it, and how long it takes.
  work: 0, needs,
  hand: undefined as Hand | undefined,
  // Whether they are done and on their way back to the door, and whether they go with
  // the truck.
  done: false, leaving: false,
  // Whether they know where at the kerb they are going to wait.
  settled: false,
  // Whether it stands somewhere that no road leads on from.
  stranded: false,
  // The next time that somebody is sent for, and until when they expect a medic.
  asks: since + 4, medic: -Infinity,
});

// A unit under way: to somebody, at their side, or home again.
export type Call = ReturnType<typeof createCall>;
export const createCall = (unit: Driver, role: Service, target: Driver | undefined, at: Pose, since: number) => ({
  key: unit.key, unit, role, target, since,
  phase: 'respond' as 'respond' | 'attend' | 'leave',
  // Where it happened, and for how long it has been attended to.
  x: at.x, z: at.z, work: 0, arrived: 0,
  // How far along the unit's way that is, to look for it from there.
  near: 0,
  // Whoever is hurt, by name, if it is somebody on foot.
  patient: undefined as string | undefined,
  // Whoever has got out of it, and whether they are on their way back.
  crew: undefined as Hand | undefined, returning: false,
  // The car on the bed, by its paint, how far up it is, and where it was when it left
  // the ground, as seen from the truck.
  loaded: undefined as number | undefined, up: 0, from: { x: 0, z: 0, angle: 0 },
});
