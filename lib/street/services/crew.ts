// Those who come to help, on foot: whoever looks under their own bonnet, the medic, the
// officer and the mechanic. Nobody comes from nowhere. They get out of the door of a
// vehicle, find their way round cars and people as everybody does (lib/street/people),
// and get back in when they are done.
import type { Style } from '@/lib/street/chassis';
import { createBody, type Driver } from '@/lib/street/physics';
import { APART, carryOn, face, headFor, lead, look, roomAt, type Around, type Walker } from '@/lib/street/people';
import { localPose } from '@/lib/street/platform';
import type { Pose } from '@/lib/street/traffic';

const SEATED = 0, OUT = 1, AFOOT = 2, IN = 3, BESIDE = 4;
// What their hands do.
export const DOES = { nothing: 0, work: 1 } as const;

// A vehicle as it stands on the road, for those who have to do with it on foot. `seat`
// is how far ahead of its middle somebody gets in, and `speed` how fast it goes.
export type Vehicle = Pose & { key: string; length: number; width: number; speed: number; seat: number };
// Where the front seats are in each body, behind the hinge of the door. The one beside
// them is as far ahead.
const seats: Record<Style, number> = {
  city: 0.14, hatch: 0.16, saloon: 0.18, estate: 0.12, crossover: 0.2, suv: 0.12, coupe: 0.12, carrier: 0.3, electric: 0.28, classic: 0,
  beetle: -0.04, van: 0.56, pickup: 0.46, lorry: 1.9, police: 0.24, freight: 3.3, ambulance: 1.2, patrol: 0.66, tow: 1.96, crane: 2.18,
};
export const seatOf = (style: Style) => seats[style];
// That of a driver. The next call writes over it.
const print: Vehicle = { x: 0, z: 0, angle: 0, key: '', length: 0, width: 0, speed: 0, seat: 0 };
export function vehicleOf({ state, make, key, speed }: Driver) {
  print.x = state!.x;
  print.z = state!.z;
  print.angle = state!.angle;
  print.key = key;
  print.length = make.length;
  print.width = make.width;
  print.speed = speed;
  print.seat = seats[make.style];
  return print;
}

export type Hand = Walker & {
  state: number;
  // How far out of the seat, from 0 to 1, and how far their door is open.
  out: number;
  door: number;
  // Which door: 1 is on the right. And which way they look when they stand.
  by: number;
  facing: number;
  // Whether they are where they were going, and what they do there.
  there: boolean;
  does: number;
  // Which of the places to work at they have chosen, and how often they got stuck on
  // the way there.
  spot: number;
  tries: number;
  // Where that is, for whoever keeps to it once they have chosen.
  goal: Pose;
  // How near they have come to the place they are walking to, how long ago that was,
  // and where it is.
  near: number;
  idle: number;
  toX: number;
  toZ: number;
  // For how long they have been trying to get back to their seat.
  late: number;
  // Which of those who do the same work they are, to look at.
  who: number;
};

export function createHand(key: string, owner: string, who = 0): Hand {
  const body = createBody(key, 'walker', 0.46, 0.52);
  body.ownerOf = owner;
  body.led = body.minded = true;
  return {
    body, state: SEATED, out: 0, door: 0, by: -1, facing: 0, there: false, does: DOES.nothing, spot: 0, tries: 0, goal: { x: 0, z: 0, angle: 0 }, near: Infinity, idle: 0, toX: 0, toZ: 0, late: 0, who,
    x: 0, z: 0, vx: 0, vz: 0, turned: 0, hug: 0, hand: 1, side: 0, aimX: 1, aimZ: 0, walled: false, apart: APART,
    speed: 0, thinkAt: 0, turnAt: 0, stuck: 0,
  };
}
export const seated = (h: Hand) => h.state === SEATED;
// Whether they are out in the street, and not in a door.
export const afoot = (h: Hand) => h.state === AFOOT;
// How far they bend down, in metres, on the way through the door.
export const stoop = (h: Hand) => 0.62 * (1 - h.out);

const spot: Pose = { x: 0, z: 0, angle: 0 };
// Beside the door, or partly in it: `out` is how far.
function atDoor(vehicle: Vehicle, by: number, out = 1) {
  return localPose(vehicle, vehicle.seat, by * (vehicle.width / 2 - 0.2 + 0.66 * out), by > 0 ? Math.PI / 2 : -Math.PI / 2, spot);
}

const open = ({ x, z }: Pose, own: Vehicle, h: Hand, scene: Around) => {
  look(spot, scene.ground, scene.vehicles, scene.crowd, own.key, h.body.key);
  return roomAt(x, z) > 0.26;
};
// Whether somebody can step out at a place: there is room, and nothing comes by.
function safe({ x, z }: Pose, own: Vehicle, scene: Around) {
  look(spot, scene.ground, scene.vehicles, scene.crowd, own.key);
  if (roomAt(x, z) < 0.3) return false;
  for (let i = 0; i < scene.vehicles.length; i++) {
    const o = scene.vehicles[i], speed = o.vx * o.vx + o.vz * o.vz;
    if (speed < 1 || o.key === own.key) continue;
    const dx = x - o.x, dz = z - o.z, t = (dx * o.vx + dz * o.vz) / speed;
    if (t > -0.3 && t < 2.6 && (dx - o.vx * t) ** 2 + (dz - o.vz * t) ** 2 < (o.width / 2 + 0.75) ** 2) return false;
  }
  return true;
}

// How fast they walk, and how long it takes to get out, in metres and seconds.
const PACE = 1.55, DOOR = 0.9;
const swing = (h: Hand, open: boolean, dt: number) => {
  h.door = Math.max(0, Math.min(1, h.door + (open ? 3.2 : -2.4) * dt));
};

// One frame of somebody's work: out of their vehicle and to `goal`, or back to their
// seat if there is none. Returns whether they are there.
export function tend(h: Hand, vehicle: Vehicle, goal: Pose | undefined, scene: Around) {
  const { dt } = scene, { body } = h;
  body.pitch = body.roll = body.pivot = undefined;
  if (h.state === SEATED) {
    swing(h, false, dt);
    if (!goal) return true;
    // Not before it stands still.
    if (Math.abs(vehicle.speed) > 0.3) return false;
    // By the driver's door, or by the other if there is no getting out of that one.
    h.by = safe(atDoor(vehicle, -1), vehicle, scene) ? -1 : safe(atDoor(vehicle, 1), vehicle, scene) ? 1 : 0;
    if (!h.by || !dt) return false;
    h.state = OUT;
    h.out = h.tries = h.late = h.stuck = h.hug = 0;
    h.there = false;
  }
  if (h.state === OUT || h.state === IN) {
    const out = h.state === OUT;
    swing(h, true, dt);
    if (h.door > 0.5) h.out = Math.max(0, Math.min(1, h.out + ((out ? 1 : -1) * dt) / DOOR));
    const { x, z, angle } = atDoor(vehicle, h.by, h.out);
    h.x = x;
    h.z = z;
    if (out) h.facing = angle;
    else face(h, angle + Math.PI, dt);
    h.speed = 0;
    h.state = out ? (h.out < 1 ? OUT : AFOOT) : h.out > 0 ? IN : SEATED;
    show(h, true, dt);
    return h.state === SEATED && !goal;
  }
  if (h.state === BESIDE) {
    // Close to the door, and round to it.
    const door = atDoor(vehicle, h.by);
    swing(h, true, dt);
    if (lead(h, door.x, door.z, 0.5, dt, door.angle + Math.PI) && h.door > 0.9) h.state = IN;
    show(h, true, dt);
    return false;
  }
  // Where the last step has really taken them.
  if (!body.guided) {
    if (dt) {
      h.vx = (body.x - h.x) / dt;
      h.vz = (body.z - h.z) / dt;
    }
    h.x = body.x;
    h.z = body.z;
  }
  if (h.hug > 0) h.hug -= dt;
  if (!goal) {
    h.there = false;
    // The nearer door, unless there is no room beside it or no getting to it.
    if (!h.late || h.tries > 2) {
      const side = (h.z - vehicle.z) * Math.cos(vehicle.angle) - (h.x - vehicle.x) * Math.sin(vehicle.angle) > 0 ? 1 : -1;
      const first = h.late ? -h.by : side;
      h.by = open(atDoor(vehicle, first), vehicle, h, scene) || !open(atDoor(vehicle, -first), vehicle, h, scene) ? first : -first;
      h.tries = 0;
    }
    h.late += dt;
    const door = atDoor(vehicle, h.by);
    swing(h, Math.hypot(door.x - h.x, door.z - h.z) < 1.3, dt);
    // After a while there is nothing for it but to climb over whatever is in between.
    const past = h.late > 25, near = past ? lead(h, door.x, door.z, 0.9, dt) : walk(h, door, scene) < 0.3;
    if (near) h.state = BESIDE;
    show(h, past, dt);
    return false;
  }
  swing(h, false, dt);
  h.late = 0;
  const gap = walk(h, goal, scene);
  h.there = gap < (h.there ? 0.55 : 0.3);
  if (h.there) {
    h.speed = h.stuck = h.tries = 0;
    h.facing = goal.angle;
  }
  show(h, false, dt);
  return h.there;
}

// A step on the way. Whoever gets stuck tries round the other side, and sooner than
// somebody out for a walk would.
function walk(h: Hand, to: Pose, scene: Around) {
  const gap = headFor(h, to.x, to.z, PACE, scene);
  if (Math.abs(to.x - h.toX) + Math.abs(to.z - h.toZ) > 0.6) {
    h.toX = to.x;
    h.toZ = to.z;
    h.near = Infinity;
  }
  if (gap < h.near - 0.25) {
    h.near = gap;
    h.idle = 0;
  } else h.idle += scene.dt;
  // Going to and fro is no better than standing still. It takes a while to get round
  // a long car, though.
  if (h.stuck > 1.1 || h.idle > 4) {
    h.stuck = h.idle = 0;
    h.near = Infinity;
    h.tries++;
    h.hand = h.tries === 1 ? (h.turned > 0 ? -1 : 1) : -h.hand;
    h.hug = 1.5;
  }
  h.apart = h.tries ? 0.4 : APART;
  return gap;
}

function show(h: Hand, guided: boolean, dt: number) {
  const { body } = h, moves = !guided && h.speed > 0;
  if (guided && !body.guided && dt && h.state !== OUT && h.state !== AFOOT) {
    h.facing = body.angle;
    carryOn(h, dt);
  }
  body.guided = guided;
  body.x = h.x + (moves ? h.aimX * h.speed * dt : 0);
  body.z = h.z + (moves ? h.aimZ * h.speed * dt : 0);
  body.angle = moves ? (h.facing = Math.atan2(h.aimZ, h.aimX)) : h.facing;
  if (!guided) return;
  h.aimX = Math.cos(h.facing);
  h.aimZ = Math.sin(h.facing);
  h.thinkAt = 0;
}

// The places to work on a car: at the bonnet, over the wing on their own side of it, or
// at the boot. `out` is filled in with the one somebody has chosen, or with the next
// that has room.
export function workplace(h: Hand, car: Vehicle, scene: Around, out: Pose) {
  const chooses = !h.there && (h.state === SEATED || h.tries > 1);
  if (h.tries > 1) {
    h.tries = 0;
    h.spot++;
  }
  for (let i = 0; i < 3; i++) {
    const place = (h.spot + i) % 3, end = car.length / 2, side = h.by || -1;
    if (place === 1) localPose(car, end - 0.75, side * (car.width / 2 + 0.44), -side * Math.PI / 2, out);
    else localPose(car, place ? -end - 0.46 : end + 0.46, 0, place ? 0 : Math.PI, out);
    if (!chooses) break;
    look(out, scene.ground, scene.vehicles, scene.crowd, car.key, h.body.key);
    // Between two bumpers there has to be room to get in as well.
    if (roomAt(out.x, out.z) < 0.4) continue;
    h.spot = place;
    break;
  }
  return out;
}
