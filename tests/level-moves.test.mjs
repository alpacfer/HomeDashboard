import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE, createLevel, CYCLE_SECONDS, COIN_FADE, GRAB, HANG, HANG_SECONDS, PUFF_SECONDS, ROLL_DROP, ROLL_SECONDS, stepLevel, surfaceAt, THEMES, thingX,
  VAULT_PACE, HABITS, HABIT_SECONDS, habitsFor, GEAR,
} from '../lib/level-world.ts';
import { NO_FACTS } from '../lib/level-facts.ts';
import { thingGrip, thingSize } from '../lib/level-art.ts';
import { demo, play } from './helpers/level-world.mjs';

test('she dashes, and a bus roof always has something on it, and no two sections look alike', () => {
  const level = createLevel(21), facts = demo();
  const poses = new Set(), classes = new Set(), roofs = [], seen = new Set(), themes = [];
  for (let t = 0; t < 600; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    poses.add(level.pose);
    for (const prop of level.props) {
      if (prop.kind === 'thing') classes.add(prop.cls + (prop.carried ? ' on a bus' : '') + (prop.rush ? ' coming' : ''));
      if (prop.kind === 'bus' && !roofs.some(entry => entry.bus === prop)) roofs.push({ bus: prop });
      // Sections are laid down in order, so their backdrops are first seen in order.
      if (prop.kind === 'scenery' && !seen.has(prop)) { seen.add(prop); themes.push(prop.theme); }
    }
  }
  assert.ok(poses.has('dash'), 'a dash');
  for (const kind of ['flyer', 'flyer coming', 'critter coming']) assert.ok(classes.has(kind), 'a ' + kind + ': ' + [...classes].join(', '));
  assert.ok([...classes].some(kind => kind.endsWith('on a bus')), 'something rides a bus');
  assert.ok(roofs.length >= 3, roofs.length + ' buses in the departure rotation');
  // Section after section, the backdrop is never the one before it, and over
  // ten minutes every one has come round.
  assert.ok(themes.length >= 50, themes.length + ' sections');
  for (let i = 1; i < themes.length; i++) assert.notEqual(themes[i], themes[i - 1], 'section ' + i);
  assert.equal(new Set(themes).size, THEMES);
});

test('a run of jumps is counted, dust is left and cleared, and a coin taken lingers only a moment', () => {
  const level = createLevel(9), facts = demo();
  let chained = 0, puffed = 0, most = 0, taken = 0, lingering = 0;
  for (let t = 0; t < 180; t += 1 / 30) {
    stepLevel(level, 1 / 30, facts);
    if (level.airborne && level.chain > 0) chained++;
    puffed += level.puffs.length > 0 ? 1 : 0;
    most = Math.max(most, level.puffs.length);
    for (const puff of level.puffs) assert.ok(level.time - puff.at < PUFF_SECONDS);
    for (const piece of level.coins) if (piece.taken) {
      taken++;
      assert.ok(level.time - piece.takenAt < COIN_FADE, 'gone once its sparkle is done');
      lingering = Math.max(lingering, level.time - piece.takenAt);
    }
  }
  assert.ok(chained > 30, 'somersaults: ' + chained + ' frames');
  assert.ok(puffed > 100 && most <= 4, 'dust: ' + puffed + ' frames, at most ' + most + ' at once');
  assert.ok(taken > 0 && lingering > COIN_FADE / 2, 'coins fly up before they go');
});

test('she vaults what she can hold, at the height of the thing and no higher, and quicker than she runs', () => {
  const level = createLevel(17), facts = demo();
  const vaulted = new Set();
  let frames = 0, flat = 0;
  for (let t = 0; t < 720; t += 1 / 30) {
    // Include a guaranteed roof vault after the ten minutes of random obstacles.
    if (t >= 600 && !level.wish.moment) level.wish = { moment: 'luggage' };
    const before = level.x;
    stepLevel(level, 1 / 30, facts);
    if (level.pose !== 'vault' || !level.jump) continue;
    frames++;
    const move = level.jump;
    // The thing under the middle of the vault is the one it was laid down for.
    // A case sliding down a bus roof at her is where it is met, not where it is now.
    const over = level.props.filter(prop => prop.kind === 'thing' && Math.abs((prop.carried ? prop.x : thingX(level, prop)) - (move.x0 + move.x1) / 2) < 6)[0];
    assert.ok(over, 'a vault is over something');
    assert.ok(thingGrip(over.cls, over.skin), 'and something she can put a paw on: a ' + over.cls);
    vaulted.add(over.cls + (over.carried ? ' on a bus' : ''));
    const height = thingSize(over.cls, over.skin).height;
    assert.equal(move.h, height + 1, 'her paws come down on its top');
    assert.ok(move.y0 - level.y <= height + 5, 'no higher than the push off it: ' + (move.y0 - level.y).toFixed(1));
    if (level.x > move.x0 + move.up && level.x < move.x1 - move.down) { flat++; assert.ok(move.y0 - level.y >= height + 1 - 0.01, 'and never into it'); }
    if (before >= move.x0) assert.ok(level.x - before > 2.2, 'quicker than a run: ' + (level.x - before).toFixed(2) + ' px a frame');
  }
  assert.ok(VAULT_PACE > 1);
  assert.ok(frames > 150 && flat > 60, frames + ' frames of vaulting, ' + flat + ' over the top');
  for (const kind of ['low', 'tall', 'low on a bus']) assert.ok(vaulted.has(kind), 'a ' + kind + ': ' + [...vaulted].join(', '));
});

test('a ledge is leapt at, hung from for a beat and climbed, and she ends up on top of it', () => {
  const level = createLevel(23), facts = demo();
  level.wish = { entry: 'spring' };
  const heights = [], kinds = new Set();
  let climbing = null, hung = 0, longest = 0;
  for (let t = 0; t < 600; t += 1 / 30) {
    const was = level.x;
    stepLevel(level, 1 / 30, facts);
    const move = level.jump;
    if (level.pose === 'climb' && move) {
      // Measured from the ground she took off from, not from her first frame in the air.
      if (!climbing) climbing = { from: move.y0, top: move.y1, wall: move.x1, since: level.time, low: level.y };
      const grab = move.x1 - GRAB;
      if (level.x >= grab) {
        // Hanging and pulling up: between where she hangs and the top, and only ever upward.
        assert.ok(level.y <= move.y1 + HANG + 0.01 && level.y >= move.y1 - 0.01, 'on the wall: ' + (level.y - move.y1).toFixed(1) + ' below its top');
        assert.ok(level.y <= climbing.low + 0.01, 'up, not down');
        climbing.low = level.y;
        if (level.holdLeft > 0) { hung++; assert.equal(level.x, grab, 'held where she caught it'); }
        else assert.ok(level.x - was < 1.2, 'at a crawl');
      }
    } else if (climbing) {
      assert.ok(!level.airborne, 'she is on it');
      assert.equal(level.y, climbing.top);
      assert.equal(surfaceAt(level, level.x), climbing.top);
      heights.push(climbing.from - climbing.top);
      longest = Math.max(longest, level.time - climbing.since);
      const bus = level.props.find(prop => prop.kind === 'bus' && Math.abs(prop.x0 - climbing.wall) < 1);
      kinds.add(bus ? 'bus' : climbing.top === BASE - 42 ? 'tower' : 'ledge');
      climbing = null;
    }
  }
  assert.ok(heights.length >= 15, heights.length + ' climbs in ten minutes');
  for (const rise of heights) assert.ok(rise >= 16, 'only what is too high to jump onto: ' + rise);
  assert.ok(hung >= heights.length * 2 && HANG_SECONDS >= 2 / 30, 'a beat hanging from each');
  assert.ok(longest < 1.6, 'and no climb is slow: ' + longest.toFixed(2) + ' s from take-off');
  for (const kind of ['bus', 'ledge']) assert.ok(kinds.has(kind), kind + ': ' + [...kinds].join(', '));
});

test('a long drop is rolled out of along the ground, and a short one is not', () => {
  const level = createLevel(31), facts = demo();
  let rolls = 0, squashes = 0, falling = null, started = 0;
  for (let t = 0; t < 600; t += 1 / 30) {
    const jump = level.jump, wasRolling = level.pose === 'roll';
    stepLevel(level, 1 / 30, facts);
    if (jump && jump.pose === 'run') falling = { top: Math.min(falling?.top ?? Infinity, level.y, jump.y0), to: jump.y1 };
    // Out of a barrel or off a crab she is thrown, and rolls whatever the drop.
    else if (jump) falling = null;
    if (level.pose === 'roll') {
      if (!wasRolling) {
        rolls++;
        started = level.time;
        if (falling) assert.ok(falling.to - falling.top >= ROLL_DROP - 0.5, 'a roll is out of a long drop: ' + (falling.to - falling.top).toFixed(1));
      }
      assert.ok(!level.airborne && level.y === surfaceAt(level, level.x), 'on the ground');
      assert.ok(level.time - started < ROLL_SECONDS + 0.01, 'once over and up');
    } else if (!level.jump && falling && level.landing === 'squash') squashes++;
    if (!level.jump) falling = null;
  }
  assert.ok(rolls >= 20, rolls + ' rolls in ten minutes');
  assert.ok(squashes > rolls, 'most landings are not rolled');
});

test('she is eased ahead for a dash and behind for a climb, and is back in her place for a run', () => {
  const level = createLevel(5), facts = demo();
  const by = {};
  let home = 0, running = 0, jolt = 0;
  for (let t = 0; t < 300; t += 1 / 30) {
    const was = level.lead;
    stepLevel(level, 1 / 30, facts);
    (by[level.pose] ??= []).push(level.lead);
    jolt = Math.max(jolt, Math.abs(level.lead - was));
    if (level.pose === 'run' && !level.airborne) { running++; if (level.lead === 0) home++; }
    assert.ok(Math.abs(level.lead) <= 12);
  }
  assert.ok(Math.max(...by.dash) > 8, 'ahead in a dash');
  assert.ok(Math.min(...by.climb) < -2, 'behind in a climb');
  assert.ok(home / running > 0.75, 'in her place for ' + Math.round(100 * home / running) + '% of the running');
  assert.ok(jolt < 3.5, 'and eased, not jumped: ' + jolt.toFixed(1) + ' px in a frame');
});

test('each of her habits, wished for, is a stop on the flat that keeps the loop its length and clean', () => {
  for (const habit of HABITS) {
    let frames = 0;
    const { level, loops } = play(demo(), 2, 4 * CYCLE_SECONDS, 1 / 30, { habit }, level => {
      if (level.pose === habit) {
        frames++;
        assert.ok(!level.airborne, habit + ' on her feet');
        assert.equal(surfaceAt(level, level.x), BASE, habit + ' on the flat');
      }
    });
    assert.equal(level.faults, 0, habit);
    assert.ok(frames > HABIT_SECONDS[habit] * 30 * 0.8, habit + ': ' + frames + ' frames');
    for (const seconds of loops) assert.ok(Math.abs(seconds - CYCLE_SECONDS) < 0.75, habit + ': a loop of ' + seconds.toFixed(2) + ' s');
  }
});

test('her habits go with the hour and the weather, and come up on their own', () => {
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 6 * 60, temperature: -2, kind: 'rain' }), ['yawn', 'sneeze', 'shake']);
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 14 * 60, temperature: 15, kind: 'clear' }), []);
  assert.deepEqual(habitsFor({ ...NO_FACTS, clock: 23 * 60, temperature: null, kind: null }), ['yawn']);
  const seen = new Set();
  play({ ...demo(), clock: 6 * 60, temperature: -2, kind: 'rain' }, 3, 1200, 1 / 10, {}, level => { if (HABITS.includes(level.pose)) seen.add(level.pose); });
  assert.ok(seen.size >= 3, [...seen].join());
});

test('gear is found on the flat at the start of a long stretch and kept to its end, and only drawn', () => {
  for (const item of GEAR) {
    const found = new Set();
    play(demo(), 5, 2 * CYCLE_SECONDS, 1 / 30, { gear: item }, level => {
      for (const prop of level.props) {
        if (prop.kind !== 'gear' || found.has(prop)) continue;
        found.add(prop);
        assert.equal(prop.item, item);
        assert.ok(prop.w >= 6 * 60 * 0.5, item + ': kept for ' + prop.w + ' px');
        assert.equal(surfaceAt(level, prop.x), BASE, item + ' lies on the ground');
      }
    });
    assert.ok(found.size > 0, item);
  }
  // Without a wish: an umbrella only in the rain.
  const items = new Set();
  play(demo(), 8, 1200, 1 / 10, {}, level => { for (const prop of level.props) if (prop.kind === 'gear') items.add(prop.item); });
  assert.ok(items.size >= 2, [...items].join());
  assert.ok(!items.has('umbrella') || ['rain', 'heavy-rain', 'snow'].includes(demo().kind));
});
