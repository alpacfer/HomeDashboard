// What the level's own suites share: the facts they play it on, what of her can
// be hit and by what, and `play`, which runs it and says what went wrong.
// Not a suite: `npm test` runs tests/*.test.mjs, and nothing in this folder.
import assert from 'node:assert/strict';
import {
  AVALANCHE_TALL, avalancheFront, BASE, BOAT_WIDTH, BOULDER_RADIUS, boulderX, boulderY, busX, CART_TALL, CRAB_TALL, crabX, createLevel, CYCLE_SECONDS, DUCK_CLEAR, HATCH_AT, hatchPop, HUD_HEIGHT, NOTHING,
  riddenX, RIDE_AT, stepLevel, surfaceAt, thingLift, thingX, WISHES, WRECK_BALL, wreckAngle,
} from '../../lib/level/world.ts';
import { levelFacts } from '../../lib/level/facts.ts';
import { DASH_HEIGHT, HERO_HEIGHT, thingSize, VAULT_HEIGHT } from '../../lib/level/art.ts';
import { demoTransitData } from '../../lib/data/transit-demo.ts';
import { demoWeatherHours } from '../../lib/data/weather-demo.ts';
import { forecastView } from '../../lib/data/forecast-view.ts';
import { pinnedNow } from '../../lib/shared/debug-flags.ts';

const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
export const week = (spread = 1) => Array.from({ length: 7 }, (_, index) => ({
  label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: Math.round(6 + Math.sin(index) * 5 * spread), low: Math.round(-1 - Math.cos(index) * 4 * spread), kind: KINDS[index],
}));
export const hours = temperatures => temperatures.map((temperature, index) => ({
  clock: String(index * 3).padStart(2, '0') + ':00', temperature, kind: KINDS[index % KINDS.length], night: index > 3,
}));
// The demo's facts, whose clock never moves. Built once: a test asks for them
// at every step it plays, and building them costs ten times the step. Each call
// still hands out boards and days of its own, which a test may change; what is
// inside them is frozen, so nothing can change it for the next one.
const freeze = value => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
  return value;
};
const DEMO = freeze(levelFacts({ transit: demoTransitData(T), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: T }));
export const demo = () => ({ ...DEMO, boards: DEMO.boards.map(board => ({ ...board })), days: week() });

// The wishes a bus answers; the others are for the hours, the week and the bag.
export const BUS_WISHES = ['entry', 'exit', 'moment', 'rider'];

// What of her can be hit, in world pixels: the body, not the outline. Low when
// she dashes or slides, which is the whole point of doing it, and when she is
// flat out over a thing she vaults or curled up rolling out of a drop.
// Swimming, only her head and back are out of the water; small, she is half
// her height.
export function body(level) {
  const low = ['dash', 'slide', 'duck', 'roll', 'swim'].includes(level.pose);
  const reach = level.pose === 'dash' ? [-14, 8] : level.pose === 'slide' ? [-12, 10] : level.pose === 'vault' ? [-5, 8] : level.pose === 'tiny' ? [-3, 3] : [-6, 6];
  const tall = level.pose === 'vault' ? VAULT_HEIGHT : low ? DASH_HEIGHT : level.pose === 'tiny' ? HERO_HEIGHT / 2 : HERO_HEIGHT;
  return { x0: level.x + reach[0], x1: level.x + reach[1], y0: level.y - tall + 1, y1: level.y };
}
// What of everything in her way can hit her, as boxes.
export function hazards(level) {
  const boxes = [];
  for (const prop of level.props) {
    if (prop.kind === 'thing' && prop.squashAt === null) {
      const size = thingSize(prop.cls, prop.skin), left = thingX(level, prop) - Math.floor(size.width / 2), bottom = prop.y - thingLift(level, prop);
      boxes.push({ what: prop.cls, x0: left, x1: left + size.width, y0: bottom - size.height, y1: bottom });
    }
    if (prop.kind === 'beam' || prop.kind === 'overpass' || prop.kind === 'wash' || prop.kind === 'icicles') boxes.push({ what: prop.kind, x0: prop.x, x1: prop.x + prop.w, y0: prop.y - 9, y1: prop.y });
    // A passenger's head out of the hatch, as high as it pops.
    if (prop.kind === 'hatch') {
      const pop = hatchPop(level, prop), cx = busX(level, prop.bus) + HATCH_AT;
      if (pop > 0) boxes.push({ what: 'passenger', x0: cx - 5, x1: cx + 5, y0: BASE - prop.bus.height - pop, y1: BASE - prop.bus.height });
    }
    if (prop.kind === 'sprinkler') boxes.push({ what: 'sprinkler', x0: prop.x - 5, x1: prop.x + 6, y0: prop.y - 7, y1: prop.y });
    if (prop.kind === 'cart') boxes.push({ what: 'cart', x0: prop.x, x1: prop.x + prop.w, y0: prop.y - CART_TALL, y1: prop.y });
    if (prop.kind === 'tunnel') boxes.push({ what: 'tunnel', x0: prop.x, x1: prop.x + prop.w, y0: BASE - 34, y1: BASE - DUCK_CLEAR });
    // The bag's newer obstacles: what swings, rolls, snaps or stands in her way.
    if (prop.kind === 'wrecking') {
      const angle = wreckAngle(level, prop), cx = prop.x + prop.length * Math.sin(angle), cy = prop.y + prop.length * Math.cos(angle);
      boxes.push({ what: 'wrecking ball', x0: cx - WRECK_BALL, x1: cx + WRECK_BALL, y0: cy - WRECK_BALL, y1: cy + WRECK_BALL });
    }
    if (prop.kind === 'crab') boxes.push({ what: 'crab', x0: crabX(level, prop) - 15, x1: crabX(level, prop) + 15, y0: BASE - CRAB_TALL + 1, y1: BASE });
    if (prop.kind === 'boulder') {
      const cx = boulderX(level, prop), cy = boulderY(level, prop);
      boxes.push({ what: 'boulder', x0: cx - BOULDER_RADIUS, x1: cx + BOULDER_RADIUS, y0: cy - BOULDER_RADIUS, y1: cy + BOULDER_RADIUS });
    }
    if (prop.kind === 'avalanche') boxes.push({ what: 'avalanche', x0: avalancheFront(level, prop) - 60, x1: avalancheFront(level, prop), y0: BASE - AVALANCHE_TALL, y1: BASE });
    if (prop.kind === 'chimney') boxes.push({ what: 'chimney', x0: prop.x - 3, x1: prop.x + 3, y0: prop.y - 14, y1: prop.y });
    if (prop.kind === 'mousehole') boxes.push({ what: 'wall', x0: prop.x, x1: prop.x + prop.w, y0: prop.top, y1: BASE - 14 });
    if (prop.kind === 'spikes') boxes.push({ what: 'spikes', x0: prop.x, x1: prop.x + prop.w, y0: BASE - 7, y1: BASE });
  }
  return boxes;
}
export const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Run a level for `seconds` at the display's frame rate and report what a
// viewer would have to see for it to be broken.
export function play(facts, seed, seconds, dt = 1 / 30, wish = {}, look = () => {}) {
  const level = createLevel(seed);
  level.wish = wish;
  const loops = [];
  let started = 0, last = level.cycleStart, far = 0, most = 0, sunk = '', hit = '';
  for (let t = 0; t < seconds; t += dt) {
    stepLevel(level, dt, facts);
    look(level);
    if (level.cycleStart !== last) {
      if (started++) loops.push(level.cycleStart - last);
      last = level.cycleStart;
    }
    far = Math.max(far, Math.abs(level.x), Math.abs(level.genX));
    most = Math.max(most, level.grounds.length + level.props.length + level.coins.length + level.jumps.length + level.zones.length + level.holds.length);
    // Asked at every step of hours of play: words are only made when there is a fault.
    if (!(level.y < NOTHING || level.holdLeft > 0 || level.faults > 0)) assert.fail('she is always somewhere');
    // Never inside what she is crossing: an arc that clips a corner is seen.
    const under = surfaceAt(level, level.x);
    if (level.y > under + 2 && !sunk) sunk = 'at ' + (level.time - level.cycleStart).toFixed(1) + ' s into a loop, ' + (level.y - under).toFixed(1) + ' px into the ground';
    if (!(level.y - HERO_HEIGHT >= HUD_HEIGHT - 2)) assert.fail('her head stays under the header: ' + level.y.toFixed(0));
    // Nothing she passes touches her: over it, under it, or it under her.
    if (!hit && !level.hidden && level.pose !== 'pipe' && level.pose !== 'warp') {
      const her = body(level), box = hazards(level).find(candidate => overlap(her, candidate));
      if (box) hit = 'a ' + box.what + ' at ' + (level.time - level.cycleStart).toFixed(1) + ' s into a loop, she ' + level.pose + (level.airborne ? ' in the air' : '');
    }
  }
  assert.equal(sunk, '');
  assert.equal(hit, '');
  return { level, loops, far, most };
}

// Hours that between them have every weather an hour has a look for, and
// steps between them long enough to ski down and ride up.
export const HOUR_SETS = [
  [[-6, 'clear'], [-2, 'clear'], [30, 'clear'], [26, 'partly'], [8, 'cloudy'], [4, 'overcast']],
  [[3, 'heavy-rain'], [1, 'snow'], [-1, 'snow'], [10, 'rain'], [30, 'clear'], [-5, 'clear']],
  [[24, 'clear'], [-8, 'clear'], [12, 'overcast'], [-3, 'snow'], [28, 'clear'], [5, 'heavy-rain']],
].map(list => list.map(([temperature, kind], index) => ({ clock: '0' + index + ':00', temperature, kind, night: index > 3 })));

// Every wish of these kinds over all of those hours, from two seeds: clean each
// time, and every kind of hour met on the way. Asked from two files, the
// obstacles in level-bag and the rest in level-forecast, which run side by side.
export function playHours(keys) {
  const seen = new Set();
  const look = level => {
    for (const prop of level.props) seen.add(prop.kind);
    seen.add('pose ' + level.pose);
    // In the paper boat, the boat is under her.
    const boat = level.props.find(prop => prop.kind === 'boat' && level.x >= prop.x0 && level.x < prop.x1 + BOAT_WIDTH);
    if (boat) {
      const under = riddenX(level, boat, RIDE_AT.boat);
      assert.ok(level.x >= under && level.x <= under + BOAT_WIDTH, 'the boat is under her');
    }
  };
  for (const [key, names] of Object.entries(WISHES).filter(([key]) => keys.includes(key))) {
    for (const name of names) {
      for (const [set, hours] of HOUR_SETS.entries()) {
        for (const seed of [1, 2]) {
          const { level } = play({ ...demo(), hours }, seed, CYCLE_SECONDS + 5, 1 / 30, { [key]: name }, look);
          assert.equal(level.faults, 0, key + ' ' + name + ', hours ' + set + ', seed ' + seed);
        }
      }
    }
  }
  for (const kind of ['pond', 'icicles', 'snowball', 'sprinkler', 'cart', 'cloud', 'flood', 'boat', 'slope', 'thermal', 'pose ski', 'pose lift']) assert.ok(seen.has(kind), kind);
}
