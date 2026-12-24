// The ways onto a bus and off it. Each is an entry of WAYS_ON or WAYS_OFF: how
// often it comes up, the road it needs, and what it lays down with the moves
// over it. A new one is an entry there and its name in the list above it.

import { pick, smoothStep } from './numbers';
import { climb, ground, jump, offEdge, spring, SPRING_HEIGHT, timed } from './pieces';
import { BASE, HERO_TALL, HUD_HEIGHT } from './sizes';
import type { Level } from './state';
import type { BusProp, Of } from './types';

export type BoardingProp =
  // Ways onto a bus: a lamp post with a wire from its top (`y`) to the roof,
  // shop awnings bounced off, and a flying saucer that drops her from `y`.
  | { kind: 'pylon'; x: number; y: number }
  | { kind: 'wire'; x: number; w: number; y0: number; y1: number; bus: BusProp | null }
  | { kind: 'awning'; x: number; y: number; skin: number }
  | { kind: 'saucer'; x: number; y: number }
  // A way off: a lorry coming the other way, whose tarp at `y` she bounces off.
  | { kind: 'truck'; x: number; y: number; rush: number; reach: number; skin: number };

// ---------- on ----------

// The ways onto a bus, by name, so a wish can ask for one.
export const ENTRIES = ['spring', 'stairs', 'zip', 'awning', 'saucer'] as const;
// The bus she is getting onto: its back is at `x0` and its roof at `top`, which
// is so many `steps` of crates up, or so many `awnings`.
type Back = { x0: number; top: number; steps: number; awnings: number };
type WayOn = { often: number; road: (steps: number, awnings: number) => number; lay: (l: Level, bus: Back) => number };

// How long she is in the saucer, and how high under it she is let go.
export const SAUCER_SECONDS = 1.6;
const SAUCER_DROP = 46;
export const BEAM_CARRY = 30, BEAM_TRAVEL = 54;
// Where along the bus the zip wire's mast stands.
export const ZIP_MAST = 8;

// Onto the roof of a bus whose back is at `x0`: sprung at and climbed, up a
// stair of crates, down a wire from a lamp post, off one or two awnings, or
// beamed up into a flying saucer and dropped on it. Returns the seconds it
// takes over running the same ground.
export const WAYS_ON: Record<typeof ENTRIES[number], WayOn> = {
  spring: { often: 3, road: () => 70, lay: (l, { x0 }) => {
    spring(l, x0 - 36, BASE);
    return climb(l, x0 - 36, x0);
  } },
  // Crates stacked into steps no higher than she hops, the last level with the roof.
  stairs: { often: 2, road: steps => 40 + steps * 14, lay: (l, { x0, top, steps }) => {
    const rise = (BASE - top) / steps;
    let below = BASE;
    for (let i = 0; i < steps; i++) {
      const edge = x0 - 14 * (steps - i), stepTop = i === steps - 1 ? top : Math.round(BASE - rise * (i + 1));
      ground(l, edge, 14, stepTop, 'crate');
      l.jumps.push(jump(edge - 8, edge + 6, Math.round((below - stepTop) * 0.6) + 6));
      below = stepTop;
    }
    return 0;
  } },
  // A spring to the top of a lamp post, down a wire from a mast on it to a
  // mast on the back of the bus, and a hop off the wire onto the roof.
  zip: { often: 2, road: () => 136, lay: (l, { x0, top }) => {
    const lamp = x0 - 50, perch = Math.max(HUD_HEIGHT + 34, top - 16), off = x0 + ZIP_MAST - 2, hanging = top - 4;
    spring(l, lamp - 40, BASE);
    ground(l, lamp - 4, 8, perch, 'road', { hidden: true });
    l.props.push({ kind: 'pylon', x: lamp, y: perch }, { kind: 'wire', x: lamp, w: off - lamp, y0: perch, y1: hanging, bus: null });
    const rise = BASE - SPRING_HEIGHT - perch;
    l.jumps.push(jump(lamp - 40, lamp, Math.round(rise * 0.35) + 4), { ...jump(lamp, off, 0, 'hang'), to: hanging }, { ...jump(off, off + 16, 4), from: hanging });
    return timed(l, lamp, off, 1.6, 'hang');
  } },
  // Hopped onto a shop's awning, which throws her higher: onto the next, or the roof.
  awning: { often: 2, road: (_, awnings) => awnings === 2 ? 150 : 104, lay: (l, { x0, top, awnings }) => {
    const pads = awnings === 2 ? [[x0 - 84, BASE - 28], [x0 - 40, BASE - 58]] : [[x0 - 40, BASE - 30]];
    let from = pads[0][0] - 28, fromY = BASE;
    for (const [ax, ay] of pads) {
      l.props.push({ kind: 'awning', x: ax, y: ay, skin: pick(l, 0, 999) });
      ground(l, ax - 3, 6, ay, 'road', { hidden: true });
      l.jumps.push(jump(from, ax, Math.round(Math.max(0, fromY - ay) * 0.4) + 12));
      from = ax;
      fromY = ay;
    }
    // The bounce onto the roof clears its back corner by three pixels.
    const land = x0 + 12, p = (x0 - from) / (land - from);
    l.jumps.push(jump(from, land, Math.ceil(((fromY - top) * (1 - p) + 3) / (4 * p * (1 - p)))));
    return 0;
  } },
  // Beamed up from the road, carried over the back of the bus, and let go. Rare.
  saucer: { often: 0.6, road: () => 84, lay: (l, { x0, top }) => {
    const under = x0 - BEAM_CARRY, high = Math.max(HUD_HEIGHT + HERO_TALL + 18, top - SAUCER_DROP);
    l.props.push({ kind: 'saucer', x: under, y: high });
    l.holds.push({ x: under, seconds: SAUCER_SECONDS, hidden: false, pose: 'beam' });
    l.jumps.push({ ...jump(under, under + BEAM_TRAVEL, 0, 'beam'), from: high });
    return SAUCER_SECONDS;
  } },
};
// How high she is in the saucer's beam.
export function beamHeight(l: Level) {
  const high = l.jump?.y0 ?? BASE;
  return BASE + (high - BASE) * smoothStep(1 - l.holdLeft / SAUCER_SECONDS);
}

// ---------- off ----------

// The ways off it, by name, so a wish can ask for one.
export const EXITS = ['leap', 'slide', 'truck', 'mirror'] as const;
// The bus she is getting off: its nose is at `front`, its roof at `top`.
type Front = { front: number; top: number; height: number };
type WayOff = { often: number; road: number; lay: (l: Level, bus: Front) => number };

export const RAMP_LENGTH = 66, RAMP_RUNOUT = 14;
const TRUCK_TARP = 30;
export const MIRROR_HOLD = 5;

// Off the front of a bus at `front`, once it has stopped: a leap and a roll,
// down the windscreen on her back, onto a lorry's tarp coming the other way
// and bounced off it, or caught on the wing mirror and swung round it. Returns
// the seconds it takes over running the same ground.
export const WAYS_OFF: Record<typeof EXITS[number], WayOff> = {
  leap: { often: 3, road: 46, lay: (l, { front, height }) => {
    l.jumps.push(offEdge(front - 8, front, front + 26, height, Math.round(height * 0.34) + 2));
    return 0;
  } },
  slide: { often: 2, road: RAMP_LENGTH + RAMP_RUNOUT + 8, lay: (l, { front }) => {
    l.jumps.push(jump(front, front + RAMP_LENGTH, 0, 'slide'));
    const end = front + RAMP_LENGTH;
    return timed(l, front, end, 1.4, 'slide') + timed(l, end, end + RAMP_RUNOUT, 1.15, 'brace');
  } },
  truck: { often: 2, road: 118, lay: (l, { front, top }) => {
    const meet = front + 62, tarp = BASE - TRUCK_TARP;
    ground(l, meet - 3, 6, tarp, 'road', { hidden: true });
    l.props.push({ kind: 'truck', x: meet, y: tarp, rush: [1.1, 1.4][pick(l, 0, 1)], reach: 22, skin: pick(l, 0, 999) });
    l.jumps.push(offEdge(front - 8, front, meet, tarp - top, 8), jump(meet, meet + 40, 22));
    return 0;
  } },
  // Off the very edge, her paws round the mirror's arm under the roof line:
  // they are two pixels behind her middle.
  mirror: { often: 2, road: 72, lay: (l, { front, top }) => {
    const mirror = front + MIRROR_HOLD, hang = top + 9 + HERO_TALL + 4;
    l.jumps.push({ ...jump(front, mirror, 5, 'hang'), to: hang });
    l.holds.push({ x: mirror, seconds: 0.45, hidden: false, pose: 'swing' });
    l.jumps.push({ ...jump(mirror, mirror + 44, 14, 'spin'), from: hang });
    return 0.45 + timed(l, front, mirror, 0.19, 'hang');
  } },
};
// Position on the same curved chute that the bus unfolds from its roof.
export function rampY(height: number, along: number) {
  return BASE - height * (1 - smoothStep(along / RAMP_LENGTH));
}
// Where the lorry is, with her at `x`.
export function truckX(truck: Of<'truck'>, x: number) {
  // Brake into the loading bay. The cab stays clear of the bus mirror.
  const remaining = Math.max(0, (truck.x - x) * truck.rush);
  return truck.x + truck.reach * smoothStep(remaining / (2 * truck.reach));
}
