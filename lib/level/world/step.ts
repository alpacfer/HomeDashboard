// The runner: one step of the level, thirty times a second. It lays down what
// is ahead, moves her along the moves the generator wrote, and forgets what is
// behind. Nothing here may allocate anything per step that it need not.

import type { LevelFacts } from '@/lib/level/facts';
import { eggFootLift, PET_TRAIL } from '@/lib/level/pets';
import { beamHeight } from './boarding';
import { nextVisitor, rollEvent, TRAIL, VISITOR_SECONDS } from './events';
import { recordPetTrail } from './moving';
import { doorProgress } from './obstacles-magic';
import { onSeesaw, seesawHeight } from './obstacles-throws';
import { fallOf, pathY } from './path';
import { NOTHING, surfaceAt } from './pieces';
import { AHEAD, nextSection, SCENERY_BEHIND } from './sections';
import { BASE, CAMERA_X, CYCLE_SECONDS, SPEED, STEP_SECONDS } from './sizes';
import type { Level } from './state';
import type { Pose, Zone } from './types';

// A coin taken fades for this long, and dust settles in PUFF_SECONDS.
export const COIN_FADE = 0.5;
export const PUFF_SECONDS = 0.35;
// A jump that begins this soon after a landing is the next of a run of them,
// and is turned as a somersault.
export const CHAIN_SECONDS = 0.3;
// A landing from this far up, or out of a barrel, is rolled out of: once over
// along the ground in this long, when there is this much ground to do it on.
export const ROLL_DROP = 34;
export const ROLL_SECONDS = 0.3;
const ROLL_ROOM = 20;
// A jump may begin this far past its mark, which is a frame at the fastest she
// goes; further and she would be seen to run on air.
const LATE_PIXELS = 5;

// ---------- a step ----------

/**
 * Advance the level by `dt` seconds. Mutates it: the level is one long-lived
 * object owned by the canvas component, and a copy sixty times a second would
 * be the display's whole memory budget in garbage.
 */
export function stepLevel(l: Level, dt: number, facts: LevelFacts) {
  // The first loop may have a rare thing in it too, and a wished one starts at once.
  if (l.time === 0) rollEvent(l, facts);
  l.dressed ??= { outfit: facts.outfit, special: facts.special };
  l.time += dt;
  // Before anything that can hold her still: dust settles while she waits.
  l.puffs = l.puffs.filter(puff => l.time - puff.at < PUFF_SECONDS);
  while (l.genX < l.x + AHEAD) nextSection(l, facts);
  if (l.marks.length && l.x >= l.marks[0]) {
    l.marks.shift();
    l.cycleStart = l.time;
    rollEvent(l, facts);
    if (!l.jump) rebase(l);
  }
  // Something crosses the far sky every so often, a different one each time.
  if (!l.visitor || l.time - l.visitor.at > VISITOR_SECONDS) l.visitor = nextVisitor(l, facts);
  l.weather = null;
  for (const prop of l.props) {
    if (prop.kind === 'weather' && l.x >= prop.x && l.x < prop.x + prop.w) l.weather = { wet: prop.wet, snow: prop.snow, fog: prop.fog, night: prop.night };
  }
  for (const piece of l.grounds) if (piece.crumble && l.x > piece.x + piece.w + (piece.petSafe ? PET_TRAIL * SPEED * STEP_SECONDS + 4 : 4)) piece.fall += dt * 90;
  // A hold that ends part way through a step gives her the rest of it.
  let left = dt;
  if (l.holdLeft > 0) {
    l.holdLeft -= dt;
    if (l.holdLeft > 0) {
      waitOut(l, dt, facts);
      return;
    }
    left = -l.holdLeft;
    l.holdLeft = 0;
    l.holdEgg = null;
    l.hidden = false;
  }
  left = moveOn(l, left);
  startHold(l, left);
  land(l);
  takeOff(l);
  l.y = footing(l);
  if (!l.jump && l.y >= NOTHING) l.faults += 1;
  l.airborne = l.jump !== null;
  strike(l);
  ease(l, dt);
  for (const piece of l.coins) {
    if (!piece.taken && Math.abs(piece.x - l.x) < 7 && Math.abs(piece.y - (l.y - 12)) < 14) { piece.taken = true; piece.takenAt = l.time; }
  }
  forget(l);
  l.trail[l.trailAt % TRAIL] = l.y;
  l.trailTravel[l.trailAt % TRAIL] = l.travel;
  l.trailAt += 1;
  recordPetTrail(l);
}

/** Seconds into the current minute, for the footer's progress line. */
export function loopSeconds(l: Level) {
  return Math.min(CYCLE_SECONDS, l.time - l.cycleStart);
}

// ---------- the parts of a step ----------

// A step of standing still: in a station, in a beam, on a seesaw, by an egg.
function waitOut(l: Level, dt: number, facts: LevelFacts) {
  // A coin's sparkle keeps aging while she is inside a station or waiting.
  if (l.coins.some(piece => piece.taken && l.time - piece.takenAt >= COIN_FADE)) {
    l.coins = l.coins.filter(piece => !piece.taken || l.time - piece.takenAt < COIN_FADE);
  }
  ease(l, dt);
  if (l.holdPose === 'change') {
    const closed = doorProgress(l.holdLeft) === 1;
    if (closed && !l.hidden) {
      l.wardrobeChanges++;
      l.dressed = { outfit: facts.outfit ?? 'mild', special: facts.special };
    }
    l.hidden = closed;
  }
  if (l.holdPose === 'beam') l.y = beamHeight(l);
  if (onSeesaw(l)) l.y = seesawHeight(l.holdLeft);
  if (l.holdEgg?.hatchedAt != null) l.y = BASE - eggFootLift(l.time - l.holdEgg.hatchedAt);
  recordPetTrail(l);
}

// Across the edge of a stretch with a pace of its own, the rest of the step
// is taken at the new pace, and a hold reached part way through a step has
// the rest of the step taken off it: what the generator counted is what she
// takes, to the frame, however many there are in a loop.
function moveOn(l: Level, left: number) {
  for (let piece = 0; piece < 6 && left > 1e-9; piece++) {
    let zone: Zone | null = null, edge = Infinity;
    for (const candidate of l.zones) {
      if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
      if (candidate.x0 > l.x && candidate.x0 < edge) edge = candidate.x0;
      if (candidate.x1 > l.x && candidate.x1 < edge) edge = candidate.x1;
    }
    if (l.holds.length && l.holds[0].x > l.x && l.holds[0].x < edge) edge = l.holds[0].x;
    const pace = zone?.speed ?? 1, reach = SPEED * pace * left, moved = Math.min(reach, edge - l.x);
    l.x += moved;
    l.travel += moved;
    left -= moved / (SPEED * pace);
    if (l.holds.length && l.holds[0].x <= l.x) break;
  }
  return left;
}

function startHold(l: Level, left: number) {
  if (!l.holds.length || l.holds[0].x > l.x) return;
  const hold = l.holds.shift()!;
  l.x = hold.x;
  l.holdLeft = hold.seconds - Math.max(0, left);
  l.hidden = hold.hidden;
  l.holdPose = hold.pose ?? null;
  l.holdEgg = hold.egg ?? null;
}

// A jump that has landed ends before the next is looked for, so one that
// lands on a spring leaves it again in the same step.
function land(l: Level) {
  if (!l.jump || l.x < l.jump.x1) return;
  const done = l.jump, room = l.jumps.length ? l.jumps[0].x0 - l.x : ROLL_ROOM;
  if (!done.hatch && (done.pose === 'run' || done.pose === 'spin' || done.pose === 'vault')) l.puffs.push({ x: done.x1, y: done.y1, at: l.time, landing: true });
  l.landing = (done.pose === 'spin' || (done.pose === 'run' && fallOf(done) >= ROLL_DROP)) && room >= ROLL_ROOM ? 'roll' : 'squash';
  if (done.hatch) done.hatch.hatchedAt = l.time;
  l.jump = null;
  l.landedAt = l.time;
}

function takeOff(l: Level) {
  if (l.jump || !l.jumps.length || l.jumps[0].x0 > l.x) return;
  const next = l.jumps.shift()!;
  if (l.x - next.x0 > LATE_PIXELS) l.faults += 1;
  next.y0 = next.from ?? surfaceAt(l, next.x0 - 0.5);
  next.y1 = next.to ?? surfaceAt(l, next.x1 + 0.5);
  if (next.y0 >= NOTHING || next.y1 >= NOTHING) l.faults += 1;
  l.chain = l.time - l.landedAt <= CHAIN_SECONDS ? l.chain + 1 : 0;
  if (next.pose === 'run' && !l.chain && next.from === undefined) l.puffs.push({ x: next.x0, y: next.y0, at: l.time, landing: false });
  l.jump = next;
}

// How high her feet are: held up by what she waits on, along the move she is
// making, or on the ground.
function footing(l: Level) {
  if (l.holdLeft > 0 && onSeesaw(l)) return seesawHeight(l.holdLeft);
  if (l.holdLeft > 0 && l.holdPose === 'beam') return beamHeight(l);
  if (l.jump) return pathY(l.jump, l.x);
  if (l.holdEgg?.hatchedAt != null) return BASE - eggFootLift(l.time - l.holdEgg.hatchedAt);
  return surfaceAt(l, l.x);
}

// The pose is the zone she is in now, not the one she stepped from, or the
// step that lands her on a bus would show her running on it for a frame.
function strike(l: Level) {
  let zone: Zone | null = null;
  for (const candidate of l.zones) if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
  const rolling = !l.jump && l.landing === 'roll' && l.time - l.landedAt < ROLL_SECONDS;
  l.pose = l.holdLeft > 0 && l.holdPose ? l.holdPose : l.jump && l.jump.pose !== 'run' ? l.jump.pose : zone?.pose ?? (rolling ? 'roll' : 'run');
  l.zoneIn = zone ? l.x - zone.x0 : 0;
  l.zoneLeft = zone ? zone.x1 - l.x : 0;
}

// Where she is on the screen is eased toward this many pixels ahead of her
// usual place, by what she is doing: a dash surges forward, and the level
// drifts on past her while she is hauling herself up a ledge.
const LEAD: Partial<Record<Pose, number>> = { dash: 12, slide: 8, hang: 8, vault: 4, float: -6, climb: -8, ski: 8, lift: -6, glide: 10, grind: 8, soar: 10, giant: -10, kick: -6 };
const LEAD_RATE = 7;
function ease(l: Level, dt: number) {
  const want = LEAD[l.pose] ?? 0;
  l.lead += (want - l.lead) * Math.min(1, dt * LEAD_RATE);
  if (Math.abs(want - l.lead) < 0.3) l.lead = want;
}

// Behind the left edge of the screen there is nothing left to see.
function forget(l: Level) {
  const behind = l.x - CAMERA_X - 60;
  l.grounds = l.grounds.filter(piece => piece.x + piece.w > behind && piece.fall < 60);
  l.props = l.props.filter(prop => {
    // The nest owns the follower. Keep the encounter, not its art, until
    // the delayed path has reached the shelter far past the original nest.
    if (prop.kind === 'pet-nest') return prop.x + prop.toShelter + PET_TRAIL * SPEED * STEP_SECONDS > l.x;
    return prop.x + ('w' in prop ? prop.w : 0) + (prop.kind === 'scenery' ? SCENERY_BEHIND : 260) > behind;
  });
  l.coins = l.coins.filter(piece => piece.x > behind && (!piece.taken || l.time - piece.takenAt < COIN_FADE));
  l.zones = l.zones.filter(piece => piece.x1 > l.x - 10);
}

// Coordinates are brought back toward zero at the start of a loop, so a level
// that runs for weeks never does its arithmetic far from the origin.
function rebase(l: Level) {
  const by = Math.floor(l.x);
  for (const piece of l.grounds) piece.x -= by;
  for (const prop of l.props) {
    prop.x -= by;
    if (prop.kind === 'bus' || prop.kind === 'raft' || prop.kind === 'boat' || prop.kind === 'whale') { prop.x0 -= by; prop.x1 -= by; }
    if (prop.kind === 'glider') prop.land -= by;
    if (prop.kind === 'bus' && prop.waitX !== null) prop.waitX -= by;
    if (prop.kind === 'thing' && prop.squashAt !== null) prop.squashAt -= by;
  }
  for (const piece of l.coins) piece.x -= by;
  for (const puff of l.puffs) puff.x -= by;
  for (const piece of l.jumps) { piece.x0 -= by; piece.x1 -= by; }
  for (const piece of l.holds) piece.x -= by;
  for (const piece of l.zones) { piece.x0 -= by; piece.x1 -= by; }
  l.marks = l.marks.map(mark => mark - by);
  if (l.jump) { l.jump.x0 -= by; l.jump.x1 -= by; }
  l.genX -= by;
  l.x -= by;
}
