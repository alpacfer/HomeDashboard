// Where the things that move are now, from where she is: the bus and what
// rides on it, what comes at her, and the hatchling that follows her. So they
// are where they should be however fast the frames come, and in a test. Where
// an obstacle of the bag is, is beside that obstacle.

import { HATCH_PAUSE, HATCH_REVEAL, PET_TRAIL, petLag, type PetPose } from '@/lib/level/pets';
import { LATE_ARRIVE, LATE_AWAY, LATE_DRIVE_IN, LATE_WAIT } from './bus';
import { smoothStep } from './numbers';
import { RACK } from './roof';
import { BASE, BUS_RIDE_AT, STEP_SECONDS } from './sizes';
import type { Level } from './state';
import type { BusProp, Of, Thing } from './types';

// ---------- what she rides ----------

// Where a ridden thing is: under her until it reaches the end of its run.
export function riddenX(l: Level, prop: { x0: number; x1: number }, rideAt: number) {
  return Math.max(prop.x0, Math.min(prop.x1, l.x - rideAt));
}
export const RIDE_AT = { bus: BUS_RIDE_AT, raft: 18, boat: 12 } as const;

// How far short of its stop a late bus still is: all the way off the screen
// until she is at the stop, then driving in and slowing, and there.
export function busLag(l: Level, bus: BusProp) {
  if (bus.waitX === null || l.x > bus.waitX || (l.x === bus.waitX && l.holdLeft <= 0)) return 0;
  // Before she is at the stop it is nowhere near: not drawn, and nothing on its roof is met.
  if (l.x < bus.waitX) return LATE_AWAY;
  const left = Math.max(0, l.holdLeft - LATE_WAIT * (1 - LATE_ARRIVE)) / (LATE_WAIT * LATE_ARRIVE);
  return Math.round(LATE_DRIVE_IN * left * left);
}
// Where a bus is now, along the road.
export function busX(l: Level, bus: BusProp) {
  return riddenX(l, bus, BUS_RIDE_AT) - busLag(l, bus);
}

// ---------- what comes at her ----------

// Where a thing is drawn now: on its bus, coming at her, or where it stands.
export function thingX(l: Level, t: Thing) {
  if (t.carried && t.rush) return busX(l, t.carried) + slidOf(l, t);
  if (t.carried) return t.x - t.carried.x1 + busX(l, t.carried);
  if (!t.rush) return t.x;
  return t.x + Math.min(t.reach, (t.x - l.x) * t.rush);
}
// How far along its bus a sliding thing is: on the rack at the front until
// she is near, then sliding at her so as to pass under the middle of her
// vault, and on off the back.
export function slidOf(l: Level, t: Thing) {
  return Math.min(RACK, BUS_RIDE_AT + (t.x - l.x) * (1 + t.rush));
}
// How far a drone's parcel still is above the rack: lowered as she comes.
export const DRONE_LOWER = 44;
// How far above its line a swooping flyer is: high far off, on the line near
// her. And a parcel, how far it still hangs under its drone.
export function thingLift(l: Level, t: Thing) {
  if (t.drone) return Math.min(DRONE_LOWER, Math.max(0, BUS_RIDE_AT + (t.x - l.x) * (1 + t.rush) - RACK) * 0.6);
  if (!t.swoop) return 0;
  return Math.min(70, Math.max(0, Math.abs(thingX(l, t) - l.x) - 28) * t.swoop);
}

// ---------- the hatchling ----------

// Record the route the fox actually took through a gap, over a wall or under
// a roof, without stepping either runner twice or allocating per frame.
export function recordPetTrail(l: Level) {
  const offset = (l.petTrailAt++ % PET_TRAIL) * 3;
  l.petTrail[offset] = l.travel;
  l.petTrail[offset + 1] = l.y;
  l.petTrail[offset + 2] = l.pose === 'climb' ? 3 : l.pose === 'dash' || l.pose === 'slide' || l.pose === 'duck' ? 2 : l.airborne ? 1 : 0;
  for (const prop of l.props) {
    if (prop.kind !== 'pet-shelter' || prop.encounter.settledAt !== undefined || l.x < prop.x - 4) continue;
    const lag = petLag(prop.encounter.pet);
    const behind = l.travel - l.petTrail[((l.petTrailAt - 1 - lag + PET_TRAIL) % PET_TRAIL) * 3];
    if (l.x - behind >= prop.x - 4) prop.encounter.settledAt = l.time;
  }
}

const PET_POSES: readonly PetPose[] = ['walk', 'air', 'low', 'climb'];

/** The baby emerges at the shell, follows recorded footing, then stays in its hut. */
export function petPosition(l: Level, prop: Of<'pet-nest' | 'pet-shelter'>) {
  const { encounter } = prop;
  if (encounter.hatchedAt === null) return null;
  const offset = ((l.petTrailAt - 1 - petLag(encounter.pet) + PET_TRAIL) % PET_TRAIL) * 3;
  const x = l.x - (l.travel - l.petTrail[offset]);
  if (prop.kind === 'pet-shelter') {
    if (x < prop.x - 4) return null;
    const pose: PetPose = (l.time - (encounter.settledAt ?? l.time)) % 4 < 0.9 ? 'peek' : 'sleep';
    return { x: prop.x, y: BASE - 1, pose };
  }
  if (x >= prop.x + prop.toShelter - 4) return null;
  const age = l.time - encounter.hatchedAt;
  if (age < HATCH_REVEAL) return null;
  // The newborn peeks out at the nest lip, hops back clear of the fox,
  // then catches the recorded trail as it begins to move again.
  if (x <= prop.x) {
    const sinceReveal = age - HATCH_REVEAL, retreat = 0.22;
    const runup = HATCH_PAUSE + (petLag(encounter.pet) - 1) * STEP_SECONDS - HATCH_REVEAL;
    const rise = Math.min(1, sinceReveal / retreat);
    const follow = Math.min(1, Math.max(0, (sinceReveal - retreat) / (runup - retreat)));
    const hop = encounter.pet === 'lantern-bat' ? 12 : 7;
    const drift = sinceReveal < retreat ? 7 + 16 * Math.sin(rise * Math.PI / 2) : 23 * (1 - follow) ** 2;
    const lift = Math.round(sinceReveal < retreat ? 3 + hop * Math.sin(rise * Math.PI / 2) : (3 + hop) * (1 - follow) ** 2);
    return { x: prop.x - Math.round(drift), y: BASE - lift, pose: (sinceReveal < 0.13 ? 'peek' : 'air') as PetPose };
  }
  const left = prop.x + prop.toShelter - x;
  if (left < 22) {
    const p = smoothStep((22 - left) / 18);
    return { x: x + 4 * p, y: BASE - Math.round(p), settle: p, pose: (p > 0.78 ? 'low' : 'walk') as PetPose };
  }
  return { x, y: l.petTrail[offset + 1], pose: PET_POSES[l.petTrail[offset + 2]] };
}
