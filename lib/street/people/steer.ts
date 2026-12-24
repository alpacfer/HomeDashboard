// Which way to put the next step: towards where somebody is going, or past what is
// in between. They look a little way ahead in several directions, and take the one
// that is clear for longest and least out of their way.
import type { ObjectState } from '@/lib/street/physics';
import { away, type Block, type Ground } from './ground';

// Somebody else on foot, and somebody taking a step.
export type Other = { x: number; z: number; vx: number; vz: number; key?: string };
export type Stepper = Other & {
  // How far from the straight way they went last.
  turned: number;
  // For how long yet they keep to one side of what they go round, and which.
  hug: number; hand: number;
  // Which end of the last thing in the way they went round: 1 is to the right.
  side: number;
  // The way they are going now.
  aimX: number; aimZ: number;
  // Whether it was something solid that stopped them, or only somebody.
  walled: boolean;
  // How far from others they keep, from middle to middle: less, for a moment, after
  // waiting for somebody to move.
  apart: number;
};

// How far they look, and the room they take: half of their shoulders and a little, or
// less when they go sideways through a gap.
const SIGHT = 2.6, BODY = 0.31, SIDEWAYS = 0.2;
// Two people pass this far apart, from middle to middle.
export const APART = 0.62;
const turns = [0, 0.28, -0.28, 0.58, -0.58, 0.92, -0.92, 1.3, -1.3, 1.75, -1.75];

// What there is beside them, gathered once for each step.
const blocks: Block[] = [];
let solid = 0, crowd = 0;
const boxes: Block[] = [];
// Whoever is near, four numbers each: x, z, vx, vz.
let others = new Float64Array(4 * 64);
// How much room each of the blocks asks for: less, if where they are going is right
// beside it, like a railing to lean on.
const rooms: number[] = [];

// How far one can go from a place along (u, w) before touching a rectangle, with
// `room` to spare on every side.
function reach(b: Block, x: number, z: number, u: number, w: number, room = BODY) {
  const dx = x - b.x, dz = z - b.z;
  const px = dx * b.c + dz * b.s, pz = dz * b.c - dx * b.s;
  const qx = u * b.c + w * b.s, qz = w * b.c - u * b.s;
  const l = b.length + room, h = b.width + room;
  const inX = l - Math.abs(px), inZ = h - Math.abs(pz);
  if (inX > 0 && inZ > 0) {
    // Too close already. Any way that leads out of it will do.
    const out = inX < inZ ? qx * Math.sign(px) : qz * Math.sign(pz);
    return out > 0.05 ? SIGHT : 0;
  }
  let start = 0, end = SIGHT;
  if (Math.abs(qx) < 1e-6) {
    if (inX <= 0) return SIGHT;
  } else {
    const a = (-l - px) / qx, c = (l - px) / qx;
    start = Math.max(start, Math.min(a, c));
    end = Math.min(end, Math.max(a, c));
  }
  if (Math.abs(qz) < 1e-6) {
    if (inZ <= 0) return SIGHT;
  } else {
    const a = (-h - pz) / qz, c = (h - pz) / qz;
    start = Math.max(start, Math.min(a, c));
    end = Math.min(end, Math.max(a, c));
  }
  return start < end ? start : SIGHT;
}

// The same for somebody else on foot, who may be moving too.
function meet(k: number, x: number, z: number, u: number, w: number, pace: number, apart: number) {
  const dx = others[k * 4] - x, dz = others[k * 4 + 1] - z, vx = u * pace - others[k * 4 + 2], vz = w * pace - others[k * 4 + 3];
  const gap = dx * dx + dz * dz - apart * apart, closing = dx * vx + dz * vz;
  if (closing <= 0) return SIGHT;
  // Shoulder to shoulder already: past them is all right, and into them is not.
  if (gap <= 0) return closing > 0.6 * pace * Math.hypot(dx, dz) ? 0.1 : 1.2;
  const speed = vx * vx + vz * vz, root = closing * closing - speed * gap;
  if (root <= 0) return SIGHT;
  return Math.max(0.1, ((closing - Math.sqrt(root)) / speed) * pace);
}

// Where everything on wheels and everybody on foot is at the start of a frame, in plain
// numbers: x, z, and how near one has to be for it to matter, squared. They are kept in
// so many kinds of object that reading a place from one is slow and leaves a number
// behind each time, which forty people who look about them would do all day long.
let spots = new Float64Array(3 * 128), onWheels = 0, onFoot = 0;
let vehiclesOf: readonly ObjectState[] | undefined, peopleOf: readonly Other[] | undefined;
// Nobody gets further than this before the next one.
const SLACK = 2, NEAR = 4;
export function survey(vehicles: readonly ObjectState[], people: readonly Other[]) {
  onWheels = vehicles.length;
  onFoot = people.length;
  const count = onWheels + onFoot;
  if (spots.length < count * 3) spots = new Float64Array(count * 6);
  for (let i = 0; i < count; i++) {
    const o = i < onWheels ? vehicles[i] : people[i - onWheels], reach = i < onWheels ? vehicles[i].radius + SIGHT : NEAR;
    spots[i * 3] = o.x;
    spots[i * 3 + 1] = o.z;
    spots[i * 3 + 2] = (reach + SLACK) ** 2;
  }
  vehiclesOf = vehicles;
  peopleOf = people;
}
const far = (i: number, x: number, z: number) => (spots[i * 3] - x) ** 2 + (spots[i * 3 + 1] - z) ** 2 > spots[i * 3 + 2];

// What there is to look out for around `p`: the block, whatever vehicle stands or
// crawls there, and everybody else on foot. A moving car is another matter: that one
// has to be waited for, or run from (lib/street/physics/notice.ts). `own` is a vehicle
// that does not count, and `self` is what they are called themselves.
export function look(p: { x: number; z: number }, ground: Ground, vehicles: readonly ObjectState[], people: readonly Other[], own?: string, self?: string) {
  solid = crowd = 0;
  const { x, z } = p, near = ground.around(x, z);
  for (let i = 0; i < near.length; i++) if (away(near[i], x, z) < SIGHT) blocks[solid++] = near[i];
  // Lists that nobody has surveyed, or that are longer since, are gone through one by one.
  const known = vehiclesOf === vehicles && peopleOf === people && onWheels === vehicles.length && onFoot === people.length;
  let used = 0;
  for (let i = 0; i < vehicles.length; i++) {
    if (known && far(i, x, z)) continue;
    const o = vehicles[i];
    if (o.kind === 'wall' || o.kind === 'pole' || o.kind === 'parked' || o.kind === 'walker' || o.key === own) continue;
    const dx = o.x - x, dz = o.z - z;
    if (dx * dx + dz * dz > (o.radius + SIGHT) ** 2 || Math.abs(o.vx) + Math.abs(o.vz) > 0.7 || o.lift) continue;
    const box = (boxes[used++] ??= { x: 0, z: 0, c: 1, s: 0, length: 0, width: 0 });
    box.x = o.x;
    box.z = o.z;
    box.c = o.c;
    box.s = o.s;
    box.length = o.length / 2 + 0.08;
    box.width = o.width / 2 + 0.08;
    blocks[solid++] = box;
  }
  if (others.length < people.length * 4) others = new Float64Array(people.length * 8);
  for (let i = 0; i < people.length; i++) {
    if (known && far(onWheels + i, x, z)) continue;
    const o = people[i], dx = o.x - x, dz = o.z - z;
    if (o === p || dx * dx + dz * dz >= NEAR * NEAR || (self !== undefined && o.key === self)) continue;
    others[crowd * 4] = o.x;
    others[crowd * 4 + 1] = o.z;
    others[crowd * 4 + 2] = o.vx;
    others[crowd * 4 + 3] = o.vz;
    crowd++;
  }
}

// How much room there is at a place that look() has just seen: nothing, or less, in a
// wall, a car or somebody else.
export function roomAt(x: number, z: number) {
  let least = SIGHT;
  for (let i = 0; i < solid; i++) least = Math.min(least, away(blocks[i], x, z));
  for (let i = 0; i < crowd; i++) least = Math.min(least, Math.hypot(others[i * 4] - x, others[i * 4 + 1] - z) - BODY);
  return least;
}

// How much further along (u, w) a point has to be so that it is not under a car, or in
// whatever else stands on the way.
export function beyond(x: number, z: number, u: number, w: number) {
  let more = 0;
  for (let k = 0; k < solid && more < 7; ) {
    if (away(blocks[k], x + u * more, z + w * more) > BODY) k++;
    else {
      more += 0.5;
      k = 0;
    }
  }
  return more < 7 ? more : 0;
}

// The direction to set out in for a point `gap` away, and how far that goes: straight
// there, or to the corner of whatever is first in between that makes the shorter way
// round. Whoever has begun to go round one end does not turn back for a little less.
export const bend = { x: 1, z: 0 };
const OUT = BODY + 0.14;
export function corner(p: Stepper, x: number, z: number, gap: number) {
  bend.x = (x - p.x) / gap;
  bend.z = (z - p.z) / gap;
  const body = Math.max(SIDEWAYS, Math.min(BODY, p.apart / 2));
  for (let k = 0; k < solid; k++) rooms[k] = gap < SIGHT ? Math.max(0.1, Math.min(body, away(blocks[k], x, z) - 0.03)) : body;
  let first = Math.min(gap, SIGHT), block: Block | undefined;
  for (let k = 0; k < solid; k++) {
    const clear = reach(blocks[k], p.x, p.z, bend.x, bend.z, rooms[k]);
    if (clear < first) {
      first = clear;
      block = blocks[k];
    }
  }
  if (!block) {
    if (gap > 1) p.side = 0;
    return gap;
  }
  const { c, s } = block, l = block.length + OUT, h = block.width + OUT;
  let least = Infinity, far = gap;
  const u = bend.x, w = bend.z;
  for (let i = 0; i < 4; i++) {
    const a = i & 1 ? l : -l, b = i & 2 ? h : -h;
    const dx = block.x + a * c - b * s - p.x, dz = block.z + a * s + b * c - p.z, d = Math.hypot(dx, dz);
    // At a corner already it is the next one that counts.
    if (d < 0.12) continue;
    if (reach(block, p.x, p.z, dx / d, dz / d, 0.12) < Math.min(SIGHT, d) - 0.02) continue;
    const hand = Math.sign(dz * u - dx * w);
    const way = d + Math.hypot(p.x + dx - x, p.z + dz - z) - (hand === p.side ? 2.4 : 0) + (p.hug > 0 && hand !== p.hand ? 6 : 0);
    if (way >= least) continue;
    least = way;
    far = d;
    bend.x = dx / d;
    bend.z = dz / d;
  }
  p.side = Math.sign(bend.z * u - bend.x * w);
  return far;
}

// The step itself: a direction, and how much of the usual pace. `free` is how far
// that way is clear, in metres.
export const way = { x: 1, z: 0, share: 1, free: 0 };
export function step(p: Stepper, u: number, w: number, pace: number, far = SIGHT) {
  const sight = Math.min(SIGHT, far + 0.1);
  let best = -Infinity, turned = 0, free = 0, walled = false;
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i], c = Math.cos(turn), s = Math.sin(turn);
    // Nobody turns back for somebody in the way: they wait a moment first.
    if (Math.abs(turn) > 1 && p.hug <= 0) break;
    const x = u * c - w * s, z = u * s + w * c;
    let clear = SIGHT;
    for (let k = 0; k < solid && clear > 0; k++) clear = Math.min(clear, reach(blocks[k], p.x, p.z, x, z, rooms[k]));
    const wall = clear;
    for (let k = 0; k < crowd && clear > 0; k++) clear = Math.min(clear, meet(k, p.x, p.z, x, z, pace, p.apart));
    // Everybody keeps to the right, if it is all the same.
    // What is behind the place they are going to does not matter.
    clear = Math.min(clear, sight);
    let worth = clear / sight - 0.27 * Math.abs(turn) - 0.14 * (1 - x * p.aimX - z * p.aimZ) + (turn > 0 ? 0.03 : 0);
    if (p.hug > 0) worth += turn * p.hand > 0 ? 0.25 : turn ? -0.25 : 0;
    if (worth <= best) continue;
    best = worth;
    turned = turn;
    free = clear;
    walled = wall < 0.4;
    way.x = x;
    way.z = z;
  }
  p.turned = turned;
  way.free = free;
  p.walled = walled;
  // Where there is no room for a step they stand, and do not mark time.
  way.share = free < 0.16 ? 0 : Math.max(0.25, Math.min(1, free / Math.min(0.7, sight)));
  return way;
}
// Whether anything solid or anybody is within `room` of a place.
export function taken(x: number, z: number, room: number, ground: Ground, people: readonly Other[], but?: Other) {
  const near = ground.around(x, z);
  for (let i = 0; i < near.length; i++) if (away(near[i], x, z) < room - 0.3) return true;
  for (let i = 0; i < people.length; i++) {
    const o = people[i];
    if (o !== but && (o.x - x) ** 2 + (o.z - z) ** 2 < room * room) return true;
  }
  return false;
}
