// What happens on a bus's roof. While it drives, two of the MOMENTS; once it
// has stopped, on her walk to the front, one of the RIDERS. A new moment is an
// entry of MOMENT and its name in the list above it.

import { SKINS } from '@/lib/level/art';
import { choose, pick } from './numbers';
import { beam, clear, coin, dash, DUCK_CLEAR, flyer, jump, thing, vault } from './pieces';
import { BUS_PACE, BUS_RIDE_AT, BUS_WIDTH, HERO_TALL, HUD_HEIGHT } from './sizes';
import type { Level } from './state';
import type { BusProp, Of } from './types';

export type RoofProp =
  // On the roof while it drives: a low bridge and a car wash's roller, their
  // undersides at `y`, ducked under; a speed bump; a red light, stood at, with
  // ducklings crossing in front of the bus; a tunnel, dark but for her eyes,
  // the lamps and the windows, its ceiling at `y`. And once it stops, a
  // passenger who pops out of the roof hatch.
  | { kind: 'overpass'; x: number; w: number; y: number; skin: number }
  | { kind: 'wash'; x: number; w: number; y: number }
  | { kind: 'bump'; x: number }
  | { kind: 'signal'; x: number; y: number; seconds: number; skin: number }
  | { kind: 'dark'; x: number; w: number; y: number }
  | { kind: 'hatch'; x: number; bus: BusProp; skin: number };

// The original blacked-out tunnel is no longer rolled: it is a debug wish.
export const MOMENTS = ['land', 'fly', 'beam', 'none', 'bridge', 'bump', 'light', 'luggage', 'drone', 'wash'] as const;
export type Moment = typeof MOMENTS[number];
export const RIDERS = ['critter', 'low', 'hatch'] as const;
// Where along a bus's roof a sliding thing starts from, and how long a red light is.
export const RACK = 200;
export const RED_LIGHT = 1.6;
// The passenger's hatch, along the bus from its back.
export const HATCH_AT = 158;
// Where a bus's wheels are along it, for what they drive over.
export const BUS_REAR_WHEEL = 42, BUS_FRONT_WHEEL = BUS_WIDTH - 40;

const ROOF_JUMP = 28;
// Something to jump, duck or vault: at least one of them on every bus.
const HAZARDS: readonly Moment[] = ['land', 'fly', 'beam', 'bridge', 'bump', 'luggage', 'drone', 'wash'];

// Where on the roof a moment is, how much room it has there, and the roof.
type Spot = { at: number; room: number; top: number; bus: BusProp };
// Flat to the roof under something `w` wide.
const duckUnder = (l: Level, at: number, w: number) => dash(l, at, BUS_PACE, 30, w + 22, 'duck');
// Something that slides down the roof at her from the front: vaulted.
function slideAt(l: Level, { at, top, bus }: Spot, name: string, drone: boolean) {
  const skin = SKINS.low.findIndex(drawing => drawing.name === name);
  const sliding = thing(l, at, top, 'low', { skin, carried: bus, rush: [0.6, 0.9][pick(l, 0, 1)], drone });
  l.props.push(sliding);
  l.genT += vault(l, sliding, BUS_PACE);
}

const MOMENT: Record<Moment, (l: Level, spot: Spot) => void> = {
  none: () => {},
  // A bird glides down onto the roof and comes along it at her.
  land: (l, { at, top }) => {
    l.props.push(thing(l, at, top, 'flyer', { rush: [0.4, 0.8][pick(l, 0, 1)], swoop: 0.45 }));
    l.jumps.push(jump(at - 26, at + 26, ROOF_JUMP));
  },
  fly: (l, { at, top }) => {
    l.props.push(flyer(l, at, top));
    dash(l, at, BUS_PACE, 30, 26, 'duck');
  },
  beam: (l, { at, top }) => {
    const w = pick(l, 10, 30);
    l.props.push(beam(l, at, w, top));
    duckUnder(l, at, w);
  },
  // A bridge low over the road.
  bridge: (l, { at, room, top }) => {
    const w = pick(l, 24, room);
    l.props.push({ kind: 'overpass', x: at, w, y: top - DUCK_CLEAR, skin: pick(l, 0, 999) });
    duckUnder(l, at, w);
  },
  // A car wash's roller.
  wash: (l, { at, room, top }) => {
    const w = room - 6;
    l.props.push({ kind: 'wash', x: at, w, y: top - DUCK_CLEAR });
    duckUnder(l, at, w);
  },
  // The back wheels hit a speed bump and throw her up through an arc of coins.
  bump: (l, { at, top }) => {
    const h = Math.min(26, top - HERO_TALL - HUD_HEIGHT - 4);
    // Where the back wheels are as she leaves the roof.
    l.props.push({ kind: 'bump', x: at - 40 - BUS_RIDE_AT + BUS_REAR_WHEEL });
    l.jumps.push(jump(at - 40, at + 40, h));
    for (let k = 1; k <= 5; k++) {
      const p = k / 6;
      l.coins.push(coin(at - 40 + 80 * p, top - 4 * h * p * (1 - p) - 12));
    }
  },
  // A red light: the bus stands, and she with it, while ducklings cross.
  light: (l, { at, top }) => {
    l.props.push({ kind: 'signal', x: at, y: top, seconds: RED_LIGHT, skin: pick(l, 0, 999) });
    l.holds.push({ x: at, seconds: RED_LIGHT, hidden: false, pose: 'surf' });
    l.genT += RED_LIGHT;
  },
  // A case off the rack at the front, or a parcel a drone lowers onto it.
  luggage: (l, spot) => slideAt(l, spot, 'suitcase', false),
  drone: (l, spot) => slideAt(l, spot, 'parcel', true),
};

// What happens on a bus's roof: two moments while it drives and one on the
// walk to the front once it has stopped.
export function roof(l: Level, bus: BusProp, top: number, express: boolean) {
  const tunnel = l.wish.moment === 'tunnel';
  const moments = tunnel ? [] : express ? [{ at: bus.x0 + 152, room: 36, what: 'fly' as const }] : [{ at: bus.x0 + 104, room: 36 }, { at: bus.x0 + 214, room: 56 }].map(slot => ({ ...slot, what: choose(l, 'moment', MOMENTS) }));
  if (tunnel) l.props.push({ kind: 'dark', x: bus.x0 + 90, w: 190, y: Math.max(HUD_HEIGHT + 2, top - 36) });
  for (const { at, room, what } of moments) MOMENT[what](l, { at, room, top, bus });
  const something = moments.some(moment => HAZARDS.includes(moment.what));
  if (pick(l, 0, 3) > 0 || !something) ride(l, bus, top);
}
// Up front once it has stopped: something riding along, or a passenger who
// pops out of the hatch. Met as she walks on.
function ride(l: Level, bus: BusProp, top: number) {
  const rider = choose(l, 'rider', RIDERS, [2, 2, 1]);
  if (rider === 'hatch') {
    const at = bus.x1 + HATCH_AT;
    l.props.push({ kind: 'hatch', x: at, bus, skin: pick(l, 0, 999) });
    l.jumps.push(jump(at - 26, at + 26, ROOF_JUMP));
  } else {
    const offset = pick(l, 130, 180), ridden = thing(l, bus.x1 + offset, top, rider, { carried: bus });
    l.props.push(ridden);
    l.genT += clear(l, ridden, bus.x1 + offset - 26, bus.x1 + offset + 26, ROOF_JUMP, BUS_PACE);
  }
}

// How far a passenger's head is out of the roof hatch: up as she comes, and
// back down once she is over.
export function hatchPop(l: Level, prop: Of<'hatch'>) {
  const d = prop.x - l.x;
  return Math.round(12 * Math.max(0, Math.min(1, (80 - d) / 30, (d + 50) / 20)));
}
