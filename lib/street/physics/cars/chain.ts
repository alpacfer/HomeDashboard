// From one part of a manoeuvre to the next: each is a way of its own, driven in one gear, and
// ends at the very place where the next one begins. See ./trips and ./arcs.
import { longOf } from './arcs';
import type { ObjectState } from '../body';
import { chance, nextGate, type Driver } from './driver';
import { onto } from './journeys';
import { stays } from './manoeuvre';
import { meets } from './outline';
import { locate, read } from './ways';

// So long somebody tries to get on before they look for another way.
const PATIENT = 16;

export function advance(d: Driver) {
  const { state, legs } = d;
  if (!state || !legs) return;
  const { rear } = d.make, next = legs[++d.leg];
  onto(d, next, 0, 0);
  d.off = d.aim = 0;
  d.at = locate(next, state.x - rear * state.c, state.z - rear * state.s, 0).at;
  halt(d);
}
// They stop at the end of every one of them but the last on the way out, which goes on as the road.
export function halt(d: Driver) {
  const last = d.leg === d.legs!.length - 1;
  if (last && d.trip!.doing === 'leaves') d.call = undefined;
  else d.call = { at: longOf(d.way), since: Infinity, until: last ? Infinity : 0, stay: last ? 0 : 0.4 + 0.7 * chance(d) };
}

// Whether they get no further on the way that they found, and it is nobody who is about to move.
export function lost(d: Driver) {
  const { call } = d, gate = nextGate(d);
  if (d.broken || d.back > 0 || d.stood < PATIENT || (call && call.since < Infinity)) return false;
  // Before a gate they wait for as long as it takes. And behind somebody else until that one
  // moves, but not if they wait for each other.
  const waits = ({ driver: his }: ObjectState) => !(his?.legs && his.trip && his.stood > PATIENT);
  if (d.ahead.gap < 4 && d.ahead.who) return d.ringed || !waits(d.ahead.who);
  return !(gate && !d.going && gate.line - d.at - d.nose < 4) && d.halt > 4;
}

// Whether something has come to stand in the rest of the way since they thought of it, but for
// the road, where whoever stands before them drives on again.
const EVERY = 0.6;
const near: ObjectState[] = [];
export function shut(d: Driver, { count, who }: { count: number; who: readonly ObjectState[] }) {
  const { state, legs, make } = d, long = make.length / 2, wide = make.width / 2, { doing, joint } = d.trip!;
  if (!state || !legs) return false;
  near.length = 0;
  for (let i = 0; i < count; i++) {
    const o = who[i];
    // Those that they touch already they have got away from, or will.
    if (o !== state && Math.abs(o.x - state.x) < 45 && Math.abs(o.z - state.z) < 45 && stays(o) && !meets(state.x, state.z, state.c, state.s, long + 0.03, wide + 0.03, o)) near.push(o);
  }
  if (!near.length) return false;
  for (let leg = d.leg; leg < legs.length; leg++) {
    const way = legs[leg], end = doing === 'leaves' && leg === legs.length - 1 ? joint : longOf(way);
    for (let at = Math.min(end, Math.max(leg === d.leg ? d.at + EVERY : 0, doing === 'parks' && !leg ? joint : 0)); ; at = Math.min(end, at + EVERY)) {
      const p = read(way, at), c = way.gear * p.c, s = way.gear * p.s, x = p.x + make.rear * c, z = p.z + make.rear * s;
      for (const o of near) if (Math.abs(o.x - x) < 7 && Math.abs(o.z - z) < 7 && meets(x, z, c, s, long, wide, o)) return true;
      if (at >= end) break;
    }
  }
  return false;
}
