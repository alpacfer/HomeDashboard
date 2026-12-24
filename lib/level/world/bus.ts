// The departures: each watched bus, ridden on its roof with its times on its
// side, or one of the set pieces of departure-scenes.ts. How she gets on and
// off a bus is in boarding.ts, and what happens on its roof in roof.ts.

import { DEPARTURE_SCENES, DEPARTURE_STAGES, type SetPiece } from '@/lib/level/departure-scenes';
import type { BusBoard } from '@/lib/level/facts';
import { ENTRIES, EXITS, WAYS_OFF, WAYS_ON } from './boarding';
import { choose, pick, shuffle } from './numbers';
import { ground, jump, run } from './pieces';
import { roof } from './roof';
import { BASE, BUS_DRIVE, BUS_PACE, BUS_RIDE_AT, BUS_WIDTH, SPEED } from './sizes';
import type { Level } from './state';
import type { BusProp } from './types';

export type DepartureProp =
  | { kind: 'departure-set'; scene: SetPiece; x: number; w: number; board: BusBoard; livery: number }
  | { kind: 'stop'; x: number; line: string };

// A bus grows a deck for every four departures it has to carry.
export function busRows(board: BusBoard) {
  return Math.min(3, Math.max(1, Math.ceil(board.times.length / 4)));
}
export function busHeight(rows: number) {
  return 30 + rows * 17;
}

// ---------- a late bus ----------

// How long she waits at the stop for a late bus, and how far back along the
// road it comes from: off the left of the screen.
export const LATE_WAIT = 2.4;
export const LATE_DRIVE_IN = 530;
// Until she is at the stop it is this far away: nowhere near.
export const LATE_AWAY = 5000;
// The share of the wait it takes to arrive; the rest it stands with its doors open.
export const LATE_ARRIVE = 0.7;

// ---------- which departure it is ----------

// Keep the physical bus and its individual moves available to existing wishes.
export function genDeparture(l: Level, board: BusBoard, livery: number) {
  const hasBusWish = l.wish.entry || l.wish.exit || l.wish.moment || l.wish.rider;
  if (hasBusWish && !l.wish.departure) {
    genBus(l, board, livery);
    return;
  }
  const scene = nextScene(l);
  if (scene === 'night-bus') {
    genBus(l, board, livery, true, !hasBusWish && (l.wish.departure === scene || pick(l, 0, 1) === 0));
  } else genSetPiece(l, scene, board, livery);
}
// The scenes come out of a bag of their own, and the first of a new bag is
// never the last of the one before.
function nextScene(l: Level) {
  if (!l.departureBag.length) {
    l.departureBag = shuffle(l, [...DEPARTURE_SCENES]);
    const last = l.departureBag.length - 1;
    if (l.departureBag[last] === l.lastDeparture) {
      [l.departureBag[last], l.departureBag[0]] = [l.departureBag[0], l.departureBag[last]];
    }
  }
  const scene = DEPARTURE_SCENES.find(name => name === l.wish.departure) ?? l.departureBag.pop()!;
  l.lastDeparture = scene;
  return scene;
}

function genSetPiece(l: Level, scene: SetPiece, board: BusBoard, livery: number) {
  const x = l.genX, stage = DEPARTURE_STAGES[scene];
  ground(l, x, stage.width, BASE, 'cobble');
  for (const [at, width, top] of stage.platforms) ground(l, x + at, width, top, 'block', { hidden: true });
  const first = board.times.find(time => !time.cancelled);
  if (first?.late) {
    l.holds.push({ x: x + 20, seconds: LATE_WAIT, hidden: false, pose: 'wait' });
    l.genT += LATE_WAIT;
  }
  l.props.push({ kind: 'departure-set', scene, x, w: stage.width, board, livery });
  l.holds.push({ x: x + stage.pause.x, seconds: stage.pause.seconds, hidden: false, pose: 'brace' });
  l.genT += stage.pause.seconds;
  run(l, stage.width);
  for (const move of stage.moves) {
    const x0 = x + move.start, x1 = x + move.end;
    l.jumps.push({ ...jump(x0, x1, move.arc ?? 0, move.pose), from: move.from, to: move.to, ladder: move.ladder });
    if (move.pace) {
      l.zones.push({ x0, x1, speed: move.pace, pose: move.pose });
      l.genT += (move.end - move.start) / SPEED * (1 / move.pace - 1);
    }
  }
  l.genX += stage.width;
}

// ---------- a bus ----------

// She springs at the back of the waiting bus, catches the edge of its roof and
// pulls herself up, walks along the roof to her place, and it carries her: held still on the screen, so the times on its
// side can be read, while the street goes by behind it. She does not run while
// it drives: she surfs it, and runs on only once it has stopped. The roof is
// not quiet: birds come down to land on it and are jumped, birds and low
// branches come at head height and she ducks, and something rides up front.
function genBus(l: Level, board: BusBoard, livery: number, night = false, express = false) {
  const x = l.genX, rows = busRows(board), height = busHeight(rows), top = BASE - height;
  // Every late bus is waited for: a bad evening stretches the loop, which may
  // run to two minutes.
  const first = board.times.find(time => !time.cancelled), late = first?.late ? Math.max(1, first.delay ?? 0) : 0;
  const entry = express ? 'zip' : choose(l, 'entry', ENTRIES, ENTRIES.map(way => WAYS_ON[way].often));
  const exit = express ? 'mirror' : choose(l, 'exit', EXITS, EXITS.map(way => WAYS_OFF[way].often));
  // How much road the way on needs before the bus, and the way off after it.
  const steps = Math.ceil(height / 14), awnings = rows > 1 ? 2 : 1;
  const lead = WAYS_ON[entry].road(steps, awnings), tail = WAYS_OFF[exit].road;
  const x0 = x + lead, x1 = x0 + BUS_DRIVE, length = lead + BUS_DRIVE + BUS_WIDTH + tail;
  const ridden = BUS_DRIVE + BUS_WIDTH - 8 - BUS_RIDE_AT;
  ground(l, x, length, BASE, 'road');
  // The road ahead of a bus is clear: nothing stands where it will drive.
  l.props.push({ kind: 'stop', x: x + 4, line: board.line });
  // A late bus is waited for, at the stop, before she gets on it.
  const waitX = late ? x + 2 : null;
  if (waitX !== null) {
    l.holds.push({ x: waitX, seconds: LATE_WAIT, hidden: false, pose: 'wait' });
    l.genT += LATE_WAIT;
  }
  const unboarded = l.props.length;
  l.genT += WAYS_ON[entry].lay(l, { x0, top, steps, awnings });
  ground(l, x0, BUS_DRIVE + BUS_WIDTH, top, 'road', { hidden: true });
  l.zones.push(
    { x0: x0 + BUS_RIDE_AT, x1: x1 + BUS_RIDE_AT, speed: BUS_PACE, pose: 'surf' },
    { x0: x1 + BUS_RIDE_AT, x1: x1 + BUS_WIDTH - 8, speed: BUS_PACE, pose: 'run' },
  );
  const bus: BusProp = { kind: 'bus', x: x1, x0, x1, board, rows, height, livery, driver: pick(l, 0, 999), seed: pick(l, 0, 9999), waitX, late, ...(night ? { night: true } : {}) };
  if (exit === 'slide') bus.ramp = true;
  l.props.push(bus);
  // The wire down from a lamp post is made fast to a mast on this bus.
  for (const prop of l.props.slice(unboarded)) if (prop.kind === 'wire') prop.bus = bus;
  roof(l, bus, top, express);
  l.genT += WAYS_OFF[exit].lay(l, { front: x1 + BUS_WIDTH, top, height });
  l.genX += length;
  run(l, length - ridden);
  run(l, ridden, BUS_PACE);
}
