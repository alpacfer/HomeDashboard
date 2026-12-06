import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE, busHeight, busRows, createLevel, CYCLE_SECONDS, FEATURES, HUD_HEIGHT, LEVEL_WIDTH, levelHold, loopSeconds, NOTHING, riddenX, RIDE_AT, SPRING_HEIGHT, stepLevel, surfaceAt,
} from '../lib/level-world.ts';
import { levelFacts, NO_FACTS } from '../lib/level-facts.ts';
import { HERO_HEIGHT } from '../lib/level-art.ts';
import { demoTransitData } from '../lib/transit-demo.ts';
import { demoWeatherHours } from '../lib/weather-demo.ts';
import { forecastView } from '../lib/tv-script.ts';
import { pinnedNow } from '../lib/debug-flags.ts';

const AT = pinnedNow({ hour: 18, minute: 42 }, new Date(Date.UTC(2026, 9, 4, 12)));
const T = AT.getTime();
const KINDS = ['clear', 'rain', 'snow', 'fog', 'heavy-rain', 'partly', 'cloudy'];
const week = (spread = 1) => Array.from({ length: 7 }, (_, index) => ({
  label: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index], high: Math.round(6 + Math.sin(index) * 5 * spread), low: Math.round(-1 - Math.cos(index) * 4 * spread), kind: KINDS[index],
}));
const hours = temperatures => temperatures.map((temperature, index) => ({
  clock: String(index * 3).padStart(2, '0') + ':00', temperature, kind: KINDS[index % KINDS.length], night: index > 3,
}));
const demo = () => {
  const facts = levelFacts({ transit: demoTransitData(T), ribbon: forecastView(demoWeatherHours(AT), AT).ribbon, days: null, now: T });
  return { ...facts, days: week() };
};

// Run a level for `seconds` at the display's frame rate and report what a
// viewer would have to see for it to be broken.
function play(facts, seed, seconds, dt = 1 / 30) {
  const level = createLevel(seed);
  const loops = [];
  let started = 0, last = level.cycleStart, far = 0, most = 0, sunk = '';
  for (let t = 0; t < seconds; t += dt) {
    stepLevel(level, dt, facts);
    if (level.cycleStart !== last) {
      if (started++) loops.push(level.cycleStart - last);
      last = level.cycleStart;
    }
    far = Math.max(far, Math.abs(level.x), Math.abs(level.genX));
    most = Math.max(most, level.grounds.length + level.props.length + level.coins.length + level.jumps.length + level.zones.length + level.holds.length);
    assert.ok(level.y < NOTHING || level.holdLeft > 0 || level.faults > 0, 'she is always somewhere');
    // Never inside what she is crossing: an arc that clips a corner is seen.
    const under = surfaceAt(level, level.x);
    if (level.y > under + 2 && !sunk) sunk = 'at ' + (level.time - level.cycleStart).toFixed(1) + ' s into a loop, ' + (level.y - under).toFixed(1) + ' px into the ground';
    assert.ok(level.y - HERO_HEIGHT >= HUD_HEIGHT - 2, 'her head stays under the header: ' + level.y.toFixed(0));
  }
  assert.equal(sunk, '');
  return { level, loops, far, most };
}

test('an hour of it never puts a foot wrong, on the demo data', () => {
  const { level, loops } = play(demo(), 7, 3600);
  assert.equal(level.faults, 0);
  assert.ok(loops.length >= 58, 'about a loop a minute: ' + loops.length);
  for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, 'a loop of ' + seconds.toFixed(2) + ' s');
});

test('whatever the data makes of the sections, the loop is still a minute and still clean', () => {
  const full = demo();
  const twelve = { clock: '18:46', minutes: 4, late: false, cancelled: false };
  const cases = {
    'no data': NO_FACTS,
    'triple deckers and a late train': {
      ...full, boards: full.boards.map(board => ({ ...board, times: Array(12).fill(twelve) })), train: { line: 'A', state: 'late', delay: 7 },
    },
    'a cancelled train and a heat wave': { ...full, train: { line: 'A', state: 'cancelled', delay: 0 }, hours: hours([31, 12, -8, 0, 25, 3]), days: week(4) },
    'a week of one temperature': { ...full, hours: hours([4, 4, 4, 4, 4, 4]), days: week(0) },
    'frost and rain': { ...full, hours: [-3, -1, 2, 4, 3, -2].map((temperature, index) => ({ clock: '0' + index + ':00', temperature, kind: index < 2 ? 'clear' : index < 4 ? 'rain' : 'snow', night: true })) },
    'two hours and two days only': { ...full, hours: hours([1, 9]), days: week().slice(0, 2) },
  };
  for (const [name, facts] of Object.entries(cases)) {
    for (const seed of [1, 2, 99]) {
      const { level, loops } = play(facts, seed, 420);
      assert.equal(level.faults, 0, name + ', seed ' + seed);
      assert.ok(loops.length >= 5, name);
      for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, name + ': a loop of ' + seconds.toFixed(2) + ' s');
    }
  }
});

test('every obstacle in the bag clears itself and takes no longer than it says', () => {
  for (const [name, feature] of Object.entries(FEATURES)) {
    const level = createLevel(3);
    const [length, seconds] = feature.build(level, 0, demo());
    assert.ok(length > 0 && seconds > 0, name);
    assert.ok(seconds <= feature.seconds + 0.01, name + ' takes ' + seconds.toFixed(2) + ' s, not the ' + feature.seconds + ' it says');
  }
});

test('the bag is emptied before it is refilled, so the minutes differ', () => {
  // Fifty-seven seconds in, the screen is the last stretch: the bag's own.
  const a = play(demo(), 1, 57).level, b = play(demo(), 2, 57).level;
  assert.notEqual(a.seed, b.seed);
  assert.notDeepEqual(a.grounds.map(piece => piece.w), b.grounds.map(piece => piece.w));
  const same = play(demo(), 1, 57).level;
  assert.deepEqual(a.grounds, same.grounds, 'one seed, one level');
});

test('a level left running does not grow, and stays near the origin', () => {
  const { far, most, level } = play(demo(), 5, 1800);
  assert.ok(far < 12_000, 'coordinates are rebased every loop: ' + far);
  assert.ok(most < 400, 'what is behind her is dropped: ' + most);
  assert.ok(loopSeconds(level) >= 0 && loopSeconds(level) <= CYCLE_SECONDS);
});

test('a bus grows a deck for every four times, and a ridden thing stays under her', () => {
  const times = count => ({ line: '184', destination: 'LYNGBY', times: Array(count).fill({ clock: '18:46', minutes: 4, late: false, cancelled: false }) });
  assert.deepEqual([0, 1, 4, 5, 8, 9, 12].map(count => busRows(times(count))), [1, 1, 1, 2, 2, 3, 3]);
  assert.ok(busHeight(3) > busHeight(1));
  const level = createLevel(1);
  level.x = 500;
  assert.equal(riddenX(level, { x0: 300, x1: 600 }, RIDE_AT.bus), 500 - RIDE_AT.bus);
  assert.equal(riddenX(level, { x0: 450, x1: 600 }, RIDE_AT.bus), 450, 'it waits at its stop');
  level.x = 900;
  assert.equal(riddenX(level, { x0: 300, x1: 600 }, RIDE_AT.bus), 600, 'and stops at the end of its run');
  assert.equal(surfaceAt(level, -10), BASE);
  assert.equal(surfaceAt(level, LEVEL_WIDTH * 9), NOTHING);
});

test('?at= holds the level at a second of the minute, and only for a number', () => {
  assert.equal(levelHold('?at=13'), 13);
  assert.equal(levelHold('?weather=off&at=47.5'), 47.5);
  assert.equal(levelHold(''), null);
  assert.equal(levelHold('?at='), null);
  assert.equal(levelHold('?at=soon'), null);
  assert.equal(levelHold('?at=-3'), null);
  assert.equal(levelHold('?at=123456'), null);
});

test('a spring is hopped onto and the road ahead of a bus is clear', () => {
  const level = createLevel(4);
  for (let t = 0; t < 2; t += 1 / 30) stepLevel(level, 1 / 30, demo());
  const bus = level.props.find(prop => prop.kind === 'bus');
  const springs = level.props.filter(prop => prop.kind === 'spring');
  assert.ok(bus && springs.length > 0);
  // Nothing stands anywhere the bus will be.
  for (const prop of level.props) if (prop.kind === 'thing') assert.ok(prop.x < bus.x0 || prop.x > bus.x1 + 240, 'a ' + prop.cls + ' in the road');
  // Each spring's pad is a step up, and she is in the air when she reaches it.
  const fresh = createLevel(4);
  let landed = false;
  for (let t = 0; t < 3 && !landed; t += 1 / 30) {
    const before = fresh.airborne;
    stepLevel(fresh, 1 / 30, demo());
    const first = fresh.props.find(prop => prop.kind === 'spring');
    if (first && Math.abs(fresh.x - first.x) < 3) { assert.ok(before, 'she arrives at the spring from a hop'); landed = true; }
  }
  assert.ok(landed);
  assert.equal(surfaceAt(level, springs[0].x), springs[0].y - SPRING_HEIGHT);
});
