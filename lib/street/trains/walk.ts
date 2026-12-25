// How people walk about the station: round what stands there and round each other, behind
// the white line, on the right-hand side of the stairs. Nobody has a route. They know where
// they want to be, and every tenth of a second they look for the way that leads there and
// is free.
import { edgeAt, LIFT, PLATFORM, STAIRS } from '../town/rail';
import { benches, blocks, HALL, LINE, SEATS } from './places';
import type { Rider } from './riders';

// How much room somebody takes, and how near two may come before one gives way.
export const ROOM = 0.24, NEAR = 0.6, TOUCH = 0.46;
// How close to the edge one may go on either side: right up to it where a train stands.
export type Edges = { right: boolean; left: boolean };

export const seatOf = (seat: number) => {
  const bench = Math.floor(seat / 6), n = seat % 6, side = n < 3 ? 1 : -1;
  return { d: benches[bench] + SEATS[n % 3], side };
};
export const seatCount = benches.length * 6;

const { from: foot, off: middle, half } = STAIRS;
const wall = middle + half + 0.16;
// What is in the way, with room for whoever goes round it: four numbers each in one row, for
// it is gone through many times a frame.
const solid = Float64Array.from(blocks.flatMap(([d, off, long, wide]) => [d, off, long + ROOM, wide + ROOM]));
// Whether one can be there, of all those on foot in the same part of the station.
export function allowed(p: Rider, d: number, off: number, edges: Edges) {
  switch (p.zone) {
    case 'stairs': return Math.abs(off - middle) < half - ROOM - 0.02 && d < HALL.in + 0.3 && d > foot - 1.3;
    case 'hall': return d > STAIRS.to + 0.2 && d < STAIRS.to + 2.6;
    case 'cage': return Math.abs(off - LIFT.off) < LIFT.half - 0.2 && d < LIFT.d + 1.3;
    case 'passage': return off > wall + ROOM && off < edgeAt(d) - (edges.right ? 0.35 : 0.7) && d < LIFT.d - ROOM;
    case 'platform': {
      const open = off > 0 ? edges.right : edges.left;
      if (d < PLATFORM.from + 0.5 || d > foot - 0.32 || Math.abs(off) > edgeAt(d) - (open ? 0.32 : LINE)) return false;
      for (let i = 0; i < solid.length; i += 4) {
        if (Math.abs(d - solid[i]) < solid[i + 2] && Math.abs(off - solid[i + 1]) < solid[i + 3]) return false;
      }
      return true;
    }
    default: return true;
  }
}

// Whether there is room for them some way on, for those who are near.
function free(p: Rider, all: readonly Rider[], d: number, off: number, close: number) {
  for (let i = 0; i < all.length; i++) {
    const q = all[i];
    if (q === p || q.zone === 'train' || q.zone === 'cage') continue;
    const x = q.d + Math.cos(q.heading) * q.speed * 0.3 - d, z = q.off + Math.sin(q.heading) * q.speed * 0.3 - off;
    if (x * x + z * z < close * close) {
      // Who is behind them already is no reason to stop.
      const u = q.d - p.d, v = q.off - p.off;
      if (u * (d - p.d) + v * (off - p.off) > 0) return false;
    }
  }
  return true;
}

// Whether a step brings them right up against somebody.
function bumps(p: Rider, all: readonly Rider[], d: number, off: number) {
  for (let i = 0; i < all.length; i++) {
    const q = all[i];
    if (q === p || q.zone === 'train' || q.zone === 'cage') continue;
    const x = q.d - d, z = q.off - off, away = x * x + z * z;
    if (away < 0.17 && away < (q.d - p.d) ** 2 + (q.off - p.off) ** 2) return true;
  }
  return false;
}

const TURNS = [0, 0.45, 0.9, 1.35, 1.8, 2.2];
// One step towards (toD, toOff). It says how far it still is.
export function walk(p: Rider, dt: number, toD: number, toOff: number, all: readonly Rider[], edges: Edges, pace = p.pace) {
  const x = toD - p.d, z = toOff - p.off, rest = Math.sqrt(x * x + z * z);
  if (rest < 0.03) {
    p.speed = 0;
    return rest;
  }
  const straight = Math.atan2(z, x);
  let want = Math.min(pace, Math.max(0.25, rest * 2.4));
  p.steer -= dt;
  if (p.steer <= 0) {
    p.steer = 0.1;
    // The longer they are held up, the closer they squeeze past.
    const reach = Math.min(rest, Math.max(0.45, want * 0.5)), close = p.held > 1.2 ? TOUCH : NEAR;
    // Where a train has just gone they stand too near the edge, and any way back will do.
    const right = allowed(p, p.d, p.off, edges);
    let found = false;
    for (let i = 0; i < TURNS.length && !found; i++) for (let k = 0; k < (i ? 2 : 1) && !found; k++) {
      const turn = TURNS[i] * (k === 1 ? -p.side : p.side), a = straight + turn, d = p.d + Math.cos(a) * reach, off = p.off + Math.sin(a) * reach;
      // The first step of it as well, or the corner of a bench would hold them up for ever.
      if ((right && !allowed(p, p.d + Math.cos(a) * 0.12, p.off + Math.sin(a) * 0.12, edges)) || !allowed(p, d, off, edges) ||
        (right && !allowed(p, (p.d + d) / 2, (p.off + off) / 2, edges)) || !free(p, all, d, off, close)) continue;
      found = true;
      p.heading = a;
      if (i) p.side = Math.sign(turn);
    }
    if (found) p.held = Math.max(0, p.held - 0.2);
    else {
      p.held += 0.1;
      p.heading = straight;
      if (p.held > 2.5) {
        p.side = -p.side;
        p.held = 0.8;
      }
    }
    if (!found) p.steer = 0.1 + (p.id % 5) * 0.02;
    p.stop = !found;
  }
  if (p.stop) want = 0;
  p.speed += Math.max(-6 * dt, Math.min(3 * dt, want - p.speed));
  const go = Math.min(rest, p.speed * dt), d = p.d + Math.cos(p.heading) * go, off = p.off + Math.sin(p.heading) * go;
  // Along the edge of what is in the way, if not straight on.
  const lost = !allowed(p, p.d, p.off, edges);
  if (go > 0 && bumps(p, all, d, off)) p.speed = 0;
  else if (go > 0 && (lost || allowed(p, d, off, edges))) {
    p.d = d;
    p.off = off;
  } else if (go > 0 && allowed(p, d, p.off, edges)) p.d = d;
  else if (go > 0 && allowed(p, p.d, off, edges)) p.off = off;
  else p.speed = 0;
  if (p.speed) p.walked += go;
  if (p.speed > 0.15) face(p, p.heading, dt);
  return rest;
}

// Turns to face some way, not all at once.
export function face(p: Rider, angle: number, dt: number, rate = 5) {
  let by = (angle - p.angle) % (2 * Math.PI);
  if (by > Math.PI) by -= 2 * Math.PI;
  else if (by < -Math.PI) by += 2 * Math.PI;
  p.angle += Math.max(-rate * dt, Math.min(rate * dt, by));
}

// Straight on, whatever is there: through a door, in the train, onto a seat.
export function stride(p: Rider, dt: number, toD: number, toOff: number, pace = p.pace) {
  const x = toD - p.d, z = toOff - p.off, rest = Math.sqrt(x * x + z * z);
  if (rest < 0.02) {
    p.speed = 0;
    return 0;
  }
  p.speed += Math.max(-6 * dt, Math.min(3 * dt, Math.min(pace, Math.max(0.3, rest * 3)) - p.speed));
  const go = Math.min(rest, p.speed * dt);
  p.heading = Math.atan2(z, x);
  p.d += (x / rest) * go;
  p.off += (z / rest) * go;
  p.walked += go;
  if (rest > 0.12) face(p, p.heading, dt, 7);
  return rest - go;
}

const loose = (p: Rider) => p.zone !== 'train' && p.zone !== 'cage' && p.zone !== 'door';
// Nobody stands in anybody else: whoever has come too close is eased away again.
export function part(all: readonly Rider[], dt: number, edges: Edges) {
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (!loose(p)) continue;
    for (let k = i + 1; k < all.length; k++) {
      const q = all[k];
      if (!loose(q)) continue;
      const x = q.d - p.d, z = q.off - p.off, square = x * x + z * z;
      if (square >= TOUCH * TOUCH) continue;
      const away = Math.sqrt(square), u = away > 0.01 ? x / away : 1, v = away > 0.01 ? z / away : 0, by = Math.min(TOUCH - away, 1.2 * dt);
      const fixed = p.sits || q.sits ? 1 : 0.5;
      if (!p.sits && allowed(p, p.d - u * by * fixed, p.off - v * by * fixed, edges)) {
        p.d -= u * by * fixed;
        p.off -= v * by * fixed;
      }
      if (!q.sits && allowed(q, q.d + u * by * fixed, q.off + v * by * fixed, edges)) {
        q.d += u * by * fixed;
        q.off += v * by * fixed;
      }
    }
  }
}
