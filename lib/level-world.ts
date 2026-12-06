// The level: an endless side-scrolling world that is generated a section at a
// time and played by itself. Once a minute it comes round to the same
// information -- three buses that carry their own timetables, the train, six
// forecast hours and the week -- and everything between is drawn from a
// shuffled bag of obstacles, so no two minutes look alike.
//
// Nothing here simulates physics. Every piece the generator lays down comes
// with the move that clears it (a jump with its take-off and landing, a
// stretch to slide through, a thing to ride), so the run cannot fail: the
// character follows the script the generator wrote. Pure, and tested by
// running it for an hour (tests/level-world.test.mjs). See docs/LEVEL.md.

import { WET_KINDS, type BusBoard, type DayFact, type HourFact, type LevelFacts, type TrainStatus } from './level-facts';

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
// The whole of the information comes round once in this long.
export const CYCLE_SECONDS = 60;

export const BUS_WIDTH = 240;
export const TRAIN_WIDTH = 200;
export const TRAIN_HEIGHT = 36;
export const COLUMN_WIDTH = 46;
// Where on a vehicle she rides: far enough along that all of it is on screen.
// A bus then holds still on the screen for BUS_DRIVE at its pace, which is the
// time there is to read its side.
const BUS_RIDE_AT = 60;
const BUS_DRIVE = 200;
const BUS_PACE = 1.25;
const TRAIN_RIDE_AT = 70;
const TRAIN_DRIVE = 170;
const TRAIN_PACE = 1.6;
const ZONE_WIDTH = 136;
const COLUMN_PITCH = 56;

// A bus grows a deck for every four departures it has to carry.
export function busRows(board: BusBoard) {
  return Math.min(3, Math.max(1, Math.ceil(board.times.length / 4)));
}
export function busHeight(rows: number) {
  return 30 + rows * 17;
}

export type GroundSkin = 'grass' | 'road' | 'stone' | 'rail' | 'ice' | 'wood' | 'block' | 'column' | 'column-hot';
export type Ground = { x: number; w: number; top: number; skin: GroundSkin; night: boolean; hidden: boolean; thin: boolean; crumble: boolean; fall: number };
export type Pose = 'run' | 'slide' | 'hang' | 'float' | 'spin';
export type Jump = { x0: number; x1: number; h: number; pose: Pose; y0: number; y1: number };
export type Hold = { x: number; seconds: number; hidden: boolean };
export type Zone = { x0: number; x1: number; speed: number; pose: Pose };
export type Coin = { x: number; y: number; taken: boolean };
// What stands in the way. The class decides how high the jump over it is; the
// skin and the ramp are numbers the drawing turns into one of many looks.
export type ThingClass = 'low' | 'tall' | 'critter' | 'snowman';
export type Thing = { kind: 'thing'; x: number; y: number; cls: ThingClass; skin: number; ramp: number; squashAt: number | null; wiggle: boolean };
export type Prop =
  | Thing
  | { kind: 'stop'; x: number; line: string }
  | { kind: 'station'; x: number; status: TrainStatus }
  | { kind: 'bus'; x: number; x0: number; x1: number; board: BusBoard; rows: number; height: number; livery: number }
  | { kind: 'train'; x: number; x0: number; x1: number; status: TrainStatus }
  | { kind: 'spring'; x: number; y: number }
  | { kind: 'weather'; x: number; w: number; wet: boolean; snow: boolean; fog: boolean; night: boolean }
  | { kind: 'gate'; x: number; top: number; hour: HourFact }
  | { kind: 'lamp'; x: number; y: number }
  | { kind: 'puddle'; x: number; y: number }
  | { kind: 'day'; x: number; top: number; day: DayFact; hot: boolean }
  | { kind: 'barrel'; x: number }
  | { kind: 'spikes'; x: number; w: number; skin: number }
  | { kind: 'gantry'; x: number; w: number; line: string; destination: string; clock: string }
  | { kind: 'raft'; x: number; x0: number; x1: number }
  | { kind: 'zip'; x: number; w: number; drop: number }
  | { kind: 'tag'; x: number; y: number; text: string };

export type Level = {
  seed: number;
  grounds: Ground[]; props: Prop[]; coins: Coin[]; jumps: Jump[]; holds: Hold[]; zones: Zone[]; marks: number[];
  // The generator's cursor: where the next section starts, how many seconds
  // of running have been laid down, and where in the running order it is.
  genX: number; genT: number; cycleT: number; section: number; cycles: number; bag: number[];
  // The runner.
  x: number; y: number; jump: Jump | null; holdLeft: number; hidden: boolean; pose: Pose; airborne: boolean;
  time: number; cycleStart: number;
  // How far she has come in all, which is what the far hills scroll by.
  travel: number;
  // The weather of the forecast hour she is standing in, or null between them.
  weather: { wet: boolean; snow: boolean; fog: boolean; night: boolean } | null;
  // Counted, never expected: a step onto nothing, or a jump that began late.
  faults: number;
};

export function createLevel(seed: number): Level {
  const level: Level = {
    seed: seed >>> 0,
    grounds: [], props: [], coins: [], jumps: [], holds: [], zones: [], marks: [],
    genX: 0, genT: 0, cycleT: 0, section: 0, cycles: 0, bag: [],
    x: 0, y: BASE, jump: null, holdLeft: 0, hidden: false, pose: 'run', airborne: false,
    time: 0, cycleStart: 0, travel: 0, weather: null, faults: 0,
  };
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
const jump = (x0: number, x1: number, h: number, pose: Pose = 'run'): Jump => ({ x0, x1, h, pose, y0: 0, y1: 0 });
const coin = (x: number, y: number): Coin => ({ x, y, taken: false });
function thing(l: Level, x: number, y: number, cls: ThingClass, extra: Partial<Thing> = {}): Thing {
  return { kind: 'thing', x, y, cls, skin: pick(l, 0, 999), ramp: pick(l, 0, 999), squashAt: null, wiggle: cls === 'critter', ...extra };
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

// She springs onto the back of the waiting bus, walks along the roof to her
// place, and it carries her: held still on the screen, so the times on its
// side can be read, while the street goes by behind it.
function genBus(l: Level, board: BusBoard, livery: number) {
  const x = l.genX, rows = busRows(board), height = busHeight(rows), top = BASE - height;
  const x0 = x + 84, x1 = x0 + BUS_DRIVE, length = 84 + BUS_DRIVE + BUS_WIDTH + 36;
  const ridden = BUS_DRIVE + BUS_WIDTH - 8 - BUS_RIDE_AT;
  ground(l, x, length, BASE, 'road');
  // The road ahead of a bus is clear: nothing stands where it will drive.
  l.props.push({ kind: 'stop', x: x + 4, line: board.line });
  spring(l, x0 - 50, BASE);
  ground(l, x0, BUS_DRIVE + BUS_WIDTH, top, 'road', { hidden: true });
  l.jumps.push(jump(x0 - 50, x0 + 10, Math.max(24, Math.round(height * 0.38))));
  l.zones.push({ x0: x0 + BUS_RIDE_AT, x1: x1 + BUS_WIDTH - 8, speed: BUS_PACE, pose: 'run' });
  l.props.push({ kind: 'bus', x: x1, x0, x1, board, rows, height, livery });
  l.jumps.push(jump(x1 + BUS_WIDTH - 8, x1 + BUS_WIDTH + 26, Math.round(height * 0.34) + 2));
  l.genX += length;
  run(l, length - ridden);
  run(l, ridden, BUS_PACE);
}

// On time, the train carries her; late or cancelled, it sits in the station
// and is one more thing to climb over.
function genTrain(l: Level, status: TrainStatus) {
  const x = l.genX, moving = status.state === 'on-time', drive = moving ? TRAIN_DRIVE : 0, top = BASE - TRAIN_HEIGHT;
  const x0 = x + 60, x1 = x0 + drive, length = 60 + drive + TRAIN_WIDTH + 54;
  ground(l, x, 48, BASE, 'stone');
  l.props.push({ kind: 'station', x: x + 8, status });
  ground(l, x + 48, drive + TRAIN_WIDTH + 26, BASE + 4, 'rail');
  ground(l, x0, drive + TRAIN_WIDTH, top, 'rail', { hidden: true });
  l.props.push({ kind: 'train', x: x1, x0, x1, status });
  l.jumps.push(jump(x0 - 34, x0 + 10, 16));
  if (moving) {
    const ridden = drive + TRAIN_WIDTH - 8 - TRAIN_RIDE_AT;
    l.zones.push({ x0: x0 + TRAIN_RIDE_AT, x1: x1 + TRAIN_WIDTH - 8, speed: TRAIN_PACE, pose: 'run' });
    run(l, length - ridden);
    run(l, ridden, TRAIN_PACE);
  } else run(l, length);
  l.jumps.push(jump(x1 + TRAIN_WIDTH - 8, x1 + TRAIN_WIDTH + 26, 14));
  ground(l, x1 + TRAIN_WIDTH + 14, 40, BASE, 'stone');
  l.genX += length;
}

// Six stretches of ground, one per forecast hour, each as high as it is warm
// and each with that hour's weather falling on it.
function genHours(l: Level, hours: HourFact[]) {
  const temperatures = hours.map(hour => hour.temperature);
  const coldest = Math.min(...temperatures);
  const scale = Math.min(5, 30 / Math.max(1, Math.max(...temperatures) - coldest));
  let previous = BASE;
  const step = (x: number, top: number) => {
    if (top === previous) return;
    // Up or down, the arc has a corner to clear: the one ahead or the one behind.
    l.jumps.push(jump(x - 12, x + 12, Math.max(14, Math.round(Math.abs(previous - top) * 0.6) + 10)));
  };
  hours.forEach((hour, index) => {
    const x = l.genX, top = Math.round(BASE - 4 - (hour.temperature - coldest) * scale);
    const wet = WET_KINDS.includes(hour.kind), snow = hour.kind === 'snow', frozen = hour.temperature <= 0 && !wet && !snow;
    const lay = (from: number, to: number) => ground(l, x + from, to - from, top, frozen || snow ? 'ice' : 'grass', { night: hour.night });
    l.props.push({ kind: 'weather', x, w: ZONE_WIDTH, wet, snow, fog: hour.kind === 'fog', night: hour.night });
    step(x, top);
    l.props.push({ kind: 'gate', x: x + 8, top, hour });
    if (hour.night) l.props.push({ kind: 'lamp', x: x + 124, y: top });
    if (frozen) {
      lay(0, ZONE_WIDTH);
      l.zones.push({ x0: x + 56, x1: x + 118, speed: 1.5, pose: 'slide' });
      run(l, ZONE_WIDTH - 62);
      run(l, 62, 1.5);
    } else if (wet && index % 2 === 1) {
      // Under an umbrella a jump is a long slow float.
      lay(0, 66);
      lay(120, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 40, y: top });
      l.jumps.push(jump(x + 60, x + 126, 16, 'float'));
      l.zones.push({ x0: x + 60, x1: x + 126, speed: 0.7, pose: 'float' });
      run(l, ZONE_WIDTH - 66);
      run(l, 66, 0.7);
    } else if (wet) {
      lay(0, ZONE_WIDTH);
      l.props.push({ kind: 'puddle', x: x + 46, y: top }, thing(l, x + 84, top, 'critter'), { kind: 'puddle', x: x + 114, y: top });
      l.jumps.push(jump(x + 58, x + 110, 30));
      run(l, ZONE_WIDTH);
    } else if (snow) {
      lay(0, ZONE_WIDTH);
      l.props.push(thing(l, x + 84, top, 'snowman'));
      l.jumps.push(jump(x + 54, x + 114, 40));
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 0) {
      lay(0, 70);
      lay(106, ZONE_WIDTH);
      l.jumps.push(jump(x + 64, x + 112, 18));
      l.coins.push(coin(x + 88, top - 30));
      run(l, ZONE_WIDTH);
    } else if (index % 3 === 1) {
      lay(0, ZONE_WIDTH);
      l.props.push(thing(l, x + 84, top, pick(l, 0, 1) ? 'low' : 'critter'));
      l.jumps.push(jump(x + 58, x + 110, 30));
      run(l, ZONE_WIDTH);
    } else {
      lay(0, ZONE_WIDTH);
      l.props.push(thing(l, x + 84, top, 'tall'));
      l.jumps.push(jump(x + 54, x + 114, 44));
      run(l, ZONE_WIDTH);
    }
    previous = top;
    l.genX += ZONE_WIDTH;
  });
  step(l.genX, BASE);
  ground(l, l.genX, 30, BASE, 'grass');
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
    ground(l, x, 24, BASE, 'grass');
    l.jumps.push(jump(x + 20, x + 30 + gap, 18));
    l.coins.push(coin(x + 24 + gap / 2, BASE - 26));
    return [24 + gap, (24 + gap) / SPEED];
  } },
  hop: { seconds: 1.05, build: (l, x) => {
    ground(l, x, 60, BASE, 'grass');
    l.props.push(thing(l, x + 30, BASE, pick(l, 0, 1) ? 'critter' : 'low'));
    l.jumps.push(jump(x + 4, x + 56, 30));
    l.coins.push(coin(x + 30, BASE - 44));
    return [60, 60 / SPEED];
  } },
  vault: { seconds: 1.1, build: (l, x) => {
    ground(l, x, 64, BASE, 'grass');
    l.props.push(thing(l, x + 32, BASE, 'tall'));
    l.jumps.push(jump(x + 2, x + 62, 44));
    l.coins.push(coin(x + 32, BASE - 58));
    return [64, 64 / SPEED];
  } },
  // She lands on it, it flattens, and she bounces on.
  stomp: { seconds: 1.45, build: (l, x) => {
    ground(l, x, 84, BASE, 'grass');
    ground(l, x + 34, 16, BASE - 9, 'grass', { hidden: true });
    l.props.push(thing(l, x + 42, BASE, 'critter', { squashAt: x + 40, wiggle: false }));
    l.jumps.push(jump(x + 10, x + 42, 20), jump(x + 42, x + 76, 22));
    return [84, 84 / SPEED];
  } },
  ledge: { seconds: 1.7, build: (l, x) => {
    const width = pick(l, 56, 84);
    ground(l, x, 16, BASE, 'grass');
    ground(l, x + 16, width, BASE - 18, 'block');
    l.jumps.push(jump(x + 2, x + 26, 14), jump(x + 10 + width, x + 30 + width, 8));
    for (let i = 0; i < 3; i++) l.coins.push(coin(x + 34 + i * 14, BASE - 34));
    return [16 + width, (16 + width) / SPEED];
  } },
  islands: { seconds: 1.55, build: (l, x) => {
    ground(l, x, 26, BASE, 'grass');
    ground(l, x + 48, 20, BASE, 'grass');
    l.jumps.push(jump(x + 22, x + 56, 16), jump(x + 62, x + 96, 16));
    l.coins.push(coin(x + 38, BASE - 24), coin(x + 80, BASE - 24));
    return [90, 90 / SPEED];
  } },
  // The planks drop into the water behind her.
  bridge: { seconds: 2.35, build: (l, x) => {
    ground(l, x, 26, BASE, 'grass');
    for (let i = 0; i < 8; i++) ground(l, x + 26 + i * 14, 14, BASE, 'wood', { thin: true, crumble: true });
    return [138, 138 / SPEED];
  } },
  // Into the barrel, a pause, and out over the spikes in one long arc.
  cannon: { seconds: 3.5, build: (l, x) => {
    ground(l, x, 176, BASE, 'grass');
    l.props.push({ kind: 'barrel', x: x + 18 }, { kind: 'spikes', x: x + 44, w: 100, skin: pick(l, 0, 999) });
    l.holds.push({ x: x + 18, seconds: 0.5, hidden: true });
    l.jumps.push(jump(x + 18, x + 160, 60, 'spin'));
    return [176, 176 / SPEED + 0.5];
  } },
  // A departure sign hung too low to run under.
  gantry: { seconds: 2.65, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    ground(l, x, 190, BASE, 'grass');
    l.props.push({
      kind: 'gantry', x: x + 10, w: 172, line: board?.line ?? 'BUS', destination: board?.destination ?? 'TIMES',
      clock: board?.times.find(time => !time.cancelled)?.clock ?? '--:--',
    });
    l.zones.push({ x0: x + 8, x1: x + 182, speed: 1.25, pose: 'slide' });
    return [190, 16 / SPEED + 174 / (SPEED * 1.25)];
  } },
  raft: { seconds: 3.6, build: (l, x) => {
    ground(l, x, 26, BASE, 'grass');
    ground(l, x + 26, 150, BASE, 'wood', { hidden: true });
    l.props.push({ kind: 'raft', x: x + 140, x0: x + 26, x1: x + 140 });
    l.zones.push({ x0: x + 26, x1: x + 176, speed: 0.8, pose: 'run' });
    return [176, 26 / SPEED + 150 / (SPEED * 0.8)];
  } },
  // Up three steps, then down the wire over the water.
  zip: { seconds: 2.85, build: (l, x) => {
    ground(l, x, 20, BASE, 'grass');
    ground(l, x + 20, 18, BASE - 14, 'wood');
    ground(l, x + 38, 18, BASE - 28, 'wood');
    ground(l, x + 56, 22, BASE - 42, 'wood');
    ground(l, x + 204, 16, BASE, 'grass');
    l.props.push({ kind: 'zip', x: x + 72, w: 140, drop: 42 });
    l.jumps.push(jump(x + 8, x + 29, 10), jump(x + 31, x + 47, 10), jump(x + 49, x + 64, 10), jump(x + 72, x + 212, 0, 'hang'));
    l.zones.push({ x0: x + 72, x1: x + 212, speed: 1.6, pose: 'hang' });
    return [220, 80 / SPEED + 140 / (SPEED * 1.6)];
  } },
  // A spring throws her through the minutes to the next bus, set out in coins.
  minutes: { seconds: 2.1, build: (l, x, facts) => {
    const boards = facts.boards.filter(board => board.times.some(time => !time.cancelled));
    const board = boards.length ? boards[pick(l, 0, boards.length - 1)] : null;
    const next = board?.times.find(time => !time.cancelled);
    ground(l, x, 122, BASE, 'grass');
    spring(l, x + 30, BASE);
    if (board) l.props.push({ kind: 'tag', x: x + 70, y: BASE - 108, text: board.line + ' ' + board.destination }, { kind: 'tag', x: x + 70, y: BASE - 22, text: 'MIN' });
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
    ground(l, x, 24, BASE, 'grass');
    l.jumps.push(jump(x + 20, x + 142, 30, 'float'));
    l.zones.push({ x0: x + 20, x1: x + 142, speed: 0.75, pose: 'float' });
    for (let i = 0; i < 4; i++) l.coins.push(coin(x + 46 + i * 24, BASE - 34 - (i === 1 || i === 2 ? 8 : 0)));
    return [134, 20 / SPEED + 114 / (SPEED * 0.75)];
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
    // Nothing waiting fits: anything that does is better than running on the flat.
    const drawn = at >= 0 ? l.bag.splice(at, 1)[0] : FEATURE_NAMES.map((_, index) => index).filter(fits)[0];
    if (drawn === undefined) break;
    const [length, took] = FEATURES[FEATURE_NAMES[drawn]].build(l, x, facts);
    x += length;
    left -= took;
    const flat = pick(l, 28, 40);
    ground(l, x, flat, BASE, 'grass');
    x += flat;
    left -= flat / SPEED;
  }
  const rest = Math.max(0, Math.round(left * SPEED));
  ground(l, x, rest, BASE, 'grass');
  l.genT += seconds - left + rest / SPEED;
  l.genX = x + rest;
}

// The running order of one minute. The last stretch takes whatever the
// sections before it left, which is what holds the loop to its length whatever
// the data made of them.
function nextSection(l: Level, facts: LevelFacts) {
  const slot = l.section++ % 8;
  if (slot === 0) {
    l.marks.push(l.genX);
    l.cycleT = l.genT;
    genBus(l, facts.boards[0], 0);
  } else if (slot === 1) genStretch(l, 3.5, facts);
  else if (slot === 2) genTrain(l, facts.train);
  else if (slot === 3) genBus(l, facts.boards[1], 1);
  else if (slot === 4) { if (facts.hours.length >= 2) genHours(l, facts.hours); else genStretch(l, 8, facts); }
  else if (slot === 5) genBus(l, facts.boards[2], 2);
  else if (slot === 6) { if (facts.days.length >= 2) genWeek(l, facts.days); else genStretch(l, 6, facts); }
  else {
    genStretch(l, Math.max(2, CYCLE_SECONDS - (l.genT - l.cycleT)), facts);
    l.cycles += 1;
  }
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

// Coordinates are brought back toward zero at the start of a loop, so a level
// that runs for weeks never does its arithmetic far from the origin.
function rebase(l: Level) {
  const by = Math.floor(l.x);
  for (const piece of l.grounds) piece.x -= by;
  for (const prop of l.props) {
    prop.x -= by;
    if (prop.kind === 'bus' || prop.kind === 'train' || prop.kind === 'raft') { prop.x0 -= by; prop.x1 -= by; }
    if (prop.kind === 'thing' && prop.squashAt !== null) prop.squashAt -= by;
  }
  for (const piece of l.coins) piece.x -= by;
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
  while (l.genX < l.x + LEVEL_WIDTH + 240) nextSection(l, facts);
  if (l.marks.length && l.x >= l.marks[0]) {
    l.marks.shift();
    l.cycleStart = l.time;
    if (!l.jump) rebase(l);
  }
  l.weather = null;
  for (const prop of l.props) {
    if (prop.kind === 'weather' && l.x >= prop.x && l.x < prop.x + prop.w) l.weather = { wet: prop.wet, snow: prop.snow, fog: prop.fog, night: prop.night };
  }
  for (const piece of l.grounds) if (piece.crumble && l.x > piece.x + piece.w + 4) piece.fall += dt * 90;
  if (l.holdLeft > 0) {
    l.holdLeft -= dt;
    if (l.holdLeft <= 0) l.hidden = false;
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
  }
  // A jump that has landed ends before the next is looked for, so one that
  // lands on a spring leaves it again in the same step.
  if (l.jump && l.x >= l.jump.x1) l.jump = null;
  if (!l.jump && l.jumps.length && l.jumps[0].x0 <= l.x) {
    const next = l.jumps.shift()!;
    if (l.x - next.x0 > LATE_PIXELS) l.faults += 1;
    next.y0 = surfaceAt(l, next.x0 - 0.5);
    next.y1 = surfaceAt(l, next.x1 + 0.5);
    if (next.y0 >= NOTHING || next.y1 >= NOTHING) l.faults += 1;
    l.jump = next;
  }
  if (l.jump) {
    const { x0, x1, y0, y1, h } = l.jump;
    const progress = Math.max(0, (l.x - x0) / (x1 - x0));
    l.y = y0 + (y1 - y0) * progress - 4 * h * progress * (1 - progress);
  } else l.y = surfaceAt(l, l.x);
  if (!l.jump && l.y >= NOTHING) l.faults += 1;
  l.airborne = l.jump !== null;
  l.pose = l.jump && l.jump.pose !== 'run' ? l.jump.pose : zone?.pose ?? 'run';
  for (const piece of l.coins) {
    if (!piece.taken && Math.abs(piece.x - l.x) < 7 && Math.abs(piece.y - (l.y - 12)) < 14) piece.taken = true;
  }
  // Behind the left edge of the screen there is nothing left to see.
  const behind = l.x - CAMERA_X - 40;
  l.grounds = l.grounds.filter(piece => piece.x + piece.w > behind && piece.fall < 60);
  l.props = l.props.filter(prop => prop.x + ('w' in prop ? prop.w : 0) + 260 > behind);
  l.coins = l.coins.filter(piece => piece.x > behind && !piece.taken);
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
export const RIDE_AT = { bus: BUS_RIDE_AT, train: TRAIN_RIDE_AT, raft: 18 } as const;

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
