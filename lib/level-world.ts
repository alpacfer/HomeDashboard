// The level: an endless side-scrolling world that is generated a section at a
// time and played by itself. Once a minute it comes round to the same
// information -- three buses that carry their own timetables, six forecast
// hours and the week -- and everything between is drawn from a shuffled bag
// of obstacles, under scenery rolled afresh for every section, so no two
// minutes look alike. The train is in the footer only.
//
// Nothing here simulates physics. Every piece the generator lays down comes
// with the move that clears it (a jump with its take-off and landing, a vault
// with a paw on the thing, a ledge to catch and climb, a stretch to slide or
// dash through, a thing to ride), so the run cannot fail: the character
// follows the script the generator wrote. Pure, and tested by
// running it for an hour (tests/level-world.test.mjs). See docs/LEVEL.md.

import { SKINS, thingGrip, thingSize } from './level-art';
import { WET_KINDS, type BusBoard, type DayFact, type HourFact, type LevelFacts } from './level-facts';
import type { Light } from './tv-script';

export const LEVEL_WIDTH = 320;
export const LEVEL_HEIGHT = 180;
// The header and the footer, and the strip of world between them.
export const HUD_HEIGHT = 11;
export const FOOTER_TOP = 158;
// Where the ground's surface is when nothing has raised or lowered it.
export const BASE = 142;
export const WATER_TOP = 150;
// Grid pixels a second at a run: two a frame at thirty frames a second, so the
// ground moves by the same whole step every frame. And where she stands.
export const SPEED = 60;
export const STEP_SECONDS = 1 / 30;
// Asked for reduced motion, the display shows a still and, this long after,
// the still from this much further on.
export const REDUCED_STEP_SECONDS = 5;
export const CAMERA_X = 96;
// The whole of the information comes round once in this long, at the least:
// the last stretch of the bag takes what the sections before it left. A
// section that runs over (a late bus waited for) makes the loop longer, and
// nothing may make it as long as MAX_CYCLE_SECONDS.
export const CYCLE_SECONDS = 60;
export const MAX_CYCLE_SECONDS = 120;

// Long enough for four times to a deck, then a door and a cab with its driver.
export const BUS_WIDTH = 272;
// The colour of a sign for no line in particular: past the three the boards have.
export const LIVERY_NONE = 4;
export const COLUMN_WIDTH = 46;
// Where on a vehicle she rides: far enough along that all of it is on screen.
// A bus then holds still on the screen for BUS_DRIVE at its pace, which is the
// time there is to read its side.
const BUS_RIDE_AT = 60;
const BUS_DRIVE = 200;
const BUS_PACE = 1.25;
// A dash is low and quick: under anything hung or flying at head height.
export const DASH_PACE = 1.7;
// The underside of what she dashes under, above the ground she is on: clear
// of her dash (DASH_HEIGHT and its outline), into her when she stands.
export const DUCK_CLEAR = 17;
const ZONE_WIDTH = 136;
const COLUMN_PITCH = 56;

// A bus grows a deck for every four departures it has to carry.
export function busRows(board: BusBoard) {
  return Math.min(3, Math.max(1, Math.ceil(board.times.length / 4)));
}
export function busHeight(rows: number) {
  return 30 + rows * 17;
}

export type GroundSkin = 'grass' | 'road' | 'stone' | 'ice' | 'wood' | 'block' | 'column' | 'column-hot' | 'sand' | 'cobble' | 'autumn';
export type Ground = { x: number; w: number; top: number; skin: GroundSkin; night: boolean; hidden: boolean; thin: boolean; crumble: boolean; fall: number };
// 'surf' is riding a moving bus standing up; 'duck' is getting down low on it.
// 'vault' is over a thing on her paws, 'climb' is the leap to a ledge and the
// pull up onto it, and 'roll' is how she takes a long drop.
// 'wait' is standing at a stop for a late bus, tapping her foot.
export type Pose = 'run' | 'slide' | 'hang' | 'float' | 'spin' | 'dash' | 'surf' | 'duck' | 'vault' | 'climb' | 'roll' | 'wait';
// `up` and `down` are a vault's: how far she takes to rise to the top of the
// thing and to come down off it, with the flat of the vault between them.
export type Jump = { x0: number; x1: number; h: number; pose: Pose; y0: number; y1: number; up: number; down: number };
// A hold with a pose is one she is seen to wait out in it.
export type Hold = { x: number; seconds: number; hidden: boolean; pose?: Pose };
export type Zone = { x0: number; x1: number; speed: number; pose: Pose };
// A coin taken is kept a moment, for the drawing to fly it up and sparkle it out.
export type Coin = { x: number; y: number; taken: boolean; takenAt: number };
export const COIN_FADE = 0.5;
// Dust where she leaves the ground and where she comes down on it.
export type Puff = { x: number; y: number; at: number; landing: boolean };
export const PUFF_SECONDS = 0.35;
// A jump that begins this soon after a landing is the next of a run of them,
// and is turned as a somersault.
export const CHAIN_SECONDS = 0.3;
// A landing from this far up, or out of a barrel, is rolled out of: once over
// along the ground in this long, when there is this much ground to do it on.
export const ROLL_DROP = 34;
export const ROLL_SECONDS = 0.3;
const ROLL_ROOM = 20;
// A ledge is caught `GRAB` short of its face, her feet `HANG` below its top.
// She hangs there a beat and is then over the edge at a crawl: the pull up.
export const HANG = 11;
export const GRAB = 5;
export const HANG_SECONDS = 0.1;
const CLIMB_PACE = 0.31;
// The least a ledge rises above her for it to be climbed, not jumped onto.
const CLIMB_RISE = 16;
// Where she is on the screen is eased toward this many pixels ahead of her
// usual place, by what she is doing: a dash surges forward, and the level
// drifts on past her while she is hauling herself up a ledge.
const LEAD: Partial<Record<Pose, number>> = { dash: 12, slide: 8, hang: 8, vault: 4, float: -6, climb: -8 };
const LEAD_RATE = 7;
// What stands in the way. The class decides how high the jump over it is; the
// skin and the ramp are numbers the drawing turns into one of many looks.
// A flyer is in the air: the ones at head height are dashed under, the ones
// that come down to land are jumped.
export type ThingClass = 'low' | 'tall' | 'critter' | 'snowman' | 'flyer';
// `driver` picks who is at the wheel; `seed` who else is on board, and where.
// A late bus is not at its stop when she gets there: she waits at `waitX`
// while it drives in, and `late` is how many minutes late it says it is.
export type BusProp = {
  kind: 'bus'; x: number; x0: number; x1: number; board: BusBoard; rows: number; height: number; livery: number; driver: number; seed: number;
  waitX: number | null; late: number;
};
// `x` is where she meets it. `rush` is how much faster than her it closes
// the distance, coming the other way: 0 stands still. `swoop` is how steeply
// a flyer comes down to its line and leaves it again. A thing `carried` on a
// bus rides it, and is met once the bus has stopped.
export type Thing = {
  kind: 'thing'; x: number; y: number; cls: ThingClass; skin: number; ramp: number; squashAt: number | null; wiggle: boolean;
  rush: number; reach: number; swoop: number; carried: BusProp | null;
};
export type Prop =
  | Thing
  | BusProp
  | { kind: 'stop'; x: number; line: string }
  | { kind: 'spring'; x: number; y: number }
  // A forecast hour's sky: its light, and how high the sun and moon are in it.
  | { kind: 'weather'; x: number; w: number; wet: boolean; snow: boolean; fog: boolean; night: boolean; light: Light; sun: number | null; moon: number | null }
  // Where the rain stops and the sun comes out, an arc over the hours.
  | { kind: 'rainbow'; x: number; w: number }
  | { kind: 'gate'; x: number; top: number; hour: HourFact }
  | { kind: 'lamp'; x: number; y: number }
  | { kind: 'puddle'; x: number; y: number }
  | { kind: 'day'; x: number; top: number; day: DayFact; hot: boolean }
  | { kind: 'barrel'; x: number }
  | { kind: 'spikes'; x: number; w: number; skin: number }
  // A shelter with a departure board on its roof, too low to run under.
  // `livery` is which of the watched boards it is, for its line's colour.
  | { kind: 'gantry'; x: number; w: number; line: string; destination: string; clock: string; livery: number }
  | { kind: 'raft'; x: number; x0: number; x1: number }
  | { kind: 'zip'; x: number; w: number; drop: number }
  // Words in the air over an obstacle. With a `line` it is a sign for that
  // bus: its number in its colour, and `text` is where it is going.
  | { kind: 'tag'; x: number; y: number; text: string; line?: string; livery?: number }
  // Hung across her way at head height: dashed under. `y` is its underside.
  | { kind: 'beam'; x: number; w: number; y: number; skin: number }
  // A low roof over a stretch of ground, dashed through.
  | { kind: 'tunnel'; x: number; w: number; skin: number }
  // What the backdrop of a stretch of level is, rolled for every section.
  | { kind: 'scenery'; x: number; w: number; theme: number };

// Something crossing the far sky, a few times a minute and never the same.
// The ghost bus is the one that carries words: a departure that was cancelled.
// A ghost bus also says which bus it was, each part for its own place on the
// sign, and which of the ways a bus can be taken from the world it went by.
export type Visitor = { kind: number; at: number; y: number; text: string; line: string; destination: string; clock: string; livery: number; look: number };
export const VISITORS = 7;
export const GHOST_LOOKS = 5;
export const GHOST_BUS = VISITORS;
// On their days: the nisse's sleigh all December, a witch at Halloween.
export const SLEIGH = VISITORS + 1;
export const WITCH = VISITORS + 2;
const SPECIAL_VISITORS = [GHOST_BUS, SLEIGH, WITCH];
const DECEMBER: readonly string[] = ['december', 'advent-1', 'advent-2', 'advent-3', 'advent-4', 'lucia', 'winter-solstice', 'christmas-eve', 'christmas-day'];
// How long one takes to cross, whatever it is: the drawing sets its speed by this.
export const VISITOR_SECONDS = 24;

export type Level = {
  seed: number;
  grounds: Ground[]; props: Prop[]; coins: Coin[]; jumps: Jump[]; holds: Hold[]; zones: Zone[]; marks: number[];
  // The generator's cursor: where the next section starts, how many seconds
  // of running have been laid down, and where in the running order it is.
  genX: number; genT: number; cycleT: number; section: number; cycles: number; bag: number[];
  // Where in the wardrobe this level starts: her look is this plus the loop.
  wardrobe: number;
  // The ground the bag's obstacles stand on, and the backdrop last rolled.
  turf: GroundSkin; theme: number;
  // The runner.
  x: number; y: number; jump: Jump | null; holdLeft: number; holdPose: Pose | null; hidden: boolean; pose: Pose; airborne: boolean;
  // When she last came down and how she took it, and how many jumps in a row
  // this one is (0 for the first).
  landedAt: number; landing: 'squash' | 'roll'; chain: number; puffs: Puff[];
  // How far into the stretch she is sliding, dashing or riding through she
  // is, and how far from its end: a move has a way in and a way out.
  zoneIn: number; zoneLeft: number;
  // How far ahead of her usual place on the screen she is, eased.
  lead: number;
  time: number; cycleStart: number;
  // How far she has come in all, which is what the far hills scroll by.
  travel: number;
  // The weather of the forecast hour she is standing in, or null between them.
  weather: { wet: boolean; snow: boolean; fog: boolean; night: boolean } | null;
  visitor: Visitor | null;
  // How many ghost buses have crossed: each goes a different way from the last.
  ghosts: number;
  // Counted, never expected: a step onto nothing, or a jump that began late.
  faults: number;
};

export function createLevel(seed: number): Level {
  const level: Level = {
    seed: seed >>> 0,
    grounds: [], props: [], coins: [], jumps: [], holds: [], zones: [], marks: [],
    genX: 0, genT: 0, cycleT: 0, section: 0, cycles: 0, bag: [], wardrobe: 0, turf: 'grass', theme: 0,
    x: 0, y: BASE, jump: null, holdLeft: 0, holdPose: null, hidden: false, pose: 'run', airborne: false, landedAt: -9, landing: 'squash', chain: 0, puffs: [],
    zoneIn: 0, zoneLeft: 0, lead: 0,
    time: 0, cycleStart: 0, travel: 0, weather: null, visitor: null, ghosts: seed % GHOST_LOOKS, faults: 0,
  };
  level.wardrobe = pick(level, 0, 59);
  ground(level, -LEVEL_WIDTH, LEVEL_WIDTH, BASE, 'grass');
  return level;
}

// ---------- the generator's tools ----------

function random(l: Level) {
  l.seed = (Math.imul(l.seed, 1664525) + 1013904223) >>> 0;
  return l.seed / 4294967296;
}
const pick = (l: Level, from: number, to: number) => from + Math.floor(random(l) * (to - from + 1));

function ground(l: Level, x: number, w: number, top: number, skin: GroundSkin, extra: Partial<Ground> = {}) {
  l.grounds.push({ x, w, top, skin, night: false, hidden: false, thin: false, crumble: false, fall: 0, ...extra });
}
const jump = (x0: number, x1: number, h: number, pose: Pose = 'run'): Jump => ({ x0, x1, h, pose, y0: 0, y1: 0, up: 0, down: 0 });
// How far before a thing she is flat out over it and how far past it she
// still is, from its edges: the room her body takes, her chest first and her
// tucked feet last.
const VAULT_BEHIND = 8, VAULT_AHEAD = 5;
// A vault keeps her speed and adds to it: it is quicker than the run up to it.
export const VAULT_PACE = 1.3;
// Where across the top her paws let go, and how far the push lifts her after.
export const VAULT_PLANT = 0.64;
const VAULT_PUSH = 3;
// Over a thing with her paws on top of it. The arc rises to the thing's own
// height and no higher, holds there while her paws are on it, lifts a little
// as she pushes off, and comes down. `pace` is the pace she is already going
// at. Returns the seconds it takes over running the same ground: fewer.
function vault(l: Level, over: Thing, pace = 1) {
  const size = thingSize(over.cls, over.skin), half = Math.ceil(size.width / 2), h = size.height + 1;
  const up = Math.max(10, Math.round(h * 0.55)), down = Math.max(14, Math.round(h * 0.6));
  const x0 = over.x - half - VAULT_BEHIND - up, x1 = over.x + half + VAULT_AHEAD + down;
  l.jumps.push({ ...jump(x0, x1, h, 'vault'), up, down });
  l.zones.push({ x0, x1, speed: pace * VAULT_PACE, pose: 'vault' });
  return (x1 - x0) / (SPEED * pace * VAULT_PACE) - (x1 - x0) / (SPEED * pace);
}
// Over a thing that stands still: vaulted if it can be held, and jumped from
// `x0` to `x1` if it cannot -- a creature, or a cactus. Returns the seconds it
// takes over running the same ground.
function clear(l: Level, over: Thing, x0: number, x1: number, h: number, pace = 1) {
  if (thingGrip(over.cls, over.skin)) return vault(l, over, pace);
  l.jumps.push(jump(x0, x1, h));
  return 0;
}
// Where a coin hangs over a thing: in the way of the vault, or `jumped` up in
// the way of the jump.
const coinOver = (over: Thing, jumped: number) => coin(over.x, over.y - (thingGrip(over.cls, over.skin) ? thingSize(over.cls, over.skin).height + 13 : jumped));
// Up a ledge whose face is at `wall`, from a take-off at `from`: the leap, the
// beat hanging from its lip, and the pull up. Returns the seconds it takes
// over running the same ground.
function climb(l: Level, from: number, wall: number) {
  l.jumps.push(jump(from, wall, 0, 'climb'));
  l.holds.push({ x: wall - GRAB, seconds: HANG_SECONDS, hidden: false });
  l.zones.push({ x0: wall - GRAB, x1: wall, speed: CLIMB_PACE, pose: 'climb' });
  return HANG_SECONDS + GRAB / (SPEED * CLIMB_PACE) - GRAB / SPEED;
}
const coin = (x: number, y: number): Coin => ({ x, y, taken: false, takenAt: 0 });
function thing(l: Level, x: number, y: number, cls: ThingClass, extra: Partial<Thing> = {}): Thing {
  return {
    kind: 'thing', x, y, cls, skin: pick(l, 0, 999), ramp: pick(l, 0, 999), squashAt: null, wiggle: cls === 'critter' || cls === 'flyer',
    rush: 0, reach: FLYER_REACH, swoop: 0, carried: null, ...extra,
  };
}
// How far ahead of where it is met a thing that comes at her starts from.
const FLYER_REACH = 220;
// A flyer at head height, met at `x` over ground at `top`: it comes in from
// high up or straight along, fast or hovering.
function flyer(l: Level, x: number, top: number) {
  const rush = [0, 0.6, 1, 1.5][pick(l, 0, 3)];
  return thing(l, x, top - DUCK_CLEAR, 'flyer', { rush, swoop: rush ? [0, 0.3, 0.5][pick(l, 0, 2)] : 0 });
}
// Something hung at head height across `w` of the way.
function beam(l: Level, x: number, w: number, top: number): Prop {
  return { kind: 'beam', x, w, y: top - DUCK_CLEAR, skin: pick(l, 0, 999) };
}
// A dash under something met at `at`: low from a little before it to a little
// after, at `pace`. Returns how far the dash goes.
const DASH_BEFORE = 34, DASH_AFTER = 30;
function dash(l: Level, at: number, pace = DASH_PACE, before = DASH_BEFORE, after = DASH_AFTER, pose: Pose = 'dash') {
  l.zones.push({ x0: at - before, x1: at + after, speed: pace, pose });
  return before + after;
}
// A spring is hopped onto, not walked into: a short jump lands her on its pad,
// and the jump the caller pushes next starts from there.
export const SPRING_HEIGHT = 7;
function spring(l: Level, x: number, y: number) {
  l.props.push({ kind: 'spring', x, y });
  ground(l, x - 4, 8, y - SPRING_HEIGHT, 'grass', { hidden: true });
  l.jumps.push(jump(x - 24, x, 12));
}
// Lay down running time: `length` pixels at `speed` times the usual pace.
function run(l: Level, length: number, speed = 1) {
  l.genT += length / (SPEED * speed);
}

// ---------- the sections that carry information ----------

// She springs at the back of the waiting bus, catches the edge of its roof and
// pulls herself up, walks along the roof to her place, and it carries her: held still on the screen, so the times on its
// side can be read, while the street goes by behind it. She does not run while
// it drives: she surfs it, and runs on only once it has stopped. The roof is
// not quiet: birds come down to land on it and are jumped, birds and low
// branches come at head height and she ducks, and something rides up front.
// How long she waits at the stop for a late bus, and how far back along the
// road it comes from: off the left of the screen.
export const LATE_WAIT = 2.4;
export const LATE_DRIVE_IN = 470;
const LATE_AWAY = 5000;
// The share of the wait it takes to arrive; the rest it stands with its doors open.
export const LATE_ARRIVE = 0.7;
function genBus(l: Level, board: BusBoard, livery: number) {
  const x = l.genX, rows = busRows(board), height = busHeight(rows), top = BASE - height;
  // Every late bus is waited for: a bad evening stretches the loop, which may
  // run to two minutes.
  const first = board.times.find(time => !time.cancelled), late = first?.late ? Math.max(1, first.delay ?? 0) : 0;
  // Room past its front for her to come down off it and roll.
  const x0 = x + 70, x1 = x0 + BUS_DRIVE, length = 70 + BUS_DRIVE + BUS_WIDTH + 46;
  const ridden = BUS_DRIVE + BUS_WIDTH - 8 - BUS_RIDE_AT;
  ground(l, x, length, BASE, 'road');
  // The road ahead of a bus is clear: nothing stands where it will drive.
  l.props.push({ kind: 'stop', x: x + 4, line: board.line });
  // A late bus is waited for, at the stop, before she springs at it.
  const waitX = late ? x + 2 : null;
  if (waitX !== null) {
    l.holds.push({ x: waitX, seconds: LATE_WAIT, hidden: false, pose: 'wait' });
    l.genT += LATE_WAIT;
  }
  spring(l, x0 - 36, BASE);
  ground(l, x0, BUS_DRIVE + BUS_WIDTH, top, 'road', { hidden: true });
  l.genT += climb(l, x0 - 36, x0);
  l.zones.push(
    { x0: x0 + BUS_RIDE_AT, x1: x1 + BUS_RIDE_AT, speed: BUS_PACE, pose: 'surf' },
    { x0: x1 + BUS_RIDE_AT, x1: x1 + BUS_WIDTH - 8, speed: BUS_PACE, pose: 'run' },
  );
  const bus: BusProp = { kind: 'bus', x: x1, x0, x1, board, rows, height, livery, driver: pick(l, 0, 999), seed: pick(l, 0, 9999), waitX, late };
  l.props.push(bus);
  roof(l, bus, top);
  l.jumps.push(jump(x1 + BUS_WIDTH - 8, x1 + BUS_WIDTH + 26, Math.round(height * 0.34) + 2));
  l.genX += length;
  run(l, length - ridden);
  run(l, ridden, BUS_PACE);
}

// What happens on a bus's roof: two moments while it drives and one on the
// walk to the front once it has stopped. At least one of them is something.
const ROOF_JUMP = 28;
function roof(l: Level, bus: BusProp, top: number) {
  const moments = [bus.x0 + 112, bus.x0 + 204].map(at => ({ at, what: pick(l, 0, 3) }));
  const riding = pick(l, 0, 3) > 0 || moments.every(moment => moment.what === 3);
  for (const { at, what } of moments) {
    if (what === 0) {
      // A bird glides down onto the roof and comes along it at her.
      l.props.push(thing(l, at, top, 'flyer', { rush: [0.4, 0.8][pick(l, 0, 1)], swoop: 0.45 }));
      l.jumps.push(jump(at - 26, at + 26, ROOF_JUMP));
    } else if (what === 1) {
      l.props.push(flyer(l, at, top));
      dash(l, at, BUS_PACE, 30, 26, 'duck');
    } else if (what === 2) {
      const w = pick(l, 10, 30);
      l.props.push(beam(l, at, w, top));
      dash(l, at, BUS_PACE, 30, w + 22, 'duck');
    }
  }
  if (riding) {
    // Up front, riding along: met once the bus has stopped and she walks on.
    const offset = pick(l, 130, 180), cls = pick(l, 0, 1) ? 'critter' : 'low';
    const rider = thing(l, bus.x1 + offset, top, cls, { carried: bus });
    l.props.push(rider);
    l.genT += clear(l, rider, bus.x1 + offset - 26, bus.x1 + offset + 26, ROOF_JUMP, BUS_PACE);
  }
}

// Six stretches of ground, one per forecast hour, each as high as it is warm
// and each with that hour's weather falling on it.
function genHours(l: Level, hours: HourFact[]) {
  const temperatures = hours.map(hour => hour.temperature);
  const coldest = Math.min(...temperatures);
  const scale = Math.min(5, 30 / Math.max(1, Math.max(...temperatures) - coldest));
  // `free` is where the hour before is done with her: where its own move ends.
  let previous = BASE, free = l.genX - 40;
  const step = (x: number, top: number) => {
    if (top === previous) return;
    const from = Math.max(free + 2, x - 26);
    // A long way up is a ledge: caught and climbed, if there is the run-up for it.
    if (previous - top >= CLIMB_RISE && x - GRAB - from >= 12) l.genT += climb(l, from, x);
    // A long way down is stepped off.
    else if (top - previous >= 12) l.jumps.push(jump(x - 2, x + 20, 3));
    // Up or down, the arc has a corner to clear: the one ahead or the one behind.
    else l.jumps.push(jump(x - 12, x + 12, Math.max(14, Math.round(Math.abs(previous - top) * 0.6) + 10)));
  };
  hours.forEach((hour, index) => {
    const x = l.genX, top = Math.round(BASE - 4 - (hour.temperature - coldest) * scale);
    const wet = WET_KINDS.includes(hour.kind), snow = hour.kind === 'snow', frozen = hour.temperature <= 0 && !wet && !snow;
    const lay = (from: number, to: number) => ground(l, x + from, to - from, top, frozen || snow ? 'ice' : l.turf, { night: hour.night });
    l.props.push({
      kind: 'weather', x, w: ZONE_WIDTH, wet, snow, fog: hour.kind === 'fog', night: hour.night,
      light: hour.light ?? (hour.night ? 'night' : 'day'), sun: hour.sun ?? null, moon: hour.moon ?? null,
    });
    // Rain that gives way to a dry hour in daylight leaves a rainbow over the two.
    const after = hours[index + 1];
    if (wet && after && !WET_KINDS.includes(after.kind) && after.kind !== 'snow' && after.kind !== 'fog' && !after.night) {
      l.props.push({ kind: 'rainbow', x: x + 40, w: ZONE_WIDTH + 30 });
    }
    step(x, top);
    l.props.push({ kind: 'gate', x: x + 8, top, hour });
    if (hour.night) l.props.push({ kind: 'lamp', x: x + 124, y: top });
    if (frozen) {
      lay(0, ZONE_WIDTH);
      l.zones.push({ x0: x + 56, x1: x + 118, speed: 1.5, pose: 'slide' });
      free = x + 118;
      run(l, ZONE_WIDTH - 62);
      run(l, 62, 1.5);
    } else if (wet && index % 2 === 1) {
      // Under an umbrella a jump is a long slow float.
      lay(0, 66);
      lay(120, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 40, y: top });
      l.jumps.push(jump(x + 60, x + 126, 16, 'float'));
      l.zones.push({ x0: x + 60, x1: x + 126, speed: 0.7, pose: 'float' });
      free = x + 126;
      run(l, ZONE_WIDTH - 66);
      run(l, 66, 0.7);
    } else if (wet) {
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 46, y: top }, thing(l, x + 84, top, 'critter'), { kind: 'puddle', x: x + 114, y: top });
      l.jumps.push(jump(x + 58, x + 110, 30));
      free = x + 110;
      run(l, ZONE_WIDTH);
    } else if (snow) {
      lay(0, ZONE_WIDTH);
      l.props.push(thing(l, x + 84, top, 'snowman'));
      l.jumps.push(jump(x + 54, x + 114, 40));
      free = x + 114;
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 0) {
      lay(0, 70);
      lay(106, ZONE_WIDTH);
      l.jumps.push(jump(x + 64, x + 112, 18));
      l.coins.push(coin(x + 88, top - 30));
      free = x + 112;
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 1 && pick(l, 0, 2) === 0) {
      lay(0, ZONE_WIDTH);
      l.props.push(flyer(l, x + 84, top));
      const dashed = dash(l, x + 84);
      free = x + 84 + DASH_AFTER;
      run(l, ZONE_WIDTH - dashed);
      run(l, dashed, DASH_PACE);
    } else {
      // Something in the way: furniture is vaulted, a creature or a cactus jumped.
      const tall = index % 3 !== 1, standing = thing(l, x + 84, top, tall ? 'tall' : pick(l, 0, 1) ? 'low' : 'critter');
      lay(0, ZONE_WIDTH);
      l.props.push(standing);
      l.genT += tall ? clear(l, standing, x + 54, x + 114, 44) : clear(l, standing, x + 58, x + 110, 30);
      free = l.jumps[l.jumps.length - 1].x1;
      run(l, ZONE_WIDTH);
    }
    previous = top;
    l.genX += ZONE_WIDTH;
  });
  step(l.genX, BASE);
  ground(l, l.genX, 30, BASE, l.turf);
  l.genX += 30;
  run(l, 30);
}

// Seven columns standing in the water, one a day, each as tall as the day is
// warm and with the day written down its face: the name, the weather, the
// high and the low. She crosses the week from top to top.
function genWeek(l: Level, days: DayFact[]) {
  const x = l.genX, first = x + 86;
  const highs = days.map(day => day.high);
  const coolest = Math.min(...highs), warmest = Math.max(...highs);
  const scale = Math.min(3, 24 / Math.max(1, warmest - coolest));
  const tops = highs.map(high => Math.round(BASE - 50 - (high - coolest) * scale));
  const hottest = highs.indexOf(warmest);
  // An arc from one height to another has to clear the corner it leaves or the
  // corner it reaches, whichever is the higher.
  const over = (from: number, to: number) => Math.max(14, Math.round(Math.abs(from - to) * 0.5) + 8);
  ground(l, x, 56, BASE, 'stone');
  spring(l, x + 34, BASE);
  l.jumps.push(jump(x + 34, first - 16, Math.max(16, Math.round((BASE - tops[0]) * 0.36) + 6)));
  days.forEach((day, index) => {
    const cx = first + index * COLUMN_PITCH, top = tops[index], last = index === days.length - 1;
    ground(l, cx - COLUMN_WIDTH / 2, COLUMN_WIDTH, top, 'column');
    l.props.push({ kind: 'day', x: cx, top, day, hot: index === hottest });
    if (last) l.jumps.push(jump(cx, cx + 54, Math.round((BASE - top) * 0.45) + 2));
    // A much warmer day is a column too tall to land on: its edge is caught.
    else if (top - tops[index + 1] >= CLIMB_RISE) l.genT += climb(l, cx, cx + COLUMN_PITCH - COLUMN_WIDTH / 2);
    else l.jumps.push(jump(cx, cx + COLUMN_PITCH, over(top, tops[index + 1])));
  });
  const end = first + (days.length - 1) * COLUMN_PITCH + 34;
  ground(l, end, 50, BASE, 'stone');
  const length = end + 50 - x;
  l.genX += length;
  run(l, length);
}

// ---------- the bag of obstacles ----------

// Coins set out as a digit, three wide and five tall.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

type Feature = { seconds: number; build: (l: Level, x: number, facts: LevelFacts) => [length: number, seconds: number] };

// Each lays its own lead-in of flat ground, the obstacle and the move that
// clears it, and says how long it is and how long it takes. `seconds` is the
// most it can take, for deciding whether it still fits.
export const FEATURES: Record<string, Feature> = {
  gap: { seconds: 1.1, build: (l, x) => {
    const gap = pick(l, 26, 38);
    ground(l, x, 24, BASE, l.turf);
    l.jumps.push(jump(x + 20, x + 30 + gap, 18));
    l.coins.push(coin(x + 24 + gap / 2, BASE - 26));
    return [24 + gap, (24 + gap) / SPEED];
  } },
  // Something low in the way: a creature is jumped, furniture vaulted.
  hop: { seconds: 1.05, build: (l, x) => {
    const standing = thing(l, x + 30, BASE, pick(l, 0, 1) ? 'critter' : 'low');
    ground(l, x, 62, BASE, l.turf);
    l.props.push(standing);
    l.coins.push(coinOver(standing, 44));
    return [62, 62 / SPEED + clear(l, standing, x + 4, x + 56, 30)];
  } },
  // Something tall: up it and over with her paws on its top.
  vault: { seconds: 1.2, build: (l, x) => {
    const standing = thing(l, x + 34, BASE, 'tall');
    ground(l, x, 70, BASE, l.turf);
    l.props.push(standing);
    l.coins.push(coinOver(standing, 58));
    return [70, 70 / SPEED + clear(l, standing, x + 4, x + 64, 44)];
  } },
  // Two things to vault, one after the other, without breaking stride.
  hurdles: { seconds: 2.05, build: (l, x) => {
    const lows = SKINS.low.map((_, skin) => skin).filter(skin => thingGrip('low', skin));
    let seconds = 122 / SPEED;
    ground(l, x, 122, BASE, l.turf);
    for (const at of [x + 30, x + 92]) {
      const standing = thing(l, at, BASE, 'low', { skin: lows[pick(l, 0, lows.length - 1)] });
      l.props.push(standing);
      seconds += vault(l, standing);
      l.coins.push(coinOver(standing, 0));
    }
    return [122, seconds];
  } },
  // She lands on it, it flattens, and she bounces on.
  stomp: { seconds: 1.45, build: (l, x) => {
    ground(l, x, 84, BASE, l.turf);
    ground(l, x + 34, 16, BASE - 9, 'grass', { hidden: true });
    l.props.push(thing(l, x + 42, BASE, 'critter', { squashAt: x + 40, wiggle: false }));
    l.jumps.push(jump(x + 10, x + 42, 20), jump(x + 42, x + 76, 22));
    return [84, 84 / SPEED];
  } },
  // A ledge too high to jump onto: caught, climbed, run along and stepped off.
  ledge: { seconds: 2.3, build: (l, x) => {
    const width = pick(l, 56, 80), rise = pick(l, 22, 34);
    ground(l, x, 34, BASE, l.turf);
    ground(l, x + 34, width, BASE - rise, 'block');
    const climbed = climb(l, x + 14, x + 34);
    l.jumps.push(jump(x + 32 + width, x + 54 + width, 3));
    for (let i = 0; i < 3; i++) l.coins.push(coin(x + 50 + i * 14, BASE - rise - 16));
    return [34 + width, (34 + width) / SPEED + climbed];
  } },
  // A wall: up its face, a stride along the top, and a long leap off it.
  wall: { seconds: 2.1, build: (l, x) => {
    const width = pick(l, 16, 24), rise = pick(l, 38, 48), far = x + 36 + width;
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, width, BASE - rise, 'block');
    ground(l, far, 40, BASE, l.turf);
    const climbed = climb(l, x + 16, x + 36);
    l.jumps.push(jump(far - 4, far + 32, 8));
    l.coins.push(coin(far + 10, BASE - rise - 10), coin(far + 22, BASE - rise + 8));
    return [76 + width, (76 + width) / SPEED + climbed];
  } },
  // Two roofs over the water, the second higher than the first: up onto one,
  // across the gap to the lip of the other, and off its far end.
  rooftops: { seconds: 3.55, build: (l, x) => {
    const low = pick(l, 22, 28), high = low + pick(l, 16, 20), gap = pick(l, 18, 24), second = x + 72 + gap, far = second + 44;
    ground(l, x, 30, BASE, l.turf);
    ground(l, x + 30, 42, BASE - low, 'block');
    ground(l, second, 44, BASE - high, 'block');
    ground(l, far, 36, BASE, l.turf);
    const climbed = climb(l, x + 10, x + 30) + climb(l, x + 68, second);
    l.jumps.push(jump(far - 4, far + 30, 8));
    l.coins.push(coin(x + 52, BASE - low - 16), coin(second + 22, BASE - high - 16));
    return [far + 36 - x, (far + 36 - x) / SPEED + climbed];
  } },
  islands: { seconds: 1.55, build: (l, x) => {
    ground(l, x, 26, BASE, l.turf);
    ground(l, x + 48, 20, BASE, l.turf);
    l.jumps.push(jump(x + 22, x + 56, 16), jump(x + 62, x + 96, 16));
    l.coins.push(coin(x + 38, BASE - 24), coin(x + 80, BASE - 24));
    return [90, 90 / SPEED];
  } },
  // The planks drop into the water behind her.
  bridge: { seconds: 2.35, build: (l, x) => {
    ground(l, x, 26, BASE, l.turf);
    for (let i = 0; i < 8; i++) ground(l, x + 26 + i * 14, 14, BASE, 'wood', { thin: true, crumble: true });
    return [138, 138 / SPEED];
  } },
  // Into the barrel, a pause, and out over the spikes in one long arc.
  cannon: { seconds: 3.5, build: (l, x) => {
    ground(l, x, 176, BASE, l.turf);
    l.props.push({ kind: 'barrel', x: x + 18 }, { kind: 'spikes', x: x + 44, w: 100, skin: pick(l, 0, 999) });
    l.holds.push({ x: x + 18, seconds: 0.5, hidden: true });
    l.jumps.push(jump(x + 18, x + 160, 60, 'spin'));
    return [176, 176 / SPEED + 0.5];
  } },
  // A departure sign hung too low to run under.
  gantry: { seconds: 2.8, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    ground(l, x, 206, BASE, l.turf);
    l.props.push({
      kind: 'gantry', x: x + 12, w: 182, line: board?.line ?? 'BUS', destination: board?.destination ?? '', livery: board ? facts.boards.indexOf(board) : LIVERY_NONE,
      clock: board?.times.find(time => !time.cancelled)?.clock ?? '--:--',
    });
    // Under it on her back, or in one low dash.
    const pace = pick(l, 0, 1) ? 1.25 : DASH_PACE;
    l.zones.push({ x0: x + 6, x1: x + 200, speed: pace, pose: pace === DASH_PACE ? 'dash' : 'slide' });
    return [206, 12 / SPEED + 194 / (SPEED * pace)];
  } },
  raft: { seconds: 3.6, build: (l, x) => {
    ground(l, x, 26, BASE, l.turf);
    ground(l, x + 26, 150, BASE, 'wood', { hidden: true });
    l.props.push({ kind: 'raft', x: x + 140, x0: x + 26, x1: x + 140 });
    l.zones.push({ x0: x + 26, x1: x + 176, speed: 0.8, pose: 'run' });
    return [176, 26 / SPEED + 150 / (SPEED * 0.8)];
  } },
  // Up the tower, then down the wire over the water.
  zip: { seconds: 3.1, build: (l, x) => {
    ground(l, x, 36, BASE, l.turf);
    ground(l, x + 36, 42, BASE - 42, 'wood');
    ground(l, x + 204, 16, BASE, l.turf);
    l.props.push({ kind: 'zip', x: x + 72, w: 140, drop: 42 });
    const climbed = climb(l, x + 16, x + 36);
    l.jumps.push(jump(x + 72, x + 212, 0, 'hang'));
    l.zones.push({ x0: x + 72, x1: x + 212, speed: 1.6, pose: 'hang' });
    return [220, 80 / SPEED + 140 / (SPEED * 1.6) + climbed];
  } },
  // A spring throws her through the minutes to the next bus, set out in coins.
  minutes: { seconds: 2.1, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    const next = board?.times.find(time => !time.cancelled);
    ground(l, x, 122, BASE, l.turf);
    spring(l, x + 30, BASE);
    if (board) l.props.push({ kind: 'tag', x: x + 70, y: BASE - 112, text: board.destination, line: board.line, livery: facts.boards.indexOf(board) }, { kind: 'tag', x: x + 70, y: BASE - 42, text: 'MIN' });
    l.jumps.push(jump(x + 30, x + 110, 58));
    const digits = next ? String(Math.min(99, next.minutes)) : '';
    [...digits].forEach((digit, index) => {
      const left = x + 70 - (digits.length * 28 - 12) / 2 + index * 28;
      for (let cell = 0; cell < 15; cell++) {
        if (DIGITS[Number(digit)][cell] === '1') l.coins.push(coin(left + (cell % 3) * 8, BASE - 88 + Math.floor(cell / 3) * 8));
      }
    });
    return [122, 122 / SPEED];
  } },
  // A long gap, crossed slowly under a bunch of balloons.
  balloons: { seconds: 2.9, build: (l, x) => {
    ground(l, x, 24, BASE, l.turf);
    l.jumps.push(jump(x + 20, x + 142, 30, 'float'));
    l.zones.push({ x0: x + 20, x1: x + 142, speed: 0.75, pose: 'float' });
    for (let i = 0; i < 4; i++) l.coins.push(coin(x + 46 + i * 24, BASE - 34 - (i === 1 || i === 2 ? 8 : 0)));
    return [134, 20 / SPEED + 114 / (SPEED * 0.75)];
  } },
  // Something flying at her head: under it in a dash, through a line of coins.
  swoop: { seconds: 1.25, build: (l, x) => {
    ground(l, x, 100, BASE, l.turf);
    l.props.push(flyer(l, x + 60, BASE));
    const dashed = dash(l, x + 60);
    for (let i = -1; i <= 1; i++) l.coins.push(coin(x + 60 + i * 18, BASE - 8));
    return [100, (100 - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // Something hung across the way: a log, a pipe, a sign, bunting, a branch.
  hung: { seconds: 1.45, build: (l, x) => {
    const w = pick(l, 12, 30), length = 44 + w + 50;
    ground(l, x, length, BASE, l.turf);
    l.props.push(beam(l, x + 44, w, BASE));
    const dashed = dash(l, x + 44, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A low roof over the ground -- a hollow log, a drain, a hedge -- dashed through.
  tunnel: { seconds: 2, build: (l, x) => {
    const w = pick(l, 60, 110), length = 40 + w + 40;
    ground(l, x, length, BASE, l.turf);
    l.props.push({ kind: 'tunnel', x: x + 40, w, skin: pick(l, 0, 999) });
    const dashed = dash(l, x + 40, DASH_PACE, DASH_BEFORE, w + DASH_AFTER);
    for (let i = 0; i < 3; i++) l.coins.push(coin(x + 40 + Math.round(w * (i + 1) / 4), BASE - 8));
    return [length, (length - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
  // A creature that sees her coming and runs at her: jumped as it passes under.
  charge: { seconds: 1.4, build: (l, x) => {
    ground(l, x, 84, BASE, l.turf);
    l.props.push(thing(l, x + 44, BASE, 'critter', { rush: [0.7, 1.2][pick(l, 0, 1)], reach: 40 }));
    l.jumps.push(jump(x + 18, x + 70, 30));
    l.coins.push(coin(x + 44, BASE - 44));
    return [84, 84 / SPEED];
  } },
  // A flock: one high, one landing, one high. Dash, jump, dash.
  flock: { seconds: 2.65, build: (l, x) => {
    ground(l, x, 210, BASE, l.turf);
    l.props.push(flyer(l, x + 50, BASE), thing(l, x + 120, BASE, 'flyer', { rush: 0.5, swoop: 0.4 }), flyer(l, x + 180, BASE));
    const dashed = dash(l, x + 50) + dash(l, x + 180);
    l.jumps.push(jump(x + 94, x + 146, 28));
    return [210, (210 - dashed) / SPEED + dashed / (SPEED * DASH_PACE)];
  } },
};
const FEATURE_NAMES = Object.keys(FEATURES);
// The flat ground after an obstacle, and the least of a stretch worth starting
// another obstacle in.
const BREATHER = 0.9;

// A stretch of obstacles that takes `seconds` to run. The bag is shuffled and
// emptied before it is refilled, so nothing comes back until all have been;
// one that does not fit what is left of the stretch waits in the bag.
function genStretch(l: Level, seconds: number, facts: LevelFacts) {
  let x = l.genX, left = seconds;
  for (;;) {
    if (!l.bag.length) {
      l.bag = FEATURE_NAMES.map((_, index) => index);
      for (let i = l.bag.length - 1; i > 0; i--) {
        const j = pick(l, 0, i);
        [l.bag[i], l.bag[j]] = [l.bag[j], l.bag[i]];
      }
    }
    const fits = (index: number) => FEATURES[FEATURE_NAMES[index]].seconds + BREATHER <= left;
    const at = l.bag.findIndex(fits);
    // Nothing waiting fits: anything that does is better than running on the
    // flat, and any of them rather than the same one every time.
    const others = at >= 0 ? [] : FEATURE_NAMES.map((_, index) => index).filter(fits);
    const drawn = at >= 0 ? l.bag.splice(at, 1)[0] : others.length ? others[pick(l, 0, others.length - 1)] : undefined;
    if (drawn === undefined) break;
    const [length, took] = FEATURES[FEATURE_NAMES[drawn]].build(l, x, facts);
    x += length;
    left -= took;
    const flat = pick(l, 28, 40);
    ground(l, x, flat, BASE, l.turf);
    x += flat;
    left -= flat / SPEED;
  }
  const rest = Math.max(0, Math.round(left * SPEED));
  ground(l, x, rest, BASE, l.turf);
  l.genT += seconds - left + rest / SPEED;
  l.genX = x + rest;
}

// The running order of one minute. The last stretch takes whatever the
// sections before it left, which is what holds the loop to its length whatever
// the data made of them.
// Every section is under its own backdrop, never the one before it: a town,
// a forest, a city, a harbour, mountains. The bag's obstacles stand on the
// ground that goes with it.
export const THEMES = 5;
// How far ahead of her the level is always laid down, and how far behind her
// the backdrop of a stretch is remembered: the far layers of a backdrop go by
// slowly, and still show one long after its ground has gone.
export const AHEAD = LEVEL_WIDTH + 240;
export const SCENERY_BEHIND = 2300;
export const THEME_TURF: readonly GroundSkin[] = ['grass', 'autumn', 'cobble', 'sand', 'grass'];

function nextSection(l: Level, facts: LevelFacts) {
  const slot = l.section++ % 8, start = l.genX;
  l.theme = (l.theme + pick(l, 1, THEMES - 1)) % THEMES;
  l.turf = THEME_TURF[l.theme];
  if (slot === 0) {
    l.marks.push(l.genX);
    l.cycleT = l.genT;
    genBus(l, facts.boards[0], 0);
  } else if (slot === 1) genStretch(l, 3, facts);
  else if (slot === 2) genBus(l, facts.boards[1], 1);
  else if (slot === 3) genStretch(l, 3, facts);
  else if (slot === 4) { if (facts.hours.length >= 2) genHours(l, facts.hours); else genStretch(l, 8, facts); }
  else if (slot === 5) genBus(l, facts.boards[2], 2);
  else if (slot === 6) { if (facts.days.length >= 2) genWeek(l, facts.days); else genStretch(l, 6, facts); }
  else {
    genStretch(l, Math.max(2, CYCLE_SECONDS - (l.genT - l.cycleT)), facts);
    l.cycles += 1;
  }
  l.props.push({ kind: 'scenery', x: start, w: l.genX - start, theme: l.theme });
}

// ---------- the runner ----------

// The surface under a point: the highest ground there, or far below the
// screen where there is none.
export const NOTHING = 400;
// A jump may begin this far past its mark, which is a frame at the fastest she
// goes; further and she would be seen to run on air.
const LATE_PIXELS = 5;
export function surfaceAt(l: Level, x: number) {
  let y = NOTHING;
  for (const piece of l.grounds) if (x >= piece.x && x < piece.x + piece.w && piece.top < y) y = piece.top;
  return y;
}

// Where her feet are at `x` of a move: a jump is one arc, a vault rises to the
// top of the thing, holds there across it and comes down, and a climb is an
// arc to where she hangs from the lip and then straight up to it.
function pathY(move: Jump, x: number) {
  const { x0, x1, y0, y1, h } = move;
  if (move.pose === 'vault') {
    const top = y0 - h, off = x1 - move.down, across = (x - x0 - move.up) / (off - x0 - move.up);
    if (x < x0 + move.up) return y0 - h * Math.sin(Math.PI / 2 * Math.max(0, x - x0) / move.up);
    if (x > off) return top + (y1 - top) * ((x - off) / move.down) ** 2;
    return across < VAULT_PLANT ? top : top - VAULT_PUSH * Math.sin(Math.PI * (across - VAULT_PLANT) / (1 - VAULT_PLANT));
  }
  if (move.pose === 'climb') {
    const grab = x1 - GRAB, hang = y1 + HANG;
    if (x >= grab) return hang - HANG * (x - grab) / GRAB;
    const progress = Math.max(0, (x - x0) / (grab - x0)), lift = Math.max(6, (y0 - hang) / 8);
    return y0 + (hang - y0) * progress - 4 * lift * progress * (1 - progress);
  }
  const progress = Math.max(0, (x - x0) / (x1 - x0));
  return y0 + (y1 - y0) * progress - 4 * h * progress * (1 - progress);
}
// How far she has fallen by the end of a move, from the highest it took her.
function fallOf(move: Jump) {
  if (move.pose === 'vault') return move.y1 - move.y0 + move.h;
  if (move.pose === 'climb') return 0;
  const drop = move.y1 - move.y0, at = move.h > 0 ? Math.max(0, Math.min(1, (4 * move.h - drop) / (8 * move.h))) : drop > 0 ? 0 : 1;
  return move.y1 - (move.y0 + drop * at - 4 * move.h * at * (1 - at));
}
function ease(l: Level, dt: number) {
  const want = LEAD[l.pose] ?? 0;
  l.lead += (want - l.lead) * Math.min(1, dt * LEAD_RATE);
  if (Math.abs(want - l.lead) < 0.3) l.lead = want;
}

// Coordinates are brought back toward zero at the start of a loop, so a level
// that runs for weeks never does its arithmetic far from the origin.
function rebase(l: Level) {
  const by = Math.floor(l.x);
  for (const piece of l.grounds) piece.x -= by;
  for (const prop of l.props) {
    prop.x -= by;
    if (prop.kind === 'bus' || prop.kind === 'raft') { prop.x0 -= by; prop.x1 -= by; }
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

/**
 * Advance the level by `dt` seconds. Mutates it: the level is one long-lived
 * object owned by the canvas component, and a copy sixty times a second would
 * be the display's whole memory budget in garbage.
 */
export function stepLevel(l: Level, dt: number, facts: LevelFacts) {
  l.time += dt;
  while (l.genX < l.x + AHEAD) nextSection(l, facts);
  if (l.marks.length && l.x >= l.marks[0]) {
    l.marks.shift();
    l.cycleStart = l.time;
    if (!l.jump) rebase(l);
  }
  // Something crosses the far sky every so often, a different one each time.
  if (!l.visitor || l.time - l.visitor.at > VISITOR_SECONDS) {
    // Every other crossing is a special one, when there is one: a cancelled
    // departure haunts the sky as a ghost bus, the nisse drives over in
    // December and a witch flies at Halloween.
    const gone = facts.boards.flatMap((board, livery) => board.times.filter(time => time.cancelled).map(time => ({ text: board.line + ' ' + time.clock, line: board.line, destination: board.destination, clock: time.clock, livery })));
    const special = facts.special?.kind ?? '';
    const due = [...(gone.length ? [GHOST_BUS] : []), ...(DECEMBER.includes(special) ? [SLEIGH] : []), ...(special === 'halloween' ? [WITCH] : [])];
    const kind = due.length && !SPECIAL_VISITORS.includes(l.visitor?.kind ?? -1) ? due[pick(l, 0, due.length - 1)] : pick(l, 0, VISITORS - 1);
    const at = l.time + pick(l, 3, 12), y = HUD_HEIGHT + pick(l, kind === GHOST_BUS ? 22 : 10, kind === GHOST_BUS ? 40 : 46);
    const ghost = kind === GHOST_BUS ? gone[pick(l, 0, gone.length - 1)] : { text: '', line: '', destination: '', clock: '', livery: 0 };
    if (kind === GHOST_BUS) l.ghosts += 1;
    l.visitor = { kind, at, y, ...ghost, look: l.ghosts % GHOST_LOOKS };
  }
  l.weather = null;
  for (const prop of l.props) {
    if (prop.kind === 'weather' && l.x >= prop.x && l.x < prop.x + prop.w) l.weather = { wet: prop.wet, snow: prop.snow, fog: prop.fog, night: prop.night };
  }
  for (const piece of l.grounds) if (piece.crumble && l.x > piece.x + piece.w + 4) piece.fall += dt * 90;
  if (l.holdLeft > 0) {
    l.holdLeft -= dt;
    if (l.holdLeft <= 0) l.hidden = false;
    ease(l, dt);
    return;
  }
  let zone: Zone | null = null;
  for (const candidate of l.zones) if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
  const moved = SPEED * (zone?.speed ?? 1) * dt;
  l.x += moved;
  l.travel += moved;
  if (l.holds.length && l.holds[0].x <= l.x) {
    const hold = l.holds.shift()!;
    l.x = hold.x;
    l.holdLeft = hold.seconds;
    l.hidden = hold.hidden;
    l.holdPose = hold.pose ?? null;
  }
  // A jump that has landed ends before the next is looked for, so one that
  // lands on a spring leaves it again in the same step.
  if (l.jump && l.x >= l.jump.x1) {
    const done = l.jump, room = l.jumps.length ? l.jumps[0].x0 - l.x : ROLL_ROOM;
    if (done.pose === 'run' || done.pose === 'spin' || done.pose === 'vault') l.puffs.push({ x: done.x1, y: done.y1, at: l.time, landing: true });
    l.landing = (done.pose === 'spin' || (done.pose === 'run' && fallOf(done) >= ROLL_DROP)) && room >= ROLL_ROOM ? 'roll' : 'squash';
    l.jump = null;
    l.landedAt = l.time;
  }
  if (!l.jump && l.jumps.length && l.jumps[0].x0 <= l.x) {
    const next = l.jumps.shift()!;
    if (l.x - next.x0 > LATE_PIXELS) l.faults += 1;
    next.y0 = surfaceAt(l, next.x0 - 0.5);
    next.y1 = surfaceAt(l, next.x1 + 0.5);
    if (next.y0 >= NOTHING || next.y1 >= NOTHING) l.faults += 1;
    l.chain = l.time - l.landedAt <= CHAIN_SECONDS ? l.chain + 1 : 0;
    if (next.pose === 'run' && !l.chain) l.puffs.push({ x: next.x0, y: next.y0, at: l.time, landing: false });
    l.jump = next;
  }
  if (l.jump) l.y = pathY(l.jump, l.x);
  else l.y = surfaceAt(l, l.x);
  if (!l.jump && l.y >= NOTHING) l.faults += 1;
  l.airborne = l.jump !== null;
  // The pose is the zone she is in now, not the one she stepped from, or the
  // step that lands her on a bus would show her running on it for a frame.
  zone = null;
  for (const candidate of l.zones) if (l.x >= candidate.x0 && l.x < candidate.x1) zone = candidate;
  const rolling = !l.jump && l.landing === 'roll' && l.time - l.landedAt < ROLL_SECONDS;
  l.pose = l.holdLeft > 0 && l.holdPose ? l.holdPose : l.jump && l.jump.pose !== 'run' ? l.jump.pose : zone?.pose ?? (rolling ? 'roll' : 'run');
  l.zoneIn = zone ? l.x - zone.x0 : 0;
  l.zoneLeft = zone ? zone.x1 - l.x : 0;
  ease(l, dt);
  for (const piece of l.coins) {
    if (!piece.taken && Math.abs(piece.x - l.x) < 7 && Math.abs(piece.y - (l.y - 12)) < 14) { piece.taken = true; piece.takenAt = l.time; }
  }
  // Behind the left edge of the screen there is nothing left to see.
  const behind = l.x - CAMERA_X - 60;
  l.grounds = l.grounds.filter(piece => piece.x + piece.w > behind && piece.fall < 60);
  l.props = l.props.filter(prop => prop.x + ('w' in prop ? prop.w : 0) + (prop.kind === 'scenery' ? SCENERY_BEHIND : 260) > behind);
  l.coins = l.coins.filter(piece => piece.x > behind && (!piece.taken || l.time - piece.takenAt < COIN_FADE));
  l.puffs = l.puffs.filter(puff => l.time - puff.at < PUFF_SECONDS);
  l.zones = l.zones.filter(piece => piece.x1 > l.x - 10);
}

/** Seconds into the current minute, for the footer's progress line. */
export function loopSeconds(l: Level) {
  return Math.min(CYCLE_SECONDS, l.time - l.cycleStart);
}

// Where a ridden thing is: under her until it reaches the end of its run.
export function riddenX(l: Level, prop: { x0: number; x1: number }, rideAt: number) {
  return Math.max(prop.x0, Math.min(prop.x1, l.x - rideAt));
}
export const RIDE_AT = { bus: BUS_RIDE_AT, raft: 18 } as const;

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

// Where a thing is drawn now: on its bus, coming at her, or where it stands.
export function thingX(l: Level, t: Thing) {
  if (t.carried) return t.x - t.carried.x1 + busX(l, t.carried);
  if (!t.rush) return t.x;
  return t.x + Math.min(t.reach, (t.x - l.x) * t.rush);
}
// How far above its line a swooping flyer is: high far off, on the line near her.
export function thingLift(l: Level, t: Thing) {
  if (!t.swoop) return 0;
  return Math.min(70, Math.max(0, Math.abs(thingX(l, t) - l.x) - 28) * t.swoop);
}

/**
 * `?at=NN`: run the level that many seconds and hold it there, for a screenshot
 * of one moment of the minute. Null when the flag is absent or not a number of
 * seconds a level could be asked for.
 */
export function levelHold(search: string): number | null {
  const value = new URLSearchParams(search).get('at');
  if (value === null || !/^\d{1,4}(\.\d)?$/.test(value)) return null;
  return Number(value);
}
